// Application errors and the single error handler that turns every error into
// { error: { code, message, details? } } without stack traces or SQL.
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

/** An expected error with an HTTP status and a stable code the web app can react to. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/** 400: the request is well formed but not acceptable. */
export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'BAD_REQUEST', message, details);

/** 401: the caller is not logged in, or the token is not valid. */
export const unauthorized = (message = 'Please log in', code = 'UNAUTHENTICATED') =>
  new AppError(401, code, message);

/** 403: the caller is logged in but not allowed to do this. */
export const forbidden = (message = 'You do not have permission to do this', code = 'FORBIDDEN') =>
  new AppError(403, code, message);

/** 404: the requested item does not exist. */
export const notFound = (message = 'Not found') => new AppError(404, 'NOT_FOUND', message);

/** 409: the request conflicts with the current state. */
export const conflict = (message: string, details?: unknown) =>
  new AppError(409, 'CONFLICT', message, details);

/** Answers requests to routes that do not exist. Mounted after all routers. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(notFound(`Route ${req.method} ${req.path} not found`));
};

/** Sends every error in the same shape. Unknown errors are logged here and hidden from the client. */
// Express treats a middleware as an error handler only when it declares four parameters.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json(errorBody(err.code, err.message, err.details));
    return;
  }
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: issue.message,
    }));
    res.status(400).json(errorBody('VALIDATION_ERROR', 'Some fields are invalid', details));
    return;
  }
  // express.json() marks a body it cannot parse with this type.
  if (isBodyParseError(err)) {
    res.status(400).json(errorBody('INVALID_JSON', 'Request body is not valid JSON'));
    return;
  }
  console.error(err);
  res.status(500).json(errorBody('INTERNAL_ERROR', 'Something went wrong. Please try again.'));
};

function errorBody(code: string, message: string, details?: unknown) {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

function isBodyParseError(err: unknown): boolean {
  return (
    typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.parse.failed'
  );
}
