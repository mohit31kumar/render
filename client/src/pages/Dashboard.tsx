import { PageHeader, LoadingState, EmptyState, ErrorState } from '../components/ui/States'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { get, getAllPages, mapLimited, errorMessage } from '../api'
import { Server, Activity, Rocket } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { StatCard, Card } from '../components/ui/Card'
import { StatusIndicator } from '../components/ui/StatusIndicator'

type Service = {
  id: string
  name: string
  type: string
  suspended: string
  ownerId: string
  updatedAt: string
  serviceDetails: {
    url?: string
    region?: string
    runtime?: string
    plan?: string
    [key: string]: unknown
  }
  branch?: string
}

type Deploy = {
  id: string
  status: string
  trigger: string
  createdAt: string
  finishedAt?: string
  startedAt?: string
  commit?: { id: string; message?: string }
}

const statusToStatus = (suspended: string): 'live' | 'suspended' | 'failed' => {
  if (suspended === 'not_suspended') return 'live'
  return 'suspended'
}

const deployStatusVariant = (status: string): 'success' | 'danger' | 'warning' | 'info' | 'default' => {
  if (['build_failed', 'update_failed'].includes(status)) return 'danger'
  if (['build_in_progress', 'update_in_progress', 'pre_deploy_in_progress'].includes(status)) return 'info'
  if (['live'].includes(status)) return 'success'
  return 'default'
}

