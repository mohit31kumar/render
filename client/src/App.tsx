import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, Server, Rocket, FileText, Activity, Settings, LogOut, Menu, X, Monitor, Moon, Sun, Layers3 } from 'lucide-react'
import { StatusIndicator } from './components/ui/StatusIndicator'
import { Button } from './components/ui/Button'
import { useAuth } from './auth'
import { useTheme, type Theme } from './theme'
import { useQuery } from '@tanstack/react-query'
import { get, errorMessage } from './api'
import { useEffect, useRef, useState } from 'react'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/services', label: 'Services', icon: Server },
  { to: '/deployments', label: 'Deployments', icon: Rocket },
  { to: '/logs', label: 'Logs', icon: FileText },
  { to: '/metrics', label: 'Metrics', icon: Activity },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function ThemeControl() {
  const { theme, setTheme } = useTheme()
  const Icon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor
  return <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-2">
    <Icon size={16} aria-hidden="true" className="shrink-0 text-text-muted" />
    <select aria-label="Color theme" className="min-h-10 bg-transparent text-xs font-medium text-text-secondary outline-none" value={theme} onChange={e => setTheme(e.target.value as Theme)}>
      <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
    </select>
  </div>
}

export default function App() {
  const location = useLocation()
  const { logout, refresh } = useAuth()
  const [logoutError, setLogoutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const menu = useRef<HTMLButtonElement>(null)
  const main = useRef<HTMLElement>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const connection = useQuery({ queryKey: ['connection-status'], queryFn: ({ signal }) => get<{ connected: boolean }>('/connection/status', {}, signal), refetchInterval: 60000, retry: false })
  const current = navItems.find(item => item.to === '/' ? location.pathname === '/' : location.pathname === item.to || location.pathname.startsWith(item.to + '/'))?.label ?? 'Console'
  useEffect(() => {
    const handleUnauthorized = () => { void refresh() }
    window.addEventListener('render-monitor:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('render-monitor:unauthorized', handleUnauthorized)
  }, [refresh])
  useEffect(() => { dialog.current?.close(); main.current?.scrollTo({ top: 0 }) }, [location.pathname])
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)')
    const close = () => { if (media.matches) dialog.current?.close() }
    media.addEventListener('change', close)
    return () => media.removeEventListener('change', close)
  }, [])
  function openMenu() {
    if (!dialog.current?.open) { dialog.current?.showModal(); setMobileOpen(true) }
  }
  async function signOut() {
    setLogoutError(''); setSigningOut(true)
    try { await logout() } catch (error) { setLogoutError(errorMessage(error)) } finally { setSigningOut(false) }
  }
  function navigation(mobile = false) {
    return <>
      <div className="flex min-h-[76px] items-center gap-3 border-b border-border px-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary"><Layers3 size={22} aria-hidden="true" /></div>
        <div className="min-w-0 flex-1"><p className="font-semibold tracking-tight text-text-primary">Render Monitor</p><p className="text-xs text-text-muted">Infrastructure console</p></div>
        {mobile && <Button variant="ghost" size="sm" aria-label="Close navigation" onClick={() => dialog.current?.close()}><X size={20} /></Button>}
      </div>
      <nav aria-label={mobile ? 'Mobile navigation' : 'Main navigation'} className="min-h-0 flex-1 overflow-y-auto p-3">
        <p className="px-3 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-wider text-text-muted">Workspace</p>
        {navItems.map(({to,label,icon:Icon}) => <NavLink key={to} to={to} end={to === '/'} onClick={() => mobile && dialog.current?.close()}
          className={({isActive}) => `mb-1 flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-primary/10 text-primary' : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'}`}>
          <Icon size={18} aria-hidden="true" className="shrink-0" /><span>{label}</span>
        </NavLink>)}
      </nav>
      <div className="border-t border-border p-4">
        <div className="mb-3 rounded-lg border border-border bg-surface-elevated p-3">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-text-muted">Render API</p>
          <StatusIndicator status={connection.isError ? 'failed' : connection.data?.connected ? 'live' : 'unknown'} label={connection.isError ? 'Disconnected' : connection.data?.connected ? 'Connected' : 'Checking connection'} size="sm" role="status" />
        </div>
        {logoutError && <p role="alert" className="mb-2 text-xs text-danger">{logoutError}</p>}
        <Button variant="ghost" fullWidth disabled={signingOut} onClick={() => void signOut()} icon={<LogOut size={17} />}>{signingOut ? 'Signing out...' : 'Sign out'}</Button>
      </div>
    </>
  }
  return <div className="app-shell flex w-full overflow-hidden bg-bg text-text-secondary">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-3">Skip to content</a>
    <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-surface lg:flex">{navigation()}</aside>
    <dialog ref={dialog} id="mobile-navigation" aria-label="Navigation menu" className="nav-dialog border-r border-border bg-surface p-0 text-text-primary"
      onClose={() => {setMobileOpen(false); if (menu.current?.offsetParent) menu.current.focus()}}
      onClick={e => {if (e.target === e.currentTarget) { const rect = e.currentTarget.getBoundingClientRect(); if (e.clientX > rect.right) e.currentTarget.close() }}}>
      <div className="flex h-full flex-col">{navigation(true)}</div>
    </dialog>
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex min-h-[64px] shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Button ref={menu} variant="ghost" size="sm" className="lg:hidden" aria-label="Open navigation" aria-controls="mobile-navigation" aria-expanded={mobileOpen} onClick={openMenu}><Menu size={22}/></Button>
          <div className="min-w-0"><p className="hidden text-[11px] font-medium uppercase tracking-wider text-text-muted sm:block">Console</p><p className="truncate text-sm font-semibold text-text-primary">{current}</p></div>
        </div>
        <div className="flex shrink-0 items-center gap-3"><span className="hidden text-xs text-text-muted sm:inline">Private workspace</span><ThemeControl /></div>
      </header>
      <main id="main-content" ref={main} tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-auto focus:outline-none"><Outlet /></main>
    </div>
  </div>
}
