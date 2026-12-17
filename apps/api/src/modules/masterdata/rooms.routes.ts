// Routes under /api/rooms. Coordinator only.
import { Router } from 'express';
import { requireAuth, requireRole } from '../../core/auth';
import { validate } from '../../core/validate';
import { idParams, type IdParams } from '../../core/common.schemas';
import {
  createRoomSchema,
  updateRoomSchema,
  type CreateRoomInput,
  type UpdateRoomInput,
} from './rooms.schemas';
import { createRoom, deleteRoom, listRooms, updateRoom } from './rooms.service';

/** Router mounted at /api/rooms in core/app.ts. */
export const roomsRouter = Router();

// Runs before validation and the database, so other roles learn nothing about the data.
roomsRouter.use(requireAuth, requireRole('COORDINATOR'));

/** GET /: all rooms. */
roomsRouter.get('/', async (_req, res) => {
  res.json(await listRooms());
});

/** POST /: create a room. */
roomsRouter.post('/', validate({ body: createRoomSchema }), async (req, res) => {
  res.status(201).json(await createRoom(req.body as CreateRoomInput));
});

/** PATCH /:id: change name, type or capacity. */
roomsRouter.patch(
  '/:id',
  validate({ params: idParams, body: updateRoomSchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    res.json(await updateRoom(id, req.body as UpdateRoomInput));
  },
);

/** DELETE /:id: remove a room that no session uses. */
roomsRouter.delete('/:id', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  await deleteRoom(id);
  res.status(204).end();
});
