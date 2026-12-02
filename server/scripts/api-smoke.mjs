import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { Agent, MockAgent, setGlobalDispatcher, fetch } from 'undici'

process.env.NODE_ENV = 'test'
process.env.RENDER_API_KEY = 'test-only-not-a-real-key'
process.env.RENDER_TIMEOUT_MS = '1000'
delete process.env.RENDER_OWNER_ID

const { router, resolveLogQuery } = await import('../dist/routes.js')
const { errorHandler } = await import('../dist/errors.js')
const { renderApi, appendQuery } = await import('../dist/renderApi.js')
const agent = new MockAgent()
agent.disableNetConnect()
const local = new Agent()
setGlobalDispatcher(agent)
const upstream = agent.get('https://api.render.com')

const app = express()
app.use('/api/render', router)
app.use(errorHandler)
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port + '/api/render'

async function check(path, status, code) {
  const response = await fetch(base + path, { dispatcher: local })
  assert.equal(response.status, status, path)
  const body = await response.json()
  if (code) assert.equal(body.code, code, path)
  return { body, response }
}

try {
  // Input failures must return before making any upstream request.
  await check('/services?limit=-1', 400, 'INVALID_QUERY')
  await check('/services?limit=101', 400, 'INVALID_QUERY')
  await check('/services?limit=2&limit=3', 400, 'INVALID_QUERY')
  await check('/services/%2E%2E%2Fowners', 400, 'INVALID_QUERY')
  await check('/deploys/dep-test', 400, 'INVALID_QUERY')
  await check('/logs', 400, 'INVALID_QUERY')
  await check('/logs?resource=srv-1&direction=wrong', 400, 'INVALID_QUERY')
  await check('/logs/values?resource=srv-1&label=unknown', 400, 'INVALID_QUERY')
  await check('/metrics/cpu?resource=srv-1&resolutionSeconds=10', 400, 'INVALID_QUERY')
  await check('/metrics/cpu?resource=srv-1&startTime=bad', 400, 'INVALID_QUERY')
  await check('/metrics/cpu?resource=srv-1&startTime=2026-12-02T01:00:00Z&endTime=2026-12-02T00:00:00Z', 400, 'INVALID_QUERY')
  await check('/metrics/unknown', 404, 'UNKNOWN_METRIC')
  await check('/unknown', 404, 'NOT_FOUND')

  upstream.intercept({ path: '/v1/services?limit=100', method: 'GET', headers: { authorization: 'Bearer test-only-not-a-real-key' } })
    .reply(200, [{ service: { id: 'srv-1', ownerId: 'tea-1' }, cursor: 'c1' }])
  assert.equal((await check('/services', 200)).body[0].service.id, 'srv-1')

  upstream.intercept({ path: '/v1/services/srv-1/deploys?limit=20&status=live&status=build_failed', method: 'GET' })
    .reply(200, [])
  await check('/services/srv-1/deploys?status=live,build_failed', 200)

  // Real API workspace envelope and repeated log parameters.
  upstream.intercept({ path: '/v1/owners?limit=100', method: 'GET' })
    .reply(200, [{ owner: { id: 'tea-1' }, cursor: 'c1' }, { owner: { id: 'tea-2' }, cursor: 'c2' }])
  upstream.intercept({ path: '/v1/services/srv-1', method: 'GET' }).reply(200, { id: 'srv-1', ownerId: 'tea-2' })
  const query = await resolveLogQuery({ resource: 'srv-1', type: 'app,build', text: 'one,two' })
  assert.equal(query.ownerId, 'tea-2')
  assert.deepEqual(query.type, ['app', 'build'])
  assert.deepEqual(query.text, ['one,two'])
  const params = new URLSearchParams()
  appendQuery(params, query)
  assert.deepEqual(params.getAll('type'), ['app', 'build'])
  assert.equal(params.get('ownerId'), 'tea-2')
  await check('/logs?resource=srv-1&ownerId=tea-unknown', 400, 'INVALID_WORKSPACE')
  upstream.intercept({ path: '/v1/logs?resource=srv-1&ownerId=tea-2&limit=100', method: 'GET' })
    .reply(200, { logs: [], hasMore: false })
  assert.deepEqual((await check('/logs?resource=srv-1', 200)).body.logs, [])
  upstream.intercept({ path: '/v1/logs/values?resource=srv-1&ownerId=tea-2&limit=100&label=type', method: 'GET' })
    .reply(200, ['app'])
  assert.deepEqual((await check('/logs/values?resource=srv-1&label=type', 200)).body, ['app'])

  upstream.intercept({ path: '/v1/metrics/cpu?resource=srv-1&resolutionSeconds=60', method: 'GET' })
    .reply(200, [])
  await check('/metrics/cpu?resource=srv-1', 200)

  upstream.intercept({ path: '/v1/services/srv-missing', method: 'GET' }).reply(404, {})
  await check('/services/srv-missing', 404, 'RENDER_NOT_FOUND')
  upstream.intercept({ path: '/v1/services?limit=1', method: 'GET' }).reply(401, { message: 'secret upstream details' })
  const failed = await check('/connection/status', 502, 'RENDER_CREDENTIALS')
  assert.equal(failed.body.connected, false)
  assert(!JSON.stringify(failed.body).includes('secret upstream details'))

  upstream.intercept({ path: '/v1/services?limit=100', method: 'GET' }).reply(429, {}, { headers: { 'Retry-After': '12' } })
  const limited = await check('/services', 429, 'RENDER_RATE_LIMIT')
  assert.equal(limited.response.headers.get('retry-after'), '12')
  upstream.intercept({ path: '/v1/services?limit=100', method: 'GET' }).reply(503, {})
  await check('/services', 502, 'RENDER_UPSTREAM')
  upstream.intercept({ path: '/v1/services?limit=100', method: 'GET' }).reply(200, 'not JSON')
  await check('/services', 502, 'RENDER_INVALID_RESPONSE')
  upstream.intercept({ path: '/v1/services?limit=100', method: 'GET' }).reply(200, []).delay(1500)
  await check('/services', 504, 'RENDER_TIMEOUT')

  await assert.rejects(renderApi(undefined, { path: '/services/../owners' }), { code: 'INVALID_RESOURCE_PATH' })
  agent.assertNoPendingInterceptors()
  console.log('PASS: REST validation, workspace inference/cache, log and metric query contracts, upstream errors, rate limits and timeout')
} finally {
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
  await local.close()
  await agent.close()
}
