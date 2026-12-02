import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { LockKeyhole, LoaderCircle } from 'lucide-react'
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
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-border bg-surface p-8 shadow-md space-y-5">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-primary/10 p-3 text-primary"><LockKeyhole size={22} /></div>
          <div><h1 className="text-xl font-semibold text-text-primary">Render Monitor</h1>
          <p className="text-xs text-text-muted">Private infrastructure console</p></div>
        </div>
        <div>
          <label htmlFor="admin-password" className="form-label">Admin password</label>
          <input id="admin-password" autoFocus type="password" autoComplete="current-password"
            required value={password} onChange={event => setPassword(event.target.value)}
            className="form-input" placeholder="Enter admin password" />
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" disabled={submitting} className="btn-primary w-full py-2 disabled:opacity-60">
          {submitting && <LoaderCircle className="animate-spin" size={16} />}
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
