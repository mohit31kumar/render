import { useEffect, useState } from 'react'
import { get } from '../api'
import { Card } from '../components/ui/Card'
import { StatusIndicator } from '../components/ui/StatusIndicator'
import { Button } from '../components/ui/Button'

type ConnectionStatus = { connected: boolean; message?: string }

export default function Settings() {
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
      <h2 className="page-title">Settings</h2>
      <p className="page-subtitle">Render API connection status (read-only).</p>
      <Card className="mt-6">
        <h3 className="card text-text-primary">API Connection</h3>
        <div className="mt-2 flex items-center gap-2 text-sm">
          <StatusIndicator status={status?.connected ? 'live' : status ? 'failed' : 'unknown'}
            label={loading ? 'Checking...' : status?.connected ? 'Connected' : 'Disconnected'} size="md" />
        </div>
        {status?.message && <p role="alert" className="mt-2 text-xs text-danger">{status.message}</p>}
        <p className="mt-4 text-sm text-text-muted">
          The Render API key is configured only in the backend's environment settings.
          It is never entered or stored through this browser.
        </p>
        <div className="mt-4"><Button type="button" onClick={() => void checkConnection()} disabled={loading}>Check connection</Button></div>
      </Card>
    </div>
  )
}
