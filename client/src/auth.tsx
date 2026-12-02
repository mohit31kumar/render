import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { authRequest } from './api'

type AuthContextValue = {
  authenticated: boolean
  loading: boolean
  login: (password: string) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}
const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()
  const revision = useRef(0)
  const refresh = useCallback(async () => {
    const request = ++revision.current
    try {
      const session = await authRequest<{ authenticated: boolean }>('/session')
      if (request !== revision.current) return
      if (!session.authenticated) queryClient.clear()
      setAuthenticated(session.authenticated)
    } catch {
      if (request === revision.current) { queryClient.clear(); setAuthenticated(false) }
    } finally {
      if (request === revision.current) setLoading(false)
    }
  }, [queryClient])
  useEffect(() => { void refresh() }, [refresh])

  async function login(password: string) {
    ++revision.current
    setLoading(false)
    await authRequest('/login', { method: 'POST', body: JSON.stringify({ password }) })
    const session = await authRequest<{ authenticated: boolean }>('/session')
    if (!session.authenticated) throw new Error('Password accepted, but the session is unavailable. Use the same-origin deployment URL, or verify HTTPS, COOKIE_SAME_SITE=none and browser third-party cookie settings for separate services.')
    queryClient.clear()
    setAuthenticated(true)
    setLoading(false)
  }

  async function logout() {
    ++revision.current
    await authRequest('/logout', { method: 'POST' })
    queryClient.clear()
    setAuthenticated(false)
  }

  return (
    <AuthContext.Provider value={{ authenticated, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('AuthProvider missing')
  return auth
}
