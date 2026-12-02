import { useTheme, type Theme } from '../theme'
import { Select } from '../components/ui/Input'
import { PageHeader, LoadingState, EmptyState, ErrorState } from '../components/ui/States'
import { useEffect, useState } from 'react'
import { get } from '../api'
import { Card } from '../components/ui/Card'
import { StatusIndicator } from '../components/ui/StatusIndicator'
import { Button } from '../components/ui/Button'

type ConnectionStatus = { connected: boolean; message?: string }

export default function Settings() {
  const { theme, setTheme } = useTheme()
  const [status, setStatus] = useState<ConnectionStatus | null>(null)
  const [loading, setLoading] = useState(false)

  async function checkConnection() {
    setLoading(true)
    try {
      setStatus(await get<ConnectionStatus>('/connection/status'))
    } catch (error) {
      setStatus({ connected: false, message: error instanceof Error ? error.message : 'Connection check failed' })
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void checkConnection() }, [])

  return (
    <div className="page-container max-w-2xl">
      <PageHeader title="Settings" description="Manage your console preferences and check the secure Render connection." />
      <Card className="mt-6">
        <h3 className="section-heading">API connection</h3>
        <div className="mt-2 flex items-center gap-2 text-sm">
          <StatusIndicator status={status?.connected ? 'live' : status ? 'failed' : 'unknown'}
            label={loading ? 'Checking...' : status?.connected ? 'Connected' : status ? 'Disconnected' : 'Not checked'} size="md" />
        </div>
        {status?.message && <p role="alert" className="mt-2 text-xs text-danger">{status.message}</p>}
        <p className="mt-4 text-sm text-text-muted">
          The Render API key is configured only in the backend's environment settings.
          It is never entered or stored through this browser.
        </p>
        <div className="mt-4"><Button type="button" onClick={() => void checkConnection()} loading={loading}>Check connection</Button></div>
      </Card>
      <Card className="mt-4"><h3 className="section-heading">Appearance</h3><p className="my-2 text-sm text-text-muted">Select a theme for this browser.</p><Select label="Color theme" value={theme} onChange={e => setTheme(e.target.value as Theme)}><option value="system">System preference</option><option value="light">Light</option><option value="dark">Dark</option></Select></Card>
      <Card className="mt-4"><h3 className="section-heading">Session &amp; security</h3><p className="mt-2 text-sm text-text-secondary">Single-admin access. Session cookies are HTTP-only; API credentials stay on the server. Sessions expire after eight hours or a backend restart.</p></Card>
    </div>
  )
}
