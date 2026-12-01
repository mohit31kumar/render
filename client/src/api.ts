const API_BASE = ((import.meta as any).env?.VITE_API_URL ?? '/api/render').replace(/\/$/, '')
const BACKEND_ORIGIN = new URL(API_BASE, window.location.origin).origin
const WS_BASE = (import.meta as any).env?.VITE_WS_URL ?? `${BACKEND_ORIGIN}/api/render/logs/stream`

export async function authRequest<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const url = new URL(`/api/auth${path}`, BACKEND_ORIGIN)
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init.headers },
  })
  if (!res.ok) {
    const payload = await res.json().catch(() => ({})) as { message?: string }
    throw new Error(payload.message ?? `Authentication error ${res.status}`)
  }
  return res.json() as Promise<T>
}

export async function get<T>(path: string, params?: Record<string, string | number | boolean | undefined>) {
  const url = new URL(`${API_BASE}${path}`, window.location.origin)
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
    })
  }
  const res = await fetch(url.toString(), { credentials: 'include' })
  if (res.status === 401) {
    window.dispatchEvent(new Event('render-monitor:unauthorized'))
    throw new Error('Session expired. Please sign in again.')
  }
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`API error ${res.status}: ${text}`)
  }
  return res.json() as Promise<T>
}

export function createLogStreamUrl(params: Record<string, string | number | boolean | undefined>) {
  const url = new URL(WS_BASE, window.location.origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : url.protocol === 'http:' ? 'ws:' : url.protocol
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  })
  return url.toString()
}