const formatStatus = (status: string): string => {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export default function Dashboard() {
  const { data: services, isLoading: servicesLoading, error: serviceError, refetch: retryServices } = useQuery({
    queryKey: ['services', 'all'],
    queryFn: ({ signal }) => getAllPages<{ service: Service; cursor: string }>('/services', {}, signal),
  })

  const serviceIds = (services ?? []).map((s) => s.service.id)
  const serviceNameMap = new Map((services ?? []).map((s) => [s.service.id, s.service.name]))

  const { data: deployResult, isFetching: deployLoading, error: deployError, refetch: retryDeploys } = useQuery({
    queryKey: ['dashboard-deploys', serviceIds],
    queryFn: async ({ signal }) => {
      const results = await mapLimited(serviceIds, async serviceId => {
        const deploys = await get<Array<{ deploy: Deploy }>>(`/services/${serviceId}/deploys`, { limit: 1 }, signal)
        return { serviceId, deploy: deploys[0]?.deploy }
      })
      return { entries: results.flatMap(r => r.status === 'fulfilled' && r.value.deploy ? [{serviceId: r.value.serviceId, deploy: r.value.deploy}] : []), failed: results.filter(r => r.status === 'rejected').length }
    },
    enabled: serviceIds.length > 0,
  })

  const latestDeploys = deployResult?.entries.slice().sort((a,b) => Date.parse(b.deploy.createdAt) - Date.parse(a.deploy.createdAt))
  const serviceList = services ?? []
  const liveCount = serviceList.filter((s) => s.service.suspended === 'not_suspended').length
  const failedCount = serviceList.filter((s) => s.service.suspended !== 'not_suspended').length

  const recentErrors = latestDeploys
    ?.filter((e) => ['build_failed', 'update_failed', 'pre_deploy_failed'].includes(e.deploy?.status ?? ''))
    .slice(0, 5)

  return (
    <div className="page-container">
      <PageHeader title="Infrastructure overview" description="Monitor your Render services, deployments and recent failures." actions={<button type="button" className="btn-secondary" onClick={() => { void retryServices(); if (serviceIds.length) void retryDeploys() }}>Refresh overview</button>} />

      <div className="mt-6 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Services"
          value={services ? serviceList.length : '—'}
          icon={<Server size={14} />}
        />
        <StatCard
          label="Not suspended"
          value={services ? liveCount : '—'}
          icon={<Activity size={14} className="text-success" />}
        />
        <StatCard
          label="Suspended"
          value={services ? failedCount : '—'}
          icon={<Activity size={14} className="text-danger" />}
        />
        <StatCard label="Latest deploy failures" value={deployResult ? (latestDeploys ?? []).filter(entry => ['build_failed','update_failed','pre_deploy_failed'].includes(entry.deploy.status)).length : '—'} icon={<Rocket size={14} className="text-danger" />} trend={deployResult?.failed ? 'Partial data' : undefined} />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="section-heading">Services</h3><Link to="/services" className="text-sm font-medium text-primary hover:underline">All services</Link></div>
          <div className="mt-3 space-y-2">
            {serviceError && <p role="alert" className="text-sm text-danger">{errorMessage(serviceError)} <button className="underline" onClick={() => void retryServices()}>Retry</button></p>}
            {!servicesLoading && !serviceError && !serviceList.length && <EmptyState title="No services found" />}
            {servicesLoading && <LoadingState title="Loading services..." />}
            {serviceList.slice(0, 6).map(({ service }) => (
              <Link
                key={service.id}
                to={`/services/${service.id}`}
                className="list-row-interactive gap-3"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-text-primary">{service.name}</p>
                  <p className="text-xs text-text-muted">
                    {service.type} · {service.serviceDetails?.region} · {service.serviceDetails?.runtime}
                  </p>
                </div>
                <StatusIndicator
                  className="shrink-0" status={statusToStatus(service.suspended)} label={service.suspended === 'not_suspended' ? 'Not suspended' : 'Suspended'}
                  size="sm"
                />
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="section-heading">Latest deployments</h3><Link to="/deployments" className="text-sm font-medium text-primary hover:underline">Deployment history</Link></div>
          <div className="mt-3 space-y-2">
            {deployLoading && <LoadingState title="Loading deployments..." />}
            {(deployError || Boolean(deployResult?.failed)) && <p role="alert" className="text-sm text-danger">{deployError ? errorMessage(deployError) : `${deployResult?.failed} service deployment requests failed; results are partial.`} <button className="underline" onClick={() => void retryDeploys()}>Retry</button></p>}
            {latestDeploys?.length === 0 && !deployResult?.failed && (
              <EmptyState title="No deployments found" />
            )}
            {latestDeploys?.slice(0, 6).map(({ serviceId, deploy }) => (
              <Link
                key={`${serviceId}-${deploy?.id}`}
                to={`/deployments/${deploy?.id}?serviceId=${serviceId}`}
                className="list-row-interactive"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-text-primary truncate">
                    {serviceNameMap.get(serviceId) ? `${serviceNameMap.get(serviceId)} · ` : ''}#{deploy?.id}
                  </p>
                  <p className="text-xs text-text-muted">
                    {formatStatus(deploy?.status ?? '')} · {deploy?.createdAt ? new Date(deploy.createdAt).toLocaleString() : ''}
                  </p>
                  {deploy?.commit && (
                    <p className="text-xs text-text-muted">
                      {deploy.commit.id.slice(0, 8)} · {deploy.commit.message}
                    </p>
                  )}
                </div>
                <Rocket size={16} className="text-text-muted shrink-0" />
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {recentErrors && recentErrors.length > 0 && (
        <div className="mt-10">
          <h3 className="section-heading">Recent deployment failures</h3>
          <div className="mt-3 space-y-2">
            {recentErrors.map(({ serviceId, deploy }) => (
              <Link
                key={`${serviceId}-${deploy?.id}`}
                to={`/deployments/${deploy?.id}?serviceId=${serviceId}`}
                className="list-row-interactive"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="danger" dot>Error</Badge>
                    <p className="text-sm text-text-primary truncate">{deploy?.status}</p>
                  </div>
                  <p className="text-xs text-text-muted mt-1">
                    {serviceNameMap.get(serviceId) ? `${serviceNameMap.get(serviceId)} · ` : ''}#{deploy?.id} · {deploy?.createdAt ? new Date(deploy.createdAt).toLocaleString() : ''}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
