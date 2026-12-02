import { Router } from 'express'
import { renderApi, type RenderQuery } from './renderApi.js'
import { resolveOwnerId } from './owners.js'
import { ApiError, asyncRoute, sendApiError } from './errors.js'
import { id, ids, list, scalar, oneOf, numberValue, pagination, range, logFilters, type Input } from './validation.js'

export const router = Router()
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next() })

router.get('/connection/status', asyncRoute(async (req, res) => {
  try {
    await renderApi(req, { path: '/services', query: { limit: 1 } })
    res.json({ connected: true })
  } catch (error) {
    sendApiError(res, error, { connected: false })
  }
}))

router.get('/services', asyncRoute(async (req, res) => {
  const query = { ...pagination(req.query, 100), ownerId: ids(req.query, 'ownerId') }
  res.json(await renderApi(req, { path: '/services', query }))
}))

router.get('/services/:id', asyncRoute(async (req, res) => {
  res.json(await renderApi(req, { path: '/services/' + id(req.params.id, 'serviceId') }))
}))

router.get('/services/:id/deploys', asyncRoute(async (req, res) => {
  const query = { ...pagination(req.query), status: list(req.query, 'status') }
  res.json(await renderApi(req, { path: '/services/' + id(req.params.id, 'serviceId') + '/deploys', query }))
}))

router.get('/deploys/:id', asyncRoute(async (req, res) => {
  const service = id(scalar(req.query, 'serviceId', true), 'serviceId')
  res.json(await renderApi(req, { path: '/services/' + service + '/deploys/' + id(req.params.id, 'deployId') }))
}))

router.get('/services/:id/events', asyncRoute(async (req, res) => {
  const query = { ...pagination(req.query), eventType: list(req.query, 'eventType') }
  res.json(await renderApi(req, { path: '/services/' + id(req.params.id, 'serviceId') + '/events', query }))
}))

export async function resolveLogQuery(input: Input): Promise<RenderQuery> {
  const query = logFilters(input)
  query.ownerId = await resolveOwnerId(query.ownerId as string | undefined, query.resource as string[])
  return query
}

router.get('/logs', asyncRoute(async (req, res) => {
  res.json(await renderApi(req, { path: '/logs', query: await resolveLogQuery(req.query) }))
}))

router.get('/logs/values', asyncRoute(async (req, res) => {
  const label = oneOf(req.query, 'label', ['instance', 'host', 'statusCode', 'method', 'level', 'type'], true)
  const query = await resolveLogQuery(req.query)
  query.label = label
  res.json(await renderApi(req, { path: '/logs/values', query }))
}))

// Keep existing endpoint names; only allow the supported metric set.
const metrics = new Set(['cpu', 'memory', 'http-requests', 'http-latency', 'bandwidth', 'bandwidth-sources', 'disk-usage', 'instance-count'])
router.get('/metrics/:metric', asyncRoute(async (req, res) => {
  const metric = id(req.params.metric, 'metric')
  if (!metrics.has(metric)) throw new ApiError(404, 'UNKNOWN_METRIC', 'Unsupported metric')
  const query: RenderQuery = {
    resource: ids(req.query, 'resource', true),
    ...range(req.query),
    resolutionSeconds: numberValue(req.query, 'resolutionSeconds', 30, Number.MAX_SAFE_INTEGER, 60),
  }
  if (metric === 'cpu' || metric === 'memory') query.instance = ids(req.query, 'instance')
  if (metric !== 'http-latency') query.aggregationMethod = scalar(req.query, 'aggregationMethod')
  if (metric === 'http-latency') query.quantile = numberValue(req.query, 'quantile', 0, 1, 0.95)
  if (metric === 'http-latency' || metric === 'http-requests') {
    query.host = list(req.query, 'host', false)
    query.path = list(req.query, 'path', false)
  }
  res.json(await renderApi(req, { path: '/metrics/' + metric, query }))
}))

router.get('/workspaces', asyncRoute(async (req, res) => {
  res.json(await renderApi(req, { path: '/owners', query: pagination(req.query, 100) }))
}))

router.get('/logs/stream/info', (_req, res) => {
  res.json({ path: '/api/render/logs/stream', message: 'Connect using a valid session cookie and log filters' })
})

router.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'API endpoint not found')))
