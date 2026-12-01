import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { WebSocketServer, WebSocket } from 'ws'
import { createServer } from 'node:http'
import { env } from './env.js'
import { router } from './routes.js'
import {
  assertAuthConfig, authRouter, getSession, isTrustedOrigin,
  registerSessionSocket, requireAdmin, requireTrustedMutationOrigin,
} from './auth.js'

assertAuthConfig()
if (env.nodeEnv === 'production' && env.allowedOrigins.length === 0) {
  throw new Error('Set ALLOWED_ORIGINS for the production frontend')
}

const app = express()
app.disable('x-powered-by')
app.use(cors({
  origin(origin, callback) {
    if (!origin || env.allowedOrigins.includes(origin)) return callback(null, true)
    callback(null, false)
  },
  credentials: true,
}))
app.use(express.json({ limit: '8kb' }))
app.use('/health', (_req, res) => res.json({ status: 'ok' }))
app.use('/api/auth', requireTrustedMutationOrigin, authRouter)
app.use('/api/render', requireAdmin, router)

// Express 4 does not automatically forward rejected async handlers; Phase 03
// will normalize those handlers. Avoid leaking internal errors in production.
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Request failed:', err)
  const status = typeof err.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500
  res.status(status).json({
    message: status === 500 && env.nodeEnv === 'production' ? 'Internal server error' : (err.message ?? 'Internal server error'),
    ...(env.nodeEnv === 'development' ? { stack: err.stack } : {}),
  })
})

const server = createServer(app)
const wss = new WebSocketServer({ noServer: true })

// Reject unauthenticated upgrades *before* establishing the browser WebSocket.
server.on('upgrade', (req, socket, head) => {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
  if (pathname !== '/api/render/logs/stream') {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n')
    socket.destroy()
    return
  }
  const origin = req.headers.origin
  const session = getSession(req.headers.cookie)
  if (!session || !isTrustedOrigin(origin)) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    socket.destroy()
    return
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req)
  })
})

wss.on('connection', (ws: WebSocket, req) => {
  const session = getSession(req.headers.cookie)
  if (!session) {
    ws.close(1008, 'Session expired')
    return
  }
  const sessionKey = session.key
  let renderWs: WebSocket | undefined
  const unregister = registerSessionSocket(sessionKey, () => {
    renderWs?.close()
    ws.close(1008, 'Session ended')
  })
  ws.on('close', () => {
    unregister()
    renderWs?.close()
  })
  void (async () => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const queryString = new URLSearchParams(url.searchParams)
      if (!env.renderApiKey) {
        ws.close(1011, 'Render API not configured')
        return
      }
      // Phase 03/04 will finalize workspace selection and log filter contracts.
      const upstream = `wss://api.render.com/v1/logs/subscribe?${queryString.toString()}`
      ws.send(JSON.stringify({ type: 'info', message: 'Connecting to Render log stream...' }))
      renderWs = new WebSocket(upstream, {
        headers: { Authorization: `Bearer ${env.renderApiKey}` },
      })
      renderWs.on('open', () => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'info', message: 'Connected to Render log stream' }))
        }
      })
      renderWs.on('message', (data) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(data.toString())
      })
      renderWs.on('error', () => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'error', message: 'Upstream log stream failed' }))
      })
      renderWs.on('close', () => {
        if (ws.readyState === WebSocket.OPEN) ws.close(1000, 'Render stream closed')
      })
    } catch {
      if (ws.readyState === WebSocket.OPEN) ws.close(1011, 'Log stream unavailable')
    }
  })()
})

server.listen(env.port, () => {
  console.log(`Render Monitor backend listening on :${env.port}`)
})
