import { PageHeader, LoadingState, EmptyState, ErrorState } from '../components/ui/States'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { Select } from '../components/ui/Input'
import { Button } from '../components/ui/Button'
import { get, getAllPages, mapLimited, errorMessage } from '../api'
import { Rocket } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { StatusIndicator } from '../components/ui/StatusIndicator'
import { Badge } from '../components/ui/Badge'

type Deploy = {
  id: string
  status: string
  trigger: string
  createdAt: string
  startedAt?: string
  finishedAt?: string
  commit?: { id: string; message?: string }
  serviceId?: string
}

type DeploysResponse = Array<{ deploy: Deploy; cursor: string }>

type Status = 'live' | 'suspended' | 'building' | 'failed' | 'pending' | 'unknown'

const deployStatusConfig: Record<string, { status: Status; label: string }> = {
  live: { status: 'live', label: 'Live' },
  build_failed: { status: 'failed', label: 'Build Failed' },
  update_failed: { status: 'failed', label: 'Update Failed' },
  canceled: { status: 'suspended', label: 'Canceled' },
  build_in_progress: { status: 'building', label: 'Building' },
  update_in_progress: { status: 'building', label: 'Updating' },
  queued: { status: 'pending', label: 'Queued' },
  created: { status: 'pending', label: 'Created' },
  pre_deploy_in_progress: { status: 'building', label: 'Preparing' },
  pre_deploy_failed: { status: 'failed', label: 'Pre-Deploy Failed' },
  deactivated: { status: 'suspended', label: 'Deactivated' },
}

const formatStatus = (status: string): string => {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export default function Deployments() {
  const [searchParams] = useSearchParams()
  const [selected, setSelected] = useState(searchParams.get('serviceId') ?? '')
  const [statusFilter, setStatusFilter] = useState('')
  const [cursor, setCursor] = useState<string>()
  const { data: services, error: serviceError, isLoading: serviceLoading } = useQuery({
    queryKey: ['services', 'all'],
    queryFn: ({ signal }) => getAllPages<{ service: { id: string; name: string }; cursor: string }>('/services', {}, signal),
  })

  const serviceMap = new Map((services ?? []).map((s) => [s.service.id, s.service.name]))
  const serviceIds = selected ? [selected] : (services ?? []).map((s) => s.service.id)

  const { data: result, isLoading, error, refetch } = useQuery({
    queryKey: ['all-deploys', serviceIds, cursor, selected],
    queryFn: async ({signal}) => {
      const results = await mapLimited(serviceIds, async serviceId => ({
        serviceId,
        deploys: await get<DeploysResponse>(`/services/${serviceId}/deploys`, {limit: selected ? 20 : 5, cursor: selected ? cursor : undefined}, signal)
      }))
      return { entries: results.flatMap(r => r.status === 'fulfilled' ? [r.value] : []), failed: results.filter(r => r.status === 'rejected').length }
    },
    enabled: serviceIds.length > 0,
  })

  const deploysMap = result?.entries
  const allDeploys = deploysMap
    ?.flatMap((entry) =>
      entry.deploys.map((d) => ({
        ...d.deploy,
        serviceId: entry.serviceId,
        serviceName: serviceMap.get(entry.serviceId),
      })),
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  return (
    <div className="page-container">
      <PageHeader title="Deployments" description={selected ? 'Deployment history for the selected service' : 'Latest five deployments per service'} actions={<Button variant="secondary" onClick={() => void refetch()} disabled={!serviceIds.length}>Refresh</Button>} />
      <div className="card mt-6 grid gap-4 sm:grid-cols-2">
        <Select label="Service" value={selected} onChange={e => {setSelected(e.target.value);setCursor(undefined)}}>
          <option value="">All services (recent deployments)</option>
          {services?.map(({service}) => <option key={service.id} value={service.id}>{service.name}</option>)}
        </Select>
        <Select label="Filter displayed status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>{Object.entries(deployStatusConfig).map(([key,value]) => <option key={key} value={key}>{value.label}</option>)}
        </Select>
      </div>
      {serviceError && <p role="alert" className="mt-3 text-sm text-danger">{errorMessage(serviceError)}</p>}
      {(error || Boolean(result?.failed)) && <p role="alert" className="mt-3 text-sm text-danger">{error ? errorMessage(error) : `${result?.failed} service requests failed; results are partial.`} <button className="underline" onClick={() => void refetch()}>Retry</button></p>}
      {!serviceLoading && !serviceError && !services?.length && <p className="mt-3 text-sm text-text-muted">No services found.</p>}
      {selected && <div className="mt-3 flex gap-4">
        {cursor && <button className="text-info underline" onClick={() => setCursor(undefined)}>First page</button>}
        {deploysMap?.[0]?.deploys.length === 20 && deploysMap[0].deploys[19]?.cursor && <button className="text-info underline" onClick={() => setCursor(deploysMap[0].deploys[19].cursor)}>Next page</button>}
      </div>}

      {(isLoading || serviceLoading) && <LoadingState className="mt-6" title="Loading deployments..." />}

      <div className="mt-6 space-y-2">
        {allDeploys?.length === 0 && !result?.failed && (
          <EmptyState title="No deployments found" />
        )}
        {allDeploys && allDeploys.length > 0 && !allDeploys.some(d => !statusFilter || d.status === statusFilter) && <EmptyState title="No deployments match this status" description="Try another status or page." />}
        {allDeploys?.filter(deploy => !statusFilter || deploy.status === statusFilter).map((deploy) => {
          const ds = deployStatusConfig[deploy.status]
          return (
            <Link
              key={`${deploy.serviceId}-${deploy.id}`}
              to={`/deployments/${deploy.id}?serviceId=${deploy.serviceId}`}
              className="list-row-interactive gap-3"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <StatusIndicator
                  status={ds?.status ?? 'unknown'}
                  label={ds?.label ?? formatStatus(deploy.status)}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-sm text-text-primary truncate">
                    {deploy.serviceName ? `${deploy.serviceName} · ` : ''}#{deploy.id}
                  </p>
                  <p className="text-xs text-text-muted">
                    {deploy.trigger} · {deploy.createdAt ? new Date(deploy.createdAt).toLocaleString() : ''}
                  </p>
                  {deploy.commit && (
                    <p className="text-xs text-text-muted">
                      {deploy.commit.id.slice(0, 8)} · {deploy.commit.message}
                    </p>
                  )}
                </div>
              </div>
              <Rocket size={16} className="text-text-muted shrink-0" />
            </Link>
          )
        })}
      </div>
    </div>
  )
}
