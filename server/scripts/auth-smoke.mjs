import assert from 'node:assert/strict'
import { randomBytes, scryptSync } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import WebSocket from 'ws'

const adminPassword = 'correct-password-for-security-smoke-2026'
const salt = randomBytes(24)
const hash = scryptSync(adminPassword, salt, 64)
const adminHash = `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`

const probe = createServer()
await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolve) })
const { port } = probe.address()
const trustedOrigin = 'http://127.0.0.1:' + port
await new Promise(resolve => probe.close(resolve))

const fixture = mkdtempSync(join(tmpdir(), 'render-monitor-client-'))
writeFileSync(join(fixture, 'index.html'), '<!doctype html><title>Render Monitor test</title>')
const child = spawn(process.execPath, ['dist/index.js'], {
  cwd: new URL('../', import.meta.url).pathname,
  env: {
    ...process.env, PORT: String(port), NODE_ENV: 'test',
    ALLOWED_ORIGINS: trustedOrigin,
    ADMIN_PASSWORD_HASH: adminHash, RENDER_API_KEY: 'not-a-real-key',
    SERVE_CLIENT: 'true', CLIENT_DIST_DIR: fixture, COOKIE_SAME_SITE: 'lax',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let output = ''
child.stdout.on('data', chunk => { output += String(chunk) })
child.stderr.on('data', chunk => { output += String(chunk) })
const base = `http://127.0.0.1:${port}`
async function request(path, options) {
  return fetch(base + path, options)
}
async function wsDenied() {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/api/render/logs/stream`, {
      headers: { Origin: trustedOrigin },
    })
    socket.once('unexpected-response', (_req, response) => {
      try { assert.equal(response.statusCode, 403); socket.terminate(); resolve() }
      catch (error) { reject(error) }
    })
    socket.once('open', () => { socket.close(); reject(new Error('Unauthorized WebSocket connected')) })
    socket.once('error', () => {}) // HTTP 403 may also emit an error event.
    setTimeout(() => { socket.terminate(); reject(new Error('Timed out waiting for WebSocket denial')) }, 3000).unref()
  })
}
try {
  let ready = false
  for (let attempt = 0; attempt < 40; attempt++) {
    if (child.exitCode !== null) throw new Error('Backend exited: ' + output)
    try {
      const health = await request('/health')
      if (health.ok) { ready = true; break }
    } catch { /* still starting */ }
    await sleep(150)
  }
  assert.equal(ready, true, 'Backend failed to start: ' + output)
  assert.match(await (await request('/services/srv-test', {headers: {Accept: 'text/html'}})).text(), /Render Monitor test/)
  assert.equal((await request('/api/unknown')).status, 404)
  assert.equal((await request('/missing.js')).status, 404)
  assert.equal((await request('/api/render/services')).status, 401)
  await wsDenied()

  assert.equal((await request('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://malicious.example' },
    body: JSON.stringify({ password: adminPassword }),
  })).status, 403)

  const bad = await request('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: trustedOrigin },
    body: JSON.stringify({ password: 'wrong' }),
  })
  assert.equal(bad.status, 401)

  const loggedIn = await request('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: trustedOrigin },
    body: JSON.stringify({ password: adminPassword }),
  })
  assert.equal(loggedIn.status, 200)
  const cookie = loggedIn.headers.get('set-cookie')
  assert(cookie?.includes('HttpOnly'), 'Session must be HttpOnly')
  assert(cookie?.includes('SameSite=Lax'), 'Local same-site cookie should be Lax')
  const cookiePair = cookie.split(';')[0]
  assert.equal((await (await request('/api/auth/session', { headers: { Cookie: cookiePair } })).json()).authenticated, true)

  // Authenticated upgrades must also validate the filters before contacting Render.
  await new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/api/render/logs/stream`, {
      headers: { Origin: trustedOrigin, Cookie: cookiePair },
    })
    let failure
    const timer = setTimeout(() => {
      socket.terminate()
      reject(new Error('Timed out waiting for invalid-filter rejection'))
    }, 3000)
    socket.once('message', data => {
      try { failure = JSON.parse(data.toString()) }
      catch (error) { clearTimeout(timer); socket.terminate(); reject(error) }
    })
    socket.once('error', error => { clearTimeout(timer); reject(error) })
    socket.once('close', code => {
      clearTimeout(timer)
      try {
        assert.equal(code, 1008)
        assert.equal(failure?.code, 'INVALID_QUERY')
        resolve()
      } catch (error) { reject(error) }
    })
  })

  const logout = await request('/api/auth/logout', {
    method: 'POST', headers: { Cookie: cookiePair, Origin: trustedOrigin },
  })
  assert.equal(logout.status, 200)
  assert.equal((await (await request('/api/auth/session', { headers: { Cookie: cookiePair } })).json()).authenticated, false)
  console.log('PASS: health, anonymous API/WS rejection, CSRF origin, bad/good login, cookie, logout')
} finally {
  child.kill('SIGTERM')
  rmSync(fixture, {recursive: true, force: true})
}
