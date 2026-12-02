import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { WebSocketServer, WebSocket } from 'ws'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { env } from './env.js'
import { router, resolveLogQuery } from './routes.js'
import { appendQuery, assertRenderConfig } from './renderApi.js'
import { asApiError, errorHandler } from './errors.js'
import type { Input } from './validation.js'
import {
  assertAuthConfig, authRouter, getSession, isTrustedOrigin,
  registerSessionSocket, requireAdmin, requireTrustedMutationOrigin,
} from './auth.js'

assertAuthConfig()
assertRenderConfig()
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

// Optional single-origin deployment: the React build is served by the API service.
app.use('/api', (_req, res) => { res.status(404).json({ code: 'NOT_FOUND', message: 'API endpoint not found' }) })
if (env.serveClient) {
  const directory = env.clientDistDir ? resolve(env.clientDistDir) : fileURLToPath(new URL('../../client/dist/', import.meta.url))
  const index = join(directory, 'index.html')
  if (!existsSync(index)) throw new Error('SERVE_CLIENT=true requires a built client/dist/index.html')
  app.use(express.static(directory, { index: false, dotfiles: 'deny', setHeaders(res, path) {
    if (path.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache')
  } }))
  app.get('*', (req, res, next) => {
    if (!req.accepts('html') || /\.[^/]+$/.test(req.path)) return next()
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(index)
  })
}
app.use(errorHandler)

const server = createServer(app)
const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 })

// Reject unauthenticated upgrades *before* establishing the browser WebSocket.
server.on('upgrade', (req, socket, head) => {
  let pathname: string
  try { pathname = new URL(req.url ?? '/', 'http://localhost').pathname }
  catch { socket.destroy(); return }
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
      const input: Input = Object.create(null)
      for (const key of new Set(url.searchParams.keys())) {
        const values = url.searchParams.getAll(key)
        input[key] = values.length === 1 ? values[0] : values
      }
      const filters = await resolveLogQuery(input)
      // Session may have ended while the workspace lookup was in flight.
      if (ws.readyState !== WebSocket.OPEN || !getSession(req.headers.cookie)) {
        ws.close(1008, 'Session ended')
        return
      }
      const queryString = new URLSearchParams()
      appendQuery(queryString, filters)
      const upstream = 'wss://api.render.com/v1/logs/subscribe?' + queryString.toString()
      renderWs = new WebSocket(upstream, {
        headers: { Authorization: 'Bearer ' + env.renderApiKey },
        handshakeTimeout: env.renderTimeoutMs,
        maxPayload: 8 * 1024 * 1024,
      })
      renderWs.on('message', (data) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(data.toString())
      })
      renderWs.on('error', () => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'error', code: 'RENDER_STREAM_ERROR', message: 'Upstream log stream failed' }))
          ws.close(1011, 'Upstream stream failed')
        }
      })
      renderWs.on('close', () => {
        if (ws.readyState === WebSocket.OPEN) ws.close(1000, 'Render stream closed')
      })
    } catch (error) {
      if (ws.readyState === WebSocket.OPEN) {
        const failure = asApiError(error)
        ws.send(JSON.stringify({ type: 'error', code: failure.code, message: failure.message }))
        ws.close(failure.status >= 500 ? 1011 : 1008, 'Log stream unavailable')
      }
    }
  })()
})

server.listen(env.port, () => {
  console.log(`Render Monitor backend listening on :${env.port}`)
})
