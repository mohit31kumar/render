import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { Router, type Request, type RequestHandler, type Response } from 'express'
import type { IncomingHttpHeaders } from 'node:http'
import { env } from './env.js'

const scrypt = promisify(scryptCallback)
export const SESSION_COOKIE = 'render_monitor_session'
const SESSION_TTL_MS = 8 * 60 * 60 * 1000
const MAX_SESSIONS = 12
const LOGIN_WINDOW_MS = 15 * 60 * 1000
const MAX_FAILURES = 5
type Session = { expiresAt: number }
type Failure = { count: number; expiresAt: number }

const sessions = new Map<string, Session>()
const failures = new Map<string, Failure>()
const sockets = new Map<string, Set<() => void>>()

function sessionKey(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function cleanExpired(): void {
  const now = Date.now()
  for (const [key, session] of sessions) if (session.expiresAt <= now) sessions.delete(key)
  for (const [key, entry] of failures) if (entry.expiresAt <= now) failures.delete(key)
}

export function assertAuthConfig(): void {
  const format = /^scrypt\$[A-Za-z0-9_-]{22,}\$[A-Za-z0-9_-]{80,}$/
  if (!format.test(env.adminPasswordHash)) {
    throw new Error('ADMIN_PASSWORD_HASH must be a valid scrypt hash. See server/scripts/hash-password.mjs')
  }
  if (env.cookieSameSite === 'none' && !env.secureCookies) {
    throw new Error('COOKIE_SAME_SITE=none requires HTTPS/production secure cookies')
  }
}

export function isTrustedOrigin(origin: string | undefined, headers: IncomingHttpHeaders): boolean {
  if (!origin) return false
  if (env.allowedOrigins.includes(origin)) return true

  // Browsers use the backend origin itself when the UI is served on the same host.
  // This does not open CORS to arbitrary origins: the Host header is set by the browser.
  const host = headers.host
  if (!host) return false
  return origin === `https://${host}` || (env.nodeEnv !== 'production' && origin === `http://${host}`)
}

export function getTokenFromCookie(header: string | undefined): string | null {
  for (const part of (header ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name !== SESSION_COOKIE) continue
    const value = rest.join('=')
    return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null
  }
  return null
}

export function getSession(header: string | undefined): { key: string; expiresAt: number } | null {
  const token = getTokenFromCookie(header)
  if (!token) return null
  const key = sessionKey(token)
  const entry = sessions.get(key)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    revokeSession(key)
    return null
  }
  return { key, expiresAt: entry.expiresAt }
}

function createSession(): string {
  cleanExpired()
  while (sessions.size >= MAX_SESSIONS) {
    const oldest = sessions.keys().next().value
    if (oldest === undefined) break
    revokeSession(oldest)
  }
  const token = randomBytes(32).toString('base64url')
  sessions.set(sessionKey(token), { expiresAt: Date.now() + SESSION_TTL_MS })
  return token
}

function cookieAttributes(maxAge: number): string {
  return [
    'Path=/',
    'HttpOnly',
    `SameSite=${env.cookieSameSite}`,
    `Max-Age=${maxAge}`,
    ...(env.secureCookies ? ['Secure'] : []),
  ].join('; ')
}

function setCookie(res: Response, token: string): void {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${token}; ${cookieAttributes(SESSION_TTL_MS / 1000)}`)
}

function clearCookie(res: Response): void {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${cookieAttributes(0)}`)
}

export function registerSessionSocket(key: string, close: () => void): () => void {
  let connections = sockets.get(key)
  if (!connections) {
    connections = new Set()
    sockets.set(key, connections)
  }
  connections.add(close)
  return () => {
    const current = sockets.get(key)
    current?.delete(close)
    if (current?.size === 0) sockets.delete(key)
  }
}

function revokeSession(key: string): void {
  sessions.delete(key)
  for (const close of sockets.get(key) ?? []) {
    try { close() } catch { /* already closed */ }
  }
  sockets.delete(key)
}

export const requireAdmin: RequestHandler = (req, res, next) => {
  const session = getSession(req.headers.cookie)
  if (!session) {
    res.status(401).json({ message: 'Authentication required' })
    return
  }
  res.locals.sessionKey = session.key
  next()
}

export const requireTrustedMutationOrigin: RequestHandler = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  if (!isTrustedOrigin(req.get('Origin'), req.headers)) {
    res.status(403).json({ message: 'Untrusted request origin' })
    return
  }
  next()
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  try {
    const salt = Buffer.from(parts[1], 'base64url')
    const target = Buffer.from(parts[2], 'base64url')
    if (salt.length < 16 || target.length !== 64) return false
    const actual = (await scrypt(password, salt, 64)) as Buffer
    return timingSafeEqual(actual, target)
  } catch {
    return false
  }
}

export const authRouter = Router()

authRouter.get('/session', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json({ authenticated: Boolean(getSession(req.headers.cookie)) })
})

authRouter.post('/login', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store')
    const ip = req.ip || req.socket.remoteAddress || 'unknown'
    cleanExpired()
    const failed = failures.get(ip)
    if (failed && failed.count >= MAX_FAILURES) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((failed.expiresAt - Date.now()) / 1000))))
      res.status(429).json({ message: 'Too many failed attempts. Try again later.' })
      return
    }
    const password = req.body?.password
    if (typeof password !== 'string' || password.length > 1024) {
      res.status(400).json({ message: 'A valid password is required' })
      return
    }
    if (!(await verifyPassword(password, env.adminPasswordHash))) {
      failures.set(ip, { count: (failed?.count ?? 0) + 1, expiresAt: failed?.expiresAt ?? Date.now() + LOGIN_WINDOW_MS })
      res.status(401).json({ message: 'Invalid credentials' })
      return
    }
    failures.delete(ip)
    const previous = getSession(req.headers.cookie)
    if (previous) revokeSession(previous.key)
    setCookie(res, createSession())
    res.json({ authenticated: true })
  } catch (error) {
    next(error)
  }
})

authRouter.post('/logout', requireAdmin, (req, res) => {
  revokeSession(res.locals.sessionKey as string)
  clearCookie(res)
  res.setHeader('Cache-Control', 'no-store')
  res.json({ authenticated: false })
})
