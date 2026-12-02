import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { LockKeyhole } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { useAuth } from '../auth'

export default function Login() {
  const { authenticated, login } = useAuth()
  const location = useLocation()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const requested = (location.state as { from?: string } | null)?.from
  const destination = requested?.startsWith('/') && !requested.startsWith('//') ? requested : '/'
  if (authenticated) return <Navigate to={destination} replace />

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login(password)
      setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg p-5">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-md sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-primary/10 p-3 text-primary"><LockKeyhole size={22} /></div>
          <div><h1 className="text-xl font-semibold text-text-primary">Render Monitor</h1>
          <p className="text-xs text-text-muted">Private infrastructure console</p></div>
        </div>
        <div><h2 className="text-lg font-semibold text-text-primary">Sign in to your workspace</h2><p className="mt-1 text-sm text-text-muted">Use your configured administrator password.</p></div>
        <Input id="admin-password" label="Admin password" autoFocus type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter admin password" error={error || undefined} />
        <Button type="submit" loading={submitting} fullWidth>{submitting ? 'Signing in...' : 'Sign in'}</Button>
        <p className="border-t border-border pt-4 text-center text-xs text-text-muted">Read-only monitoring · Secure admin session</p>
      </form>
    </div>
  )
}
