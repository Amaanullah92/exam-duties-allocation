// Builds the Express app. Kept separate from listen() so tests can use it with Supertest.
import cors from 'cors';
import express from 'express';
import { draftRouter } from '../modules/allocation/allocation.routes';
import { authRouter } from '../modules/auth/auth.routes';
import { roomsRouter, sessionsRouter, staffRouter } from '../modules/masterdata/masterdata.routes';
import { changelogRouter, rostersRouter } from '../modules/publishing/publishing.routes';
import { cancellationsRouter } from '../modules/staffportal/cancellations.routes';
import { meRouter } from '../modules/staffportal/me.routes';
import { config } from './config';
import { errorHandler, notFoundHandler } from './errors';

/** Creates the app with middleware, all module routers, and the error handlers last. */
export function createApp() {
  const app = express();
  app.use(cors({ origin: config.CORS_ORIGIN }));
  app.use(express.json());

  // Health check: lets Docker and developers confirm the API is up.
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Each module mounts its router here.
  app.use('/api/auth', authRouter);
  app.use('/api/staff', staffRouter);
  app.use('/api/rooms', roomsRouter);
  app.use('/api/sessions', sessionsRouter);
  app.use('/api/rosters/draft', draftRouter);
  // After the draft router: /rosters/draft/* is allocation, the rest of /rosters/* is publishing.
  app.use('/api/rosters', rostersRouter);
  app.use('/api/changelog', changelogRouter);
  app.use('/api/me', meRouter);
  app.use('/api/cancellations', cancellationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
