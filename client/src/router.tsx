import { createBrowserRouter, Navigate, Outlet, useLocation, Link, useRouteError } from 'react-router-dom'
import { LoadingState, ErrorState } from './components/ui/States'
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
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-bg p-4"><LoadingState title="Checking session..." className="w-full max-w-sm" /></div>
  return authenticated ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />
}

function RouteError() {
  const error = useRouteError()
  return <div className="page-container"><ErrorState title="Something went wrong" description={error instanceof Error ? error.message : 'Unable to display this page.'} onRetry={() => window.location.reload()} action={<Link to="/" className="btn-secondary btn-sm">Dashboard</Link>} /></div>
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
