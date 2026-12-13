import type { ErrorRequestHandler, RequestHandler } from 'express'
import { AppError, NotFoundError } from '../errors'

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`No route for ${req.method} ${req.path}.`))
}

/** Errors raised by express.json() while reading the body. */
const BODY_PARSER_ERRORS: Record<string, { status: number; code: string; message: string }> = {
  'entity.parse.failed': { status: 400, code: 'INVALID_JSON', message: 'The request body is not valid JSON.' },
  'entity.too.large': { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' },
}

/** Turns every error into `{ error: { code, message, ...details } }` with the right status. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message, ...error.details } })
    return
  }

  const bodyError = BODY_PARSER_ERRORS[(error as { type?: string })?.type ?? '']
  if (bodyError) {
    res.status(bodyError.status).json({ error: { code: bodyError.code, message: bodyError.message } })
    return
  }

  console.error('Unexpected error', error)
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side. Try again.' } })
}
