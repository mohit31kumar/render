import { defineConfig, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'

function previewProxy(): Record<string, ProxyOptions | string> | undefined {
  const configured = process.env.BACKEND_PROXY_TARGET?.trim()
  if (!configured) return undefined
  const target = new URL(configured)
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)
  if ((target.protocol !== 'https:' && !(loopback && target.protocol === 'http:')) ||
      target.username || target.password || target.pathname !== '/' || target.search || target.hash) {
    throw new Error('BACKEND_PROXY_TARGET must be a trusted HTTPS backend origin (HTTP only for local loopback)')
  }
  // Preserve the browser Origin for the backend's CSRF and WebSocket checks.
  // Do not rewrite the cookie Domain or expose this setting in VITE_* variables.
  const options = { target: target.origin, changeOrigin: true, secure: true }
  return {
    '/api/render/logs/stream': { ...options, ws: true, rewriteWsOrigin: false },
    '/api': options,
  }
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api/render/logs/stream': {
        target: 'ws://localhost:3001',
        ws: true,
      },
      '/api': 'http://localhost:3001',
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: ['render-web-4f5v.onrender.com'],
    cors: false,
    proxy: previewProxy(),
  },
})
