import dotenv from 'dotenv'

dotenv.config()

const nodeEnv = process.env.NODE_ENV ?? 'development'
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? (nodeEnv === 'production' ? '' : 'http://localhost:5173,http://127.0.0.1:5173'))
  .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean)

export const env = {
  serveClient: process.env.SERVE_CLIENT === 'true',
  clientDistDir: process.env.CLIENT_DIST_DIR,
  renderTimeoutMs: Number(process.env.RENDER_TIMEOUT_MS ?? 15000),
  defaultOwnerId: process.env.RENDER_OWNER_ID?.trim() || undefined,
  port: Number(process.env.PORT ?? 3001),
  renderApiKey: process.env.RENDER_API_KEY ?? '',
  nodeEnv,
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH ?? '',
  allowedOrigins,
  cookieSameSite: (process.env.COOKIE_SAME_SITE?.trim().toLowerCase() === 'none' ? 'None' : 'Lax') as 'None' | 'Lax',
  secureCookies: nodeEnv === 'production',
}
