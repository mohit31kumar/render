import { useState } from 'react'
import { Input, Select } from '../components/ui/Input'
import { Button } from '../components/ui/Button'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { PageHeader, LoadingState, EmptyState, ErrorState } from '../components/ui/States'
import { getAllPages, errorMessage } from '../api'
import { Activity } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { StatusIndicator } from '../components/ui/StatusIndicator'

type Service = {
  id: string
  name: string
  type: string
  suspended: string
  ownerId: string
  createdAt: string
  updatedAt: string
  dashboardUrl: string
  serviceDetails: {
    url?: string
    region?: string
    runtime?: string
    plan?: string
    numInstances?: number
    schedule?: string
    [key: string]: unknown
  }
  branch?: string
}

type ServicesResponse = Array<{ service: Service; cursor: string }>

const typeLabel: Record<string, string> = {
  web_service: 'Web Service',
  private_service: 'Private Service',
  background_worker: 'Worker',
  cron_job: 'Cron Job',
  static_site: 'Static Site',
}

const statusMap = (suspended: string): 'live' | 'suspended' => {
  return suspended === 'not_suspended' ? 'live' : 'suspended'
}

export default function Services() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['services', 'all'],
    queryFn: ({ signal }) => getAllPages<ServicesResponse[number]>('/services', {}, signal),
  })

  const services = data ?? []
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const visible = services.filter(({service}) => (!search.trim() || (service.name + ' ' + service.id).toLowerCase().includes(search.trim().toLowerCase())) && (!type || service.type === type) && (!status || (status === 'active' ? service.suspended === 'not_suspended' : service.suspended !== 'not_suspended')))

  return (
    <div className="page-container">
      <PageHeader title="Services" description={data ? `${services.length} services across your accessible workspaces` : 'Browse your Render resources.'} actions={<Button variant="secondary" onClick={() => void refetch()}>Refresh</Button>} />
      <div className="card mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Input label="Search services" placeholder="Name or service ID" value={search} onChange={e => setSearch(e.target.value)} />
        <Select label="Service type" value={type} onChange={e => setType(e.target.value)}><option value="">All types</option>{Object.entries(typeLabel).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</Select>
        <Select label="Suspension status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option><option value="active">Not suspended</option><option value="suspended">Suspended</option></Select>
      </div>

      {isLoading && <LoadingState className="mt-4" title="Loading services..." />}
      {error && <ErrorState className="mt-4" description={errorMessage(error)} onRetry={() => void refetch()} />}

      {!isLoading && !error && !services.length && <EmptyState className="mt-4" title="No services found" description="No services were returned by the connected Render workspace." />}
      {!isLoading && !error && services.length > 0 && !visible.length && <EmptyState className="mt-4" title="No matching services" action={<Button variant="secondary" onClick={() => {setSearch('');setType('');setStatus('')}}>Clear filters</Button>} />}
      {data && <p className="mt-4 text-xs text-text-muted">Showing {visible.length} of {services.length}</p>}
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        {visible.map(({ service }) => (
          <div key={service.id} className="card min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="break-words text-base font-semibold text-text-primary"><Link to={`/services/${service.id}`} className="hover:underline">{service.name}</Link></h3>
                <p className="mt-1 text-xs text-text-muted">
                  {typeLabel[service.type] ?? service.type} · {service.serviceDetails?.region ?? '—'} · {service.serviceDetails?.runtime ?? '—'} · {service.serviceDetails?.plan ?? '—'}
                </p>
              </div>
              <StatusIndicator status={statusMap(service.suspended)} label={service.suspended === 'not_suspended' ? 'Not suspended' : 'Suspended'} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3 text-xs text-text-muted">
              {service.serviceDetails?.url && (
                <a href={service.serviceDetails?.url} target="_blank" rel="noreferrer" className="max-w-full break-all text-info hover:underline">
                  Service URL
                </a>
              )}
              <Link to={`/services/${service.id}`} className="font-medium text-primary hover:underline">View details</Link>
              <a href={service.dashboardUrl} target="_blank" rel="noreferrer" className="text-info hover:underline">
                Dashboard
              </a>
              {service.branch && <span>Branch: {service.branch}</span>}
              {service.serviceDetails?.schedule && <span>Schedule: {service.serviceDetails?.schedule}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
