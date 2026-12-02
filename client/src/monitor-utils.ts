export type QueryParams = Record<string, string | number | boolean | undefined>

export function apiBase(config: string | undefined, origin: string): URL {
  const url = new URL(config?.trim() || '/api/render', origin)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid backend API URL')
  const path = url.pathname.replace(/\/+$/, '')
  url.pathname = path === '' || path === '/api' ? '/api/render' : path
  url.search = ''
  url.hash = ''
  return url
}
export function streamUrl(config: string | undefined, backend: URL, params: QueryParams): string {
  const url = new URL(config?.trim() || '/api/render/logs/stream', backend.origin)
  if (url.pathname === '/' || url.pathname === '/api' || url.pathname === '/api/render') url.pathname = '/api/render/logs/stream'
  if (url.protocol === 'https:') url.protocol = 'wss:'
  else if (url.protocol === 'http:') url.protocol = 'ws:'
  if (!['wss:', 'ws:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid WebSocket URL')
  url.search = ''
  url.hash = ''
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  return url.toString()
}

export type LogEntry = { id: string; message: string; timestamp: string; labels: { name: string; value: string }[] }
export function parseLogEntries(value: unknown): LogEntry[] {
  if (Array.isArray(value)) return value.flatMap(parseLogEntries)
  if (!value || typeof value !== 'object') return []
  const obj = value as Record<string, unknown>
  if (Array.isArray(obj.logs)) return parseLogEntries(obj.logs)
  if (obj.log) return parseLogEntries(obj.log)
  if (obj.type === 'error' || obj.type === 'info' || typeof obj.message !== 'string' || typeof obj.timestamp !== 'string') return []
  if (!Number.isFinite(Date.parse(obj.timestamp))) return []
  const labels = Array.isArray(obj.labels) ? obj.labels.filter((v): v is { name: string; value: string } =>
    v && typeof v.name === 'string' && typeof v.value === 'string') : []
  const id = typeof obj.id === 'string' && obj.id ? obj.id : JSON.stringify([obj.timestamp, obj.message, labels])
  return [{ id, message: obj.message, timestamp: obj.timestamp, labels }]
}
export function mergeLogs(previous: LogEntry[], incoming: LogEntry[], max = 5000): LogEntry[] {
  const merged = new Map(previous.map(log => [log.id, log]))
  for (const log of incoming) merged.set(log.id, log)
  return [...merged.values()].sort((a,b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)).slice(-max)
}
export function nextCursor<T extends { cursor?: string }>(rows: T[], previous?: string, limit = 100): string | undefined {
  if (rows.length < limit) return undefined
  const cursor = rows[rows.length - 1]?.cursor
  if (!cursor || cursor === previous) throw new Error('Render returned an invalid pagination cursor')
  return cursor
}
export function validRange(start: string, end: string): boolean {
  const valid = (s: string) => !s || (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(s) && Number.isFinite(Date.parse(s)))
  return valid(start) && valid(end) && (!start || !end || Date.parse(start) <= Date.parse(end))
}
