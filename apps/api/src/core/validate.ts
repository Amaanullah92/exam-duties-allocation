// zod validation middleware for request body, params and query.
import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

type RequestSchemas = {
  body?: ZodType;
  params?: ZodType;
  query?: ZodType;
};

/**
 * Validates the parts of the request that have a schema and replaces them with the parsed values.
 * A failure throws a ZodError, which the error handler turns into a 400 VALIDATION_ERROR.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    if (schemas.body) {
      // A request without a body leaves req.body undefined; {} gives per-field errors instead.
      req.body = schemas.body.parse(req.body ?? {});
    }
    // In Express 5 params and query are getters, so the parsed value is set with defineProperty.
    if (schemas.params) {
      Object.defineProperty(req, 'params', { value: schemas.params.parse(req.params) });
    }
    if (schemas.query) {
      Object.defineProperty(req, 'query', { value: schemas.query.parse(req.query) });
    }
    next();
  };
}
