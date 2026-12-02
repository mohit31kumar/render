import { ApiError } from './errors.js'
import type { RenderQuery } from './renderApi.js'

export type Input = Record<string, unknown>
export function bad(field: string, detail: string): never {
  throw new ApiError(400, 'INVALID_QUERY', `${field}: ${detail}`)
}

export function scalar(input: Input, field: string, required = false): string | undefined {
  const value = input[field]
  if (value === undefined || value === '') {
    if (required) bad(field, 'is required')
    return undefined
  }
  if (typeof value !== 'string' || value.length > 2048 || !value.trim()) bad(field, 'must be a non-empty string')
  return value
}

export function id(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value)) bad(field, 'must be a valid resource ID')
  return value
}

export function list(input: Input, field: string, splitComma = true): string[] | undefined {
  const value = input[field]
  if (value === undefined || value === '') return undefined
  const raw = Array.isArray(value) ? value : [value]
  if (raw.some(v => typeof v !== 'string')) bad(field, 'must be a string or repeated strings')
  const values = (raw as string[]).flatMap(v => splitComma ? v.split(',').map(s => s.trim()) : [v])
  if (!values.length || values.length > 100 || values.some(v => !v.trim() || v.length > 2048)) bad(field, 'contains an invalid value')
  return values
}

export function ids(input: Input, field: string, required = false): string[] | undefined {
  const values = list(input, field)
  if (!values && required) bad(field, 'is required')
  return values?.map(v => id(v, field))
}

export function numberValue(input: Input, field: string, min: number, max: number, fallback?: number, integer = false): number | undefined {
  const raw = scalar(input, field)
  if (raw === undefined) return fallback
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) bad(field, 'must be numeric')
  const result = Number(raw)
  if (!Number.isFinite(result) || result < min || result > max || (integer && !Number.isInteger(result))) {
    bad(field, `must be ${integer ? 'an integer' : 'a number'} from ${min} to ${max}`)
  }
  return result
}

export function oneOf(input: Input, field: string, allowed: readonly string[], required = false): string | undefined {
  const value = scalar(input, field, required)
  if (value !== undefined && !allowed.includes(value)) bad(field, `must be one of: ${allowed.join(', ')}`)
  return value
}

export function timestamp(input: Input, field: string): string | undefined {
  const value = scalar(input, field)
  if (value === undefined) return undefined
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value) || !Number.isFinite(Date.parse(value))) {
    bad(field, 'must be an ISO 8601 timestamp with timezone')
  }
  return value
}

export function range(input: Input): RenderQuery {
  const startTime = timestamp(input, 'startTime')
  const endTime = timestamp(input, 'endTime')
  if (startTime && endTime && Date.parse(startTime) > Date.parse(endTime)) bad('startTime', 'must not be after endTime')
  return { startTime, endTime }
}

export function pagination(input: Input, fallback = 20): RenderQuery {
  return { limit: numberValue(input, 'limit', 1, 100, fallback, true), cursor: scalar(input, 'cursor') }
}

export function logFilters(input: Input): RenderQuery {
  const resource = ids(input, 'resource', true)!
  const owner = scalar(input, 'ownerId')
  const query: RenderQuery = {
    resource, ownerId: owner ? id(owner, 'ownerId') : undefined,
    ...range(input),
    direction: oneOf(input, 'direction', ['forward', 'backward']),
    limit: numberValue(input, 'limit', 1, 100, 100, true),
  }
  for (const key of ['instance', 'host', 'statusCode', 'method', 'task', 'taskRun', 'sandbox', 'level', 'type', 'text', 'path']) {
    // Repeated query keys preserve regex/text containing commas.
    query[key] = list(input, key, key === 'type' || key === 'level')
  }
  return query
}
