import { renderApi } from './renderApi.js'
import { env } from './env.js'
import { ApiError } from './errors.js'

const TTL = 5 * 60 * 1000
let cachedOwners: { ids: string[]; until: number } | undefined
let pendingOwners: Promise<string[]> | undefined

async function loadOwners(): Promise<string[]> {
  const ids: string[] = []
  let cursor: string | undefined
  const seen = new Set<string>()
  for (let page = 0; page < 100; page++) {
    const owners = await renderApi<Array<{ owner: { id: string }; cursor?: string }>>(undefined, {
      path: '/owners', query: { limit: 100, cursor },
    })
    if (!Array.isArray(owners) || owners.some(row => !row?.owner || typeof row.owner.id !== 'string')) {
      throw new ApiError(502, 'RENDER_INVALID_RESPONSE', 'Render returned invalid workspace data')
    }
    ids.push(...owners.map(row => row.owner.id))
    if (owners.length < 100) return [...new Set(ids)]
    cursor = owners[owners.length - 1]?.cursor
    if (!cursor || seen.has(cursor)) throw new ApiError(502, 'RENDER_INVALID_RESPONSE', 'Render workspace pagination failed')
    seen.add(cursor)
  }
  throw new ApiError(502, 'RENDER_WORKSPACE_LIMIT', 'Workspace listing exceeded the supported pagination limit')
}

export async function getOwnerIds(): Promise<string[]> {
  if (cachedOwners && Date.now() < cachedOwners.until) return cachedOwners.ids
  if (!pendingOwners) {
    pendingOwners = loadOwners().then(ids => {
      cachedOwners = { ids, until: Date.now() + TTL }
      return ids
    }).finally(() => { pendingOwners = undefined })
  }
  return pendingOwners
}

const serviceOwners = new Map<string, { id: string; until: number }>()
async function getServiceOwner(resource: string): Promise<string> {
  const cached = serviceOwners.get(resource)
  if (cached && cached.until > Date.now()) return cached.id
  const response = await renderApi<{ ownerId?: string; service?: { ownerId?: string } }>(undefined, { path: '/services/' + resource })
  const owner = response?.ownerId ?? response?.service?.ownerId
  if (!owner || typeof owner !== 'string') throw new ApiError(502, 'RENDER_INVALID_RESPONSE', 'Render did not return the service workspace')
  if (serviceOwners.size >= 500) serviceOwners.clear()
  serviceOwners.set(resource, { id: owner, until: Date.now() + TTL })
  return owner
}

export async function resolveOwnerId(explicit?: string, resources: string[] = []): Promise<string> {
  const accessible = await getOwnerIds()
  if (!accessible.length) throw new ApiError(409, 'RENDER_NO_WORKSPACE', 'No workspaces are accessible to this Render API key')
  const selected = explicit || env.defaultOwnerId
  if (selected) {
    if (!accessible.includes(selected)) throw new ApiError(400, 'INVALID_WORKSPACE', 'Selected workspace is not accessible')
    return selected
  }
  if (accessible.length === 1) return accessible[0]
  // When multiple workspaces are available, infer the workspace for selected
  // services; never silently choose the first workspace.
  if (resources.length) {
    const inferred = new Set(await Promise.all(resources.map(getServiceOwner)))
    if (inferred.size === 1) {
      const owner = [...inferred][0]
      if (accessible.includes(owner)) return owner
    }
  }
  throw new ApiError(400, 'WORKSPACE_REQUIRED', 'Choose a workspace or resources belonging to a single workspace')
}
