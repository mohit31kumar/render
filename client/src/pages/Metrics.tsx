import { PageHeader, LoadingState, EmptyState, ErrorState } from '../components/ui/States'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { get, getAllPages, errorMessage } from '../api'
import { validRange } from '../monitor-utils'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { Activity } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Select } from '../components/ui/Input'
import { Card } from '../components/ui/Card'

type MetricSeries = {
  labels: Array<{ field: string; value: string }>
  values: Array<{ timestamp: string; value: number; unit: string }>
  unit: string
}

function toChartData(series: MetricSeries[] | undefined) {
  if (!series?.length) return []
  const map = new Map<number, { timestamp: number; [key: string]: number | string }>()
  series.forEach((s, idx) => {
    const label = ((s.labels ?? []).map((l) => l.value).join('-') || `series-${idx + 1}`) + (s.unit ? ` (${s.unit})` : '');
    (s.values ?? []).forEach((v) => {
      const key = Date.parse(v.timestamp)
      if (!Number.isFinite(key) || !Number.isFinite(v.value)) return
      const entry = map.get(key) ?? { timestamp: key }
      entry[label] = Number(v.value.toFixed(2))
      map.set(key, entry)
    })
  })
  return Array.from(map.values()).sort((a,b) => a.timestamp - b.timestamp)
}

const metrics = [
  { key: 'cpu', label: 'CPU Usage' },
  { key: 'memory', label: 'Memory Usage' },
  { key: 'http-requests', label: 'HTTP Requests' },
  { key: 'http-latency', label: 'HTTP Latency' },
  { key: 'bandwidth', label: 'Bandwidth' },
  { key: 'disk-usage', label: 'Disk Usage' },
  { key: 'instance-count', label: 'Instance Count' },
] as const

export default function Metrics() {
  const [resource, setResource] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [metric, setMetric] = useState<string>('cpu')
  const [resolution, setResolution] = useState('60')

  const { data: services, error: serviceError } = useQuery({
    queryKey: ['services', 'all'],
    queryFn: ({ signal }) => getAllPages<{ service: { id: string; name: string }; cursor: string }>('/services', {}, signal),
  })

  const { data: metricData, isFetching: isLoading, error, refetch } = useQuery({
    queryKey: ['metrics', metric, resource, startTime, endTime, resolution],
    queryFn: () => {
      const params: Record<string, string | number | boolean | undefined> = {
        resource: resource || undefined,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
        resolutionSeconds: Number(resolution),
      }
      return get<MetricSeries[]>(`/metrics/${metric}`, params)
    },
    enabled: false,
  })

  const valid = Boolean(resource) && validRange(startTime, endTime) && Number.isInteger(Number(resolution)) && Number(resolution) >= 30
  function loadMetrics() { if (valid) void refetch() }

  const chartData = toChartData(metricData)
  const seriesKeys = Array.from(new Set(chartData.flatMap(row => Object.keys(row)))).filter(key => key !== 'timestamp')

  return (
    <div className="page-container">
      <PageHeader title="Metrics explorer" description="Explore historical resource utilization and performance." />

      <Card className="mt-6"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <div className="xl:col-span-2">
          <Select label="Service / Resource" value={resource} onChange={(e) => setResource(e.target.value)}>
            <option value="">Select a service</option>
            {services?.map(({ service }) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Select label="Metric" value={metric} onChange={(e) => setMetric(e.target.value)}>
            {metrics.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="metric-start" className="form-label">Start time</label>
          <input id="metric-start"
            type="text"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            placeholder="2024-01-01T00:00:00Z"
            className="form-input"
          />
        </div>
        <div>
          <label htmlFor="metric-end" className="form-label">End time</label>
          <input id="metric-end"
            type="text"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            placeholder="2024-01-01T01:00:00Z"
            className="form-input"
          />
        </div>
        <div>
          <label htmlFor="metric-resolution" className="form-label">Resolution (s)</label>
          <input id="metric-resolution"
            type="number"
            value={resolution}
            onChange={(e) => setResolution(e.target.value)}
            min={30}
            className="form-input"
          />
        </div>
      </div>

      <div className="mt-4">
        <Button onClick={loadMetrics} disabled={!valid} loading={isLoading}>Load Metrics</Button>
      </div>

      </Card>
      {serviceError && <p role="alert" className="mt-3 text-sm text-danger">{errorMessage(serviceError)}</p>}
      {!valid && <p className="mt-2 text-sm text-text-muted">Select a service and use valid timestamps (including timezone), with resolution at least 30 seconds.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{errorMessage(error)}</p>}
      {isLoading && <LoadingState className="mt-6" title="Loading metrics..." />}

      {!isLoading && !metricData && !error && <EmptyState className="mt-6" title="Ready to explore metrics" description="Choose a service and metric, then load the chart." />}
      {!isLoading && metricData && (
        <Card className="mt-6">
          <div className="mb-4 flex items-center gap-2">
            <Activity size={16} className="text-text-muted" />
            <h3 className="card text-text-primary">
              {metrics.find((m) => m.key === metric)?.label ?? metric}
            </h3>
          </div>
          {chartData.length === 0 ? (
            <EmptyState title="No data in this range" description="Try another range or metric." />
          ) : (
            <div className="h-[320px] w-full min-w-0 sm:h-[400px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
                  <XAxis dataKey="timestamp" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={v => new Date(v).toLocaleString()} stroke="rgb(var(--text-muted-foreground))" fontSize={12} />
                  <YAxis stroke="rgb(var(--text-muted-foreground))" fontSize={12} />
                  <Tooltip
                    labelFormatter={v => new Date(Number(v)).toLocaleString()}
                    contentStyle={{ backgroundColor: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8 }}
                    labelStyle={{ color: 'rgb(var(--text-primary))' }}
                    itemStyle={{ color: 'rgb(var(--text-secondary))' }}
                  />
                  <Legend />
                  {seriesKeys
                    .map((key, idx) => (
                      <Line
                        key={key}
                        type="monotone"
                        dataKey={key}
                        stroke={['rgb(var(--success))', 'rgb(var(--info))', 'rgb(var(--danger))', 'rgb(var(--warning))', 'rgb(var(--primary))', 'rgb(var(--text-muted-foreground))'][idx % 6]}
                        strokeWidth={2}
                        dot={false}
                      />
                    ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
