import { createBrowserRouter, Navigate, Outlet, useLocation, Link, useRouteError } from 'react-router-dom'
import { useAuth } from './auth'
import App from './App'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Services from './pages/Services'
import ServiceDetail from './pages/ServiceDetail'
import Deployments from './pages/Deployments'
import DeploymentDetail from './pages/DeploymentDetail'
import Logs from './pages/Logs'
import Metrics from './pages/Metrics'
import Settings from './pages/Settings'

function Protected() {
  const { authenticated, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-bg text-text-muted">Checking session...</div>
  return authenticated ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />
}

function RouteError() {
  const error = useRouteError()
  return <div className="page-container"><h2 className="page-title">Something went wrong</h2><p role="alert" className="mt-3 text-sm text-danger">{error instanceof Error ? error.message : 'Unable to display this page.'}</p><div className="mt-4 flex gap-4"><button onClick={() => window.location.reload()} className="text-info underline">Reload</button><Link to="/" className="text-info underline">Dashboard</Link></div></div>
}
export const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  {
    element: <Protected />,
    errorElement: <RouteError />,
    children: [{
      element: <App />,
      children: [
        { path: '/', element: <Dashboard /> },
        { path: '/services', element: <Services /> },
        { path: '/services/:id', element: <ServiceDetail /> },
        { path: '/deployments', element: <Deployments /> },
        { path: '/deployments/:id', element: <DeploymentDetail /> },
        { path: '/logs', element: <Logs /> },
        { path: '/metrics', element: <Metrics /> },
        { path: '/settings', element: <Settings /> },
        { path: '*', element: <Navigate to="/" replace /> },
      ],
    }],
  },
])
