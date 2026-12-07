// Error handler tests: one response shape, and nothing internal leaks to the client.
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { AppError, errorHandler, notFoundHandler } from '../errors';
import { validate } from '../validate';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.get('/boom', () => {
    throw new Error('SELECT * FROM "User" WHERE secret = 1');
  });
  app.get('/async-boom', async () => {
    throw new Error('connection refused at db:5432');
  });
  app.get('/conflict', () => {
    throw new AppError(409, 'CONFLICT', 'Already exists', { field: 'code' });
  });
  app.get(
    '/items/:id',
    validate({ params: z.object({ id: z.coerce.number().int().positive() }) }),
    (req, res) => {
      res.json({ id: req.params.id, type: typeof req.params.id });
    },
  );
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

const app = buildApp();

// The handler logs unknown errors on purpose; silence it so test output stays readable.
beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('errorHandler', () => {
  it('hides unexpected errors behind a generic 500', async () => {
    const res = await request(app).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
    });
    expect(res.text).not.toContain('SELECT');
    expect(res.text).not.toContain('at ');
  });

  it('also catches errors thrown in async handlers', async () => {
    const res = await request(app).get('/async-boom');

    expect(res.status).toBe(500);
    expect(res.text).not.toContain('5432');
  });

  it('sends AppError status, code, message and details', async () => {
    const res = await request(app).get('/conflict');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: 'CONFLICT', message: 'Already exists', details: { field: 'code' } },
    });
  });

  it('answers unknown routes with 404 NOT_FOUND', async () => {
    const res = await request(app).get('/nope');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('validate', () => {
  it('replaces params with parsed values', async () => {
    const res = await request(app).get('/items/42');

    expect(res.body).toEqual({ id: 42, type: 'number' });
  });

  it('rejects invalid params with VALIDATION_ERROR details', async () => {
    const res = await request(app).get('/items/abc');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('id');
  });
});
