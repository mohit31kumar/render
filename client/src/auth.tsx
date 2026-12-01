import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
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
  async function refresh() {
    try {
      const session = await authRequest<{ authenticated: boolean }>('/session')
      setAuthenticated(session.authenticated)
    } catch {
      setAuthenticated(false)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void refresh() }, [])

  async function login(password: string) {
    await authRequest('/login', { method: 'POST', body: JSON.stringify({ password }) })
    setAuthenticated(true)
  }

  async function logout() {
    try {
      await authRequest('/logout', { method: 'POST' })
    } finally {
      setAuthenticated(false)
    }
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
