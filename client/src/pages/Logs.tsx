import { PageHeader, LoadingState, EmptyState, ErrorState } from '../components/ui/States'
import { useQuery } from '@tanstack/react-query'
import { useState, useEffect, useRef } from 'react'
import { get, createLogStreamUrl, getAllPages, errorMessage } from '../api'
import { parseLogEntries, mergeLogs, validRange, type LogEntry } from '../monitor-utils'
import { Play, Pause, Trash2, Circle } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Select } from '../components/ui/Input'
import { Badge } from '../components/ui/Badge'

type LogsResponse = {
  hasMore: boolean
  nextStartTime?: string
  nextEndTime?: string
  logs: LogEntry[]
}

type Service = { id: string; name: string; type: string; ownerId?: string }

type RangePreset = '15m' | '1h' | '6h' | '24h' | '7d' | 'custom'

const RANGE_OPTIONS: { value: RangePreset; label: string }[] = [
  { value: '15m', label: 'Last 15 minutes' },
  { value: '1h', label: 'Last 1 hour' },
  { value: '6h', label: 'Last 6 hours' },
  { value: '24h', label: 'Last 24 hours' },
  { value: '7d', label: 'Last 7 days' },
  { value: 'custom', label: 'Custom' },
]

function toIso(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function applyPreset(preset: RangePreset): { startTime: string; endTime: string } {
  const now = new Date()
  const end = toIso(now)
  let start = new Date()

  switch (preset) {
    case '15m':
      start = new Date(now.getTime() - 15 * 60 * 1000)
      break
    case '1h':
      start = new Date(now.getTime() - 60 * 60 * 1000)
      break
    case '6h':
      start = new Date(now.getTime() - 6 * 60 * 60 * 1000)
      break
    case '24h':
      start = new Date(now.getTime() - 24 * 60 * 60 * 1000)
      break
    case '7d':
      start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      break
    default:
      break
  }

  return {
    startTime: toIso(start),
    endTime: end,
  }
}

const levelBadgeVariant = (level: string): 'danger' | 'warning' | 'info' | 'default' => {
  const l = level.toLowerCase()
  if (['error', 'fatal'].includes(l)) return 'danger'
  if (['warn', 'warning'].includes(l)) return 'warning'
  if (['info'].includes(l)) return 'info'
  return 'default'
}

const typeBadgeVariant = (type: string): 'info' | 'success' | 'warning' | 'default' => {
  if (type === 'app') return 'info'
  if (type === 'build') return 'warning'
  if (type === 'request') return 'success'
  return 'default'
}

export default function Logs() {
  const [resource, setResource] = useState('')
  const [logType, setLogType] = useState('')
  const [level, setLevel] = useState('')
  const [text, setText] = useState('')
  const [direction, setDirection] = useState<'backward' | 'forward'>('backward')
  const [limit] = useState(100)
  const [rangePreset, setRangePreset] = useState<RangePreset>('1h')
  const [startTime, setStartTime] = useState(() => applyPreset('1h').startTime)
  const [endTime, setEndTime] = useState(() => applyPreset('1h').endTime)
  const [pageToken, setPageToken] = useState<{ startTime?: string; endTime?: string } | null>(null)

  const [live, setLive] = useState(false)
  const [liveLogs, setLiveLogs] = useState<LogEntry[]>([])
  const [paused, setPaused] = useState(false)
  const [snapshot, setSnapshot] = useState<LogEntry[]>([])
  const [streamStatus, setStreamStatus] = useState('Idle')
  const [streamError, setStreamError] = useState('')
  const [reconnectKey, setReconnectKey] = useState(0)
  const valid = validRange(startTime, endTime)
  const wsRef = useRef<WebSocket | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const autoScrollRef = useRef(true)

  const { data: services, error: serviceError, isLoading: servicesLoading, refetch: retryServices } = useQuery({
    queryKey: ['services', 'all'],
    queryFn: ({ signal }) => getAllPages<{ service: Service; cursor: string }>('/services', {}, signal),
  })
  const ownerId = services?.find(row => row.service.id === resource)?.service.ownerId

  const { data: logTypes } = useQuery({
    queryKey: ['log-values', 'type', resource, ownerId],
    queryFn: () => get<string[]>('/logs/values', { label: 'type', resource: resource || undefined, ownerId }),
    enabled: Boolean(resource),
  })

  const { data: logLevels } = useQuery({
    queryKey: ['log-values', 'level', resource, ownerId],
    queryFn: () => get<string[]>('/logs/values', { label: 'level', resource: resource || undefined, ownerId }),
    enabled: Boolean(resource),
  })

  const { data: logsData, refetch, isFetching, error: historyError } = useQuery({
    queryKey: ['logs', resource, ownerId, logType, level, text, direction, limit, startTime, endTime, pageToken],
    queryFn: () => {
      const params: Record<string, string | number | boolean | undefined> = {
        limit,
        direction,
        resource: resource || undefined,
        ownerId,
        type: logType || undefined,
        level: level || undefined,
        text: text || undefined,
        startTime: pageToken?.startTime ?? startTime ?? undefined,
        endTime: pageToken?.endTime ?? endTime ?? undefined,
      }
      return get<LogsResponse>('/logs', params)
    },
    enabled: Boolean(resource) && !live && valid,
  })

  useEffect(() => {
    if (logsData?.logs && autoScrollRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [logsData?.logs])

  useEffect(() => {
    if (!live || !resource) return
    let disposed = false
    let retry: ReturnType<typeof setTimeout> | undefined
    let attempts = 0
    let ws: WebSocket | undefined
    let terminal = false
    setLiveLogs([])
    setSnapshot([])
    setPaused(false)
    setStreamError('')
    function connect() {
      if (disposed) return
      setStreamStatus(attempts ? 'Reconnecting...' : 'Connecting...')
      try {
        // The live subscription must not inherit a fixed historical end time.
        ws = new WebSocket(createLogStreamUrl({ resource, ownerId, type: logType || undefined, level: level || undefined, text: text || undefined, limit: 100 }))
        wsRef.current = ws
        ws.onopen = () => {
          if (!disposed) { setStreamStatus('Connected to backend'); setStreamError('') }
        }
        ws.onmessage = event => {
          if (disposed) return
          try {
            const data = JSON.parse(String(event.data))
            if (data?.type === 'error') {
              setStreamError(typeof data.message === 'string' ? data.message : 'Log stream failed')
              return
            }
            const entries = parseLogEntries(data)
            if (entries.length) {
              attempts = 0
              setStreamStatus('Receiving logs')
              setLiveLogs(prev => mergeLogs(prev, entries))
            }
          } catch { /* Ignore malformed frames instead of crashing the log viewer. */ }
        }
        ws.onerror = () => { if (!disposed) setStreamError('Log connection interrupted.') }
        ws.onclose = event => {
          if (disposed) return
          if (event.code === 1008) {
            terminal = true
            setStreamStatus('Rejected')
            setStreamError(previous => previous || 'Log subscription rejected. Check the service, workspace or session.')
            window.dispatchEvent(new Event('render-monitor:unauthorized'))
          } else if (!terminal && attempts < 5) {
            const delay = Math.min(1000 * 2 ** attempts++, 15000)
            setStreamStatus('Reconnecting...')
            retry = setTimeout(connect, delay)
          } else {
            setStreamStatus('Disconnected')
            setStreamError(previous => previous || 'Stream disconnected. Select reconnect to try again.')
          }
        }
      } catch (error) {
        setStreamStatus('Disconnected')
        setStreamError(errorMessage(error))
      }
    }
    connect()
    return () => {
      disposed = true
      if (retry) clearTimeout(retry)
      ws?.close()
      wsRef.current = null
    }
  }, [live, resource, ownerId, logType, level, text, reconnectKey])

  useEffect(() => {
    if (live && !paused && autoScrollRef.current) bottomRef.current?.scrollIntoView({ block: 'nearest' })
  }, [liveLogs, live, paused])

  useEffect(() => { setPageToken(null) }, [resource, ownerId, logType, level, text, direction, startTime, endTime])

  function togglePaused() {
    if (!paused) setSnapshot(liveLogs)
    setPaused(previous => !previous)
  }

  function handlePresetChange(preset: RangePreset) {
    setRangePreset(preset)
    setPageToken(null)

    if (preset === 'custom') {
      return
    }

    const { startTime: newStart, endTime: newEnd } = applyPreset(preset)
    setStartTime(newStart)
    setEndTime(newEnd)
  }

  function handleManualStartChange(value: string) {
    setStartTime(value)
    setRangePreset('custom')
    setPageToken(null)
  }

  function handleManualEndChange(value: string) {
    setEndTime(value)
    setRangePreset('custom')
    setPageToken(null)
  }

  function toggleLive() {
    if (live) {
      wsRef.current?.close()
      setLive(false)
      setLiveLogs([])
      setSnapshot([])
      setPaused(false)
      setStreamStatus('Idle')
    } else {
      setPageToken(null)
      setLive(true)
    }
  }

  function clearLogs() {
    setLiveLogs([])
    setSnapshot([])
  }

  function handleScroll() {
    if (bottomRef.current) {
      const el = document.getElementById('log-container')!
      autoScrollRef.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 40
    }
  }

  const logs = live ? (paused ? snapshot : liveLogs) : parseLogEntries(logsData?.logs)
  const hasMore = !live && (logsData?.hasMore ?? false)

  const highlight = (message: string) => {
    const stripped = message.replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '')
    const httpStatusColor = (code: string) => {
      const num = Number(code)
      if (num >= 500) return 'text-danger'
      if (num >= 400) return 'text-orange-400'
      if (num >= 300) return 'text-warning'
      if (num >= 200) return 'text-success'
      return 'text-text-secondary'
    }
    const parts = stripped.split(/(ERROR|WARN|INFO|FATAL|DEBUG|500|502|503|504|[1-9]\d{2})/gi)
    return parts.map((part, i) => {
      if (['ERROR', 'FATAL', '500', '502', '503', '504'].includes(part)) {
        return <span key={i} className="text-danger font-semibold">{part}</span>
      }
      if (part === 'WARN') {
        return <span key={i} className="text-warning font-semibold">{part}</span>
      }
      if (part === 'INFO') {
        return <span key={i} className="text-info font-semibold">{part}</span>
      }
      if (part === 'DEBUG') {
        return <span key={i} className="text-text-disabled">{part}</span>
      }
      if (/^[1-9]\d{2}$/.test(part)) {
        return <span key={i} className={httpStatusColor(part)}>{part}</span>
      }
      return <span key={i} className="text-text-secondary">{part}</span>
    })
  }

  const levelClass: Record<string, 'danger' | 'warning' | 'info' | 'default'> = {
    error: 'danger',
    fatal: 'danger',
    warn: 'warning',
    warning: 'warning',
    info: 'info',
    debug: 'default',
    default: 'default',
  }

  const logTypeLabel = (log: LogEntry) => {
    const typeLabel = log.labels.find((l) => l.name === 'type')?.value ?? 'app'
    const statusCode = log.labels.find((l) => l.name === 'statusCode')?.value
    const method = log.labels.find((l) => l.name === 'method')?.value
    if (typeLabel === 'request' && statusCode) {
      const num = Number(statusCode)
      let color = 'text-text-secondary'
      if (num >= 500) color = 'text-danger'
      else if (num >= 400) color = 'text-orange-400'
      else if (num >= 300) color = 'text-warning'
      else if (num >= 200) color = 'text-success'
      return (
        <span className="text-xs">
          {method && <span className="mr-1 text-text-muted">{method}</span>}
          <span className={color}>{statusCode}</span>
        </span>
      )
    }
    return (
      <span className={`text-xs ${typeLabel === 'app' ? 'text-info' : typeLabel === 'build' ? 'text-warning' : 'text-success'}`}>
        {typeLabel}
      </span>
    )
  }

  return (
    <div className="page-container">
      <PageHeader title="Log explorer" description="Inspect historical logs or follow a service in real time." actions={<div className="flex flex-wrap items-center gap-2">
          <Button
            variant={live ? 'danger' : 'primary'}
            size="sm"
            onClick={toggleLive}
            disabled={!resource && !live}
            icon={<Circle size={12} />}
          >
            {live ? 'Stop Live' : 'Live'}
          </Button>
          {live && (
            <>
              <Button variant="secondary" size="sm" onClick={togglePaused} icon={paused ? <Play size={12} /> : <Pause size={12} />}>
                {paused ? 'Resume' : 'Pause'}
              </Button>
              <Button variant="secondary" size="sm" onClick={clearLogs} icon={<Trash2 size={12} />}>
                Clear
              </Button>
            </>
          )}
        </div>} />

      <div className="card mt-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <div className="xl:col-span-2">
          <Select label="Service" value={resource} onChange={(e) => { setResource(e.target.value); if (!e.target.value) { setLive(false); setPaused(false); setLiveLogs([]); setSnapshot([]); setStreamStatus('Idle') }; setLogType(''); setLevel(''); setPageToken(null) }}>
            <option value="">{servicesLoading ? 'Loading services...' : 'Select a service'}</option>
            {services?.map(({ service }) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Select label="Type" value={logType} onChange={(e) => setLogType(e.target.value)}>
            <option value="">All</option>
            {logTypes?.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </Select>
        </div>
        <div>
          <Select label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">All</option>
            {logLevels?.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </Select>
        </div>
        <div>
          <Select label="Direction" value={direction} disabled={live} onChange={(e) => setDirection(e.target.value as 'backward' | 'forward')}>
            <option value="backward">Newest first</option>
            <option value="forward">Oldest first</option>
          </Select>
        </div>
        <div>
          <Select label="Time range" value={rangePreset} disabled={live} onChange={(e) => handlePresetChange(e.target.value as RangePreset)}>
            {RANGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </Select>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label htmlFor="logs-start" className="form-label">Start time</label>
          <input id="logs-start"
            type="text"
            value={startTime}
            disabled={live}
            onChange={(e) => handleManualStartChange(e.target.value)}
            placeholder="2024-01-01T00:00:00Z"
            className="form-input"
          />
        </div>
        <div>
          <label htmlFor="logs-end" className="form-label">End time</label>
          <input id="logs-end"
            type="text"
            value={endTime}
            disabled={live}
            onChange={(e) => handleManualEndChange(e.target.value)}
            placeholder="2024-01-01T01:00:00Z"
            className="form-input"
          />
        </div>
      </div>

      <div className="mt-3">
        <label className="form-label" htmlFor="log-search">Search log text</label>
        <input id="log-search" className="form-input" value={text} onChange={e => { setText(e.target.value); setPageToken(null) }} placeholder="Filter by log text" />
      </div>
      </div>
      {serviceError && <p role="alert" className="mt-3 text-sm text-danger">{errorMessage(serviceError)} <button onClick={() => void retryServices()} className="underline">Retry services</button></p>}
      {!valid && !live && <p role="alert" className="mt-3 text-sm text-danger">Enter valid ISO timestamps with timezone, in chronological order.</p>}
      {historyError && !live && <p role="alert" className="mt-3 text-sm text-danger">{errorMessage(historyError)}</p>}
      {live && <div className="mt-3 flex flex-wrap items-center gap-3 text-sm"><span role="status">{paused ? 'Paused (incoming logs buffered)' : streamStatus}</span><Button size="sm" variant="secondary" onClick={() => setReconnectKey(n => n + 1)}>Reconnect</Button></div>}
      {live && streamError && <p role="alert" className="mt-2 text-sm text-danger">{streamError}</p>}
      {!live && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={() => { if (pageToken) setPageToken(null); else void refetch() }} disabled={!resource || !valid || isFetching} size="sm">Refresh</Button>
          {hasMore && (logsData?.nextStartTime || logsData?.nextEndTime) && (
            <Button variant="secondary" size="sm" onClick={() => setPageToken({ startTime: logsData.nextStartTime, endTime: logsData.nextEndTime })}>
              Next page
            </Button>
          )}
          {pageToken && (
            <Button variant="secondary" size="sm" onClick={() => setPageToken(null)}>
              Reset range
            </Button>
          )}
          {isFetching && <span className="text-xs text-text-muted">Loading...</span>}
        </div>
      )}

      <div className="mt-6 flex flex-wrap justify-between gap-2 text-xs text-text-muted"><span>{live ? 'Live stream' : 'Historical results'}</span><span>{logs.length} entries</span></div>
      <div
        id="log-container"
        onScroll={handleScroll}
        className="mt-2 h-[min(65vh,680px)] min-h-[320px] overflow-auto rounded-xl border border-border bg-surface font-mono scrollbar-thin"
      >
        <div className="sticky top-0 z-10 hidden gap-5 sm:flex border-b border-border bg-surface/95 px-4 py-2 text-[10px] font-medium uppercase tracking-wider text-text-muted backdrop-blur">
          <span className="w-20 shrink-0">Time</span>
          <span className="w-10 shrink-0">Level</span>
          <span className="w-28 shrink-0 ml-5">Type</span>
          <span className="flex-1">Message</span>
        </div>
        <div className="p-4">
          {!resource ? (
            <p className="text-xs text-text-muted">Select a service to view logs.</p>
          ) : logs.length === 0 ? (
            <p className="text-xs text-text-muted">{live ? 'Waiting for log entries...' : isFetching ? 'Loading logs...' : historyError ? 'Unable to load logs.' : 'No logs found.'}</p>
          ) : null}
          {resource &&
            logs.map((log) => {
              const levelLabel = log.labels.find((l) => l.name === 'level')?.value ?? 'info'
              const time = new Date(log.timestamp).toLocaleTimeString()
              return (
                <div key={log.id} className="log-row grid grid-cols-[auto_auto_1fr] items-start gap-2 sm:flex sm:gap-5">
                  <span className="shrink-0 text-text-muted sm:w-20">{time}</span>
                  <span className="shrink-0 sm:w-10">
                    <Badge variant={levelBadgeVariant(levelLabel)} size="sm" dot>{levelLabel.toUpperCase().slice(0, 5)}</Badge>
                  </span>
                  <span className="min-w-0 shrink-0 sm:ml-5 sm:w-28">{logTypeLabel(log)}</span>
                  <span className="col-span-full min-w-0 flex-1 whitespace-pre-wrap break-all text-text-secondary">{highlight(log.message)}</span>
                </div>
              )
            })}
          <div ref={bottomRef} />
        </div>
      </div>
    </div>
  )
}
