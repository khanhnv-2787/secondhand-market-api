import type { Request } from 'express';

export function buildErrorResponseBody(
  req: Request,
  code: string,
  message: string,
  details?: unknown,
) {
  return {
    code,
    message,
    ...(details !== undefined && { details }),
    path: req.url,
    timestamp: new Date().toISOString(),
  };
}
