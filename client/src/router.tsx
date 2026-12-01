import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router-dom'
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
  return authenticated ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname }} />
}

export const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  {
    element: <Protected />,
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
