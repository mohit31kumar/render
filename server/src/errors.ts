import type { ErrorRequestHandler, Request, Response, NextFunction, RequestHandler } from 'express'

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string, public readonly retryAfter?: string) {
    super(message)
    this.name = 'ApiError'
  }
}

export function asyncRoute(handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => { Promise.resolve().then(() => handler(req, res, next)).catch(next) }
}

export function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (typeof error === 'object' && error !== null && 'type' in error) {
    if (error.type === 'entity.parse.failed') return new ApiError(400, 'INVALID_JSON', 'Invalid JSON request body')
    if (error.type === 'entity.too.large') return new ApiError(413, 'BODY_TOO_LARGE', 'Request body is too large')
  }
  return new ApiError(500, 'INTERNAL_ERROR', 'Internal server error')
}

export function sendApiError(res: Response, error: unknown, extra: Record<string, unknown> = {}): void {
  const failure = asApiError(error)
  if (failure.status >= 500) console.warn('API failure:', failure.code)
  if (failure.retryAfter) res.setHeader('Retry-After', failure.retryAfter)
  res.status(failure.status).json({ ...extra, code: failure.code, message: failure.message })
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error)
  sendApiError(res, error)
}
