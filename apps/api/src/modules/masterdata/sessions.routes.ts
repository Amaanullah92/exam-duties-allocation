// Routes under /api/sessions: exam sessions and their session rooms. Coordinator only.
import { Router } from 'express';
import { requireAuth, requireRole } from '../../core/auth';
import { validate } from '../../core/validate';
import { idParams, type IdParams } from '../../core/common.schemas';
import {
  createSessionRoomSchema,
  createSessionSchema,
  listSessionsQuerySchema,
  sessionRoomParams,
  updateSessionRoomSchema,
  updateSessionSchema,
  type CreateSessionInput,
  type CreateSessionRoomInput,
  type ListSessionsQuery,
  type SessionRoomParams,
  type UpdateSessionInput,
  type UpdateSessionRoomInput,
} from './sessions.schemas';
import {
  addSessionRoom,
  createSession,
  deleteSession,
  deleteSessionRoom,
  getSession,
  listSessionRooms,
  listSessions,
  updateSession,
  updateSessionRoom,
} from './sessions.service';

/** Router mounted at /api/sessions in core/app.ts. */
export const sessionsRouter = Router();

// Runs before validation and the database, so other roles learn nothing about the data.
sessionsRouter.use(requireAuth, requireRole('COORDINATOR'));

/** GET /: sessions in time order with their rooms, optional ?date=YYYY-MM-DD. */
sessionsRouter.get('/', validate({ query: listSessionsQuerySchema }), async (req, res) => {
  res.json(await listSessions(req.query as unknown as ListSessionsQuery));
});

/** GET /:id: one session with its rooms. */
sessionsRouter.get('/:id', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await getSession(id));
});

/** POST /: create a session (time slot). */
sessionsRouter.post('/', validate({ body: createSessionSchema }), async (req, res) => {
  res.status(201).json(await createSession(req.body as CreateSessionInput));
});

/** PATCH /:id: change time, label or standby count. */
sessionsRouter.patch(
  '/:id',
  validate({ params: idParams, body: updateSessionSchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    res.json(await updateSession(id, req.body as UpdateSessionInput));
  },
);

/** DELETE /:id: remove a session that has no duties. */
sessionsRouter.delete('/:id', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  await deleteSession(id);
  res.status(204).end();
});

/** GET /:id/rooms: the rooms of one session. */
sessionsRouter.get('/:id/rooms', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await listSessionRooms(id));
});

/** POST /:id/rooms: add a room with its course to the session. */
sessionsRouter.post(
  '/:id/rooms',
  validate({ params: idParams, body: createSessionRoomSchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    res.status(201).json(await addSessionRoom(id, req.body as CreateSessionRoomInput));
  },
);

/** PATCH /:id/rooms/:sessionRoomId: change room, course or required override. */
sessionsRouter.patch(
  '/:id/rooms/:sessionRoomId',
  validate({ params: sessionRoomParams, body: updateSessionRoomSchema }),
  async (req, res) => {
    const { id, sessionRoomId } = req.params as unknown as SessionRoomParams;
    res.json(await updateSessionRoom(id, sessionRoomId, req.body as UpdateSessionRoomInput));
  },
);

/** DELETE /:id/rooms/:sessionRoomId: remove a room that has no duties from the session. */
sessionsRouter.delete(
  '/:id/rooms/:sessionRoomId',
  validate({ params: sessionRoomParams }),
  async (req, res) => {
    const { id, sessionRoomId } = req.params as unknown as SessionRoomParams;
    await deleteSessionRoom(id, sessionRoomId);
    res.status(204).end();
  },
);
