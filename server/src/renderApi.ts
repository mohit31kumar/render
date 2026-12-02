import { fetch } from 'undici'
import type { Request } from 'express'
import { env } from './env.js'
import { ApiError } from './errors.js'

type QueryValue = string | number | boolean
export type RenderQuery = Record<string, QueryValue | QueryValue[] | undefined>
export interface RenderApiOptions {
  path: string
  query?: RenderQuery
}
export function appendQuery(params: URLSearchParams, query: RenderQuery): void {
  for (const [key, raw] of Object.entries(query)) {
    if (raw === undefined) continue
    for (const value of Array.isArray(raw) ? raw : [raw]) {
      if (value !== '') params.append(key, String(value))
    }
  }
}

export function assertRenderConfig(): void {
  if (!Number.isInteger(env.renderTimeoutMs) || env.renderTimeoutMs < 1000 || env.renderTimeoutMs > 120000) {
    throw new Error('RENDER_TIMEOUT_MS must be an integer between 1000 and 120000')
  }
  if (env.nodeEnv === 'production' && !env.renderApiKey.trim()) {
    throw new Error('RENDER_API_KEY is required in production')
  }
  if (env.defaultOwnerId && !/^[A-Za-z0-9_-]{1,128}$/.test(env.defaultOwnerId)) {
    throw new Error('RENDER_OWNER_ID must be a valid workspace ID')
  }
}

function upstreamError(status: number, retryAfter: string | null): ApiError {
  if (status === 401 || status === 403) return new ApiError(502, 'RENDER_CREDENTIALS', 'Render API credentials are invalid or lack permission')
  if (status === 404) return new ApiError(404, 'RENDER_NOT_FOUND', 'Resource not found in Render')
  if (status === 429) return new ApiError(429, 'RENDER_RATE_LIMIT', 'Render API rate limit reached. Please retry later.', retryAfter && /^\d{1,8}$/.test(retryAfter) ? retryAfter : undefined)
  if (status === 400 || status === 422) return new ApiError(400, 'RENDER_BAD_REQUEST', 'Render rejected the requested parameters')
  return new ApiError(502, 'RENDER_UPSTREAM', 'Render API is unavailable or returned an unexpected response')
}

// A read-only proxy: callers provide fixed endpoint paths with validated IDs.
export async function renderApi<T>(_req: Request | undefined, { path, query = {} }: RenderApiOptions): Promise<T> {
  if (!env.renderApiKey.trim()) throw new ApiError(503, 'RENDER_NOT_CONFIGURED', 'Render API key is not configured on the backend')
  if (!/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(path)) {
    throw new ApiError(400, 'INVALID_RESOURCE_PATH', 'Invalid Render resource path')
  }
  const url = new URL('https://api.render.com/v1' + path)
  appendQuery(url.searchParams, query)
  const signal = AbortSignal.timeout(env.renderTimeoutMs)
  try {
    const res = await fetch(url, {
      method: 'GET', redirect: 'error', signal,
      headers: { Authorization: 'Bearer ' + env.renderApiKey, Accept: 'application/json' },
    })
    if (!res.ok) {
      const error = upstreamError(res.status, res.headers.get('Retry-After'))
      await res.body?.cancel().catch(() => undefined)
      throw error
    }
    try { return await res.json() as T }
    catch (error) {
      if (signal.aborted) throw error
      throw new ApiError(502, 'RENDER_INVALID_RESPONSE', 'Render API returned invalid JSON')
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (signal.aborted) throw new ApiError(504, 'RENDER_TIMEOUT', 'Render API request timed out')
    throw new ApiError(502, 'RENDER_NETWORK_ERROR', 'Could not connect to Render API')
  }
}
