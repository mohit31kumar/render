import { apiBase, streamUrl, nextCursor, type QueryParams } from './monitor-utils'

const API_BASE = apiBase(import.meta.env.VITE_API_URL, window.location.origin)

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); this.name = 'ApiError' }
}
async function request<T>(url: URL, init: RequestInit = {}, protectedRequest = true): Promise<T> {
  let res: Response
  try { res = await fetch(url, { ...init, credentials: 'include', signal: init.signal ?? AbortSignal.timeout(30000) }) }
  catch (error) {
    if (init.signal?.aborted) throw error
    throw new ApiError(0, 'Could not reach the backend. Check your connection and retry.')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string; code?: string }
    if (res.status === 401 && protectedRequest) window.dispatchEvent(new Event('render-monitor:unauthorized'))
    const message = res.status === 401 && protectedRequest ? 'Session expired. Please sign in again.' :
      body.message || (res.status === 429 ? 'Render API rate limit reached. Try again later.' : `Request failed (${res.status}).`)
    throw new ApiError(res.status, message, body.code)
  }
  try { return await res.json() as T } catch { throw new ApiError(502, 'Backend returned an invalid response.') }
}

export function authRequest<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const url = new URL('/api/auth' + path, API_BASE.origin)
  return request<T>(url, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } }, false)
}

export function get<T>(path: string, params?: QueryParams, signal?: AbortSignal): Promise<T> {
  const url = new URL(API_BASE.toString().replace(/\/$/, '') + path)
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  }
  return request<T>(url, { signal })
}

export function createLogStreamUrl(params: QueryParams): string {
  return streamUrl(import.meta.env.VITE_WS_URL, API_BASE, params)
}

export async function getAllPages<T extends { cursor?: string }>(path: string, params: QueryParams = {}, signal?: AbortSignal): Promise<T[]> {
  const all: T[] = []
  const seen = new Set<string>()
  let cursor: string | undefined
  for (let page = 0; page < 100; page++) {
    const rows = await get<T[]>(path, { ...params, limit: 100, cursor }, signal)
    if (!Array.isArray(rows)) throw new ApiError(502, 'Unexpected list response.')
    all.push(...rows)
    cursor = nextCursor(rows, cursor)
    if (!cursor) return all
    if (seen.has(cursor)) throw new ApiError(502, 'Pagination returned a repeated cursor.')
    seen.add(cursor)
  }
  throw new ApiError(502, 'Too many pages. Narrow the query and retry.')
}

export async function mapLimited<T, R>(items: T[], worker: (item: T) => Promise<R>, concurrency = 4): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length)
  let index = 0
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const i = index++
      try { results[i] = { status: 'fulfilled', value: await worker(items[i]) } }
      catch (reason) { results[i] = { status: 'rejected', reason } }
    }
  }))
  return results
}
export function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'An unexpected error occurred.' }
