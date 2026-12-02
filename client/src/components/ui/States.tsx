import { AlertCircle, Inbox, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './Button'

type StateProps = {
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
}
export function LoadingState({ title = 'Loading...', description, className = '' }: Partial<StateProps>) {
  return <div role="status" className={`flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-surface p-6 text-center ${className}`}>
    <LoaderCircle size={24} aria-hidden="true" className="animate-spin text-primary" />
    <p className="text-sm font-medium text-text-primary">{title}</p>
    {description && <p className="max-w-sm text-sm text-text-muted">{description}</p>}
  </div>
}
export function EmptyState({ title, description, action, className = '' }: StateProps) {
  return <div className={`flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface p-6 text-center ${className}`}>
    <Inbox size={24} aria-hidden="true" className="text-text-muted" />
    <p className="text-sm font-semibold text-text-primary">{title}</p>
    {description && <p className="max-w-sm text-sm text-text-muted">{description}</p>}
    {action && <div className="mt-2">{action}</div>}
  </div>
}
export function ErrorState({ title = 'Unable to load data', description, onRetry, action, className = '' }: Partial<StateProps> & {onRetry?: () => void}) {
  return <div role="alert" className={`flex flex-col items-start gap-2 rounded-xl border border-danger/30 bg-surface p-5 ${className}`}>
    <div className="flex items-center gap-2 text-danger"><AlertCircle size={18} aria-hidden="true" /><p className="font-semibold">{title}</p></div>
    {description && <p className="text-sm text-text-secondary">{description}</p>}
    {(onRetry || action) && <div className="mt-2 flex flex-wrap gap-2">{onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Retry</Button>}{action}</div>}
  </div>
}
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return <header className="flex flex-wrap items-start justify-between gap-4">
    <div className="min-w-0"><h1 className="page-title">{title}</h1>{description && <p className="page-subtitle">{description}</p>}</div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>
}
