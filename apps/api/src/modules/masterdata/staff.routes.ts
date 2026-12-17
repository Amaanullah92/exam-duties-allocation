// Routes under /api/staff: staff members and their unavailability. Coordinator only.
import { Router } from 'express';
import { requireAuth, requireRole } from '../../core/auth';
import { validate } from '../../core/validate';
import { idParams, type IdParams } from '../../core/common.schemas';
import {
  createStaffSchema,
  listStaffQuerySchema,
  updateStaffSchema,
  type CreateStaffInput,
  type ListStaffQuery,
  type UpdateStaffInput,
} from './staff.schemas';
import { createStaff, getStaff, listStaff, setStaffActive, updateStaff } from './staff.service';
import {
  addUnavailabilitySchema,
  unavailabilityParams,
  type AddUnavailabilityInput,
  type UnavailabilityParams,
} from './unavailability.schemas';
import {
  addUnavailability,
  deleteUnavailability,
  listUnavailability,
} from './unavailability.service';

/** Router mounted at /api/staff in core/app.ts. */
export const staffRouter = Router();

// Runs before validation and the database, so other roles learn nothing about the data.
staffRouter.use(requireAuth, requireRole('COORDINATOR'));

/** GET /: list staff, optional ?search= and ?active=true|false. */
staffRouter.get('/', validate({ query: listStaffQuerySchema }), async (req, res) => {
  res.json(await listStaff(req.query as unknown as ListStaffQuery));
});

/** GET /:id: one staff member. */
staffRouter.get('/:id', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await getStaff(id));
});

/** POST /: create a staff member with their login account. */
staffRouter.post('/', validate({ body: createStaffSchema }), async (req, res) => {
  res.status(201).json(await createStaff(req.body as CreateStaffInput));
});

/** PATCH /:id: update details or duty limits. */
staffRouter.patch(
  '/:id',
  validate({ params: idParams, body: updateStaffSchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    res.json(await updateStaff(id, req.body as UpdateStaffInput));
  },
);

/** POST /:id/deactivate: stop assigning this person and block their login. */
staffRouter.post('/:id/deactivate', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await setStaffActive(id, false));
});

/** POST /:id/reactivate: make a deactivated person available again. */
staffRouter.post('/:id/reactivate', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await setStaffActive(id, true));
});

/** GET /:id/unavailability: the staff member's blocked time ranges. */
staffRouter.get('/:id/unavailability', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await listUnavailability(id));
});

/** POST /:id/unavailability: add ranges by whole day, picked sessions or a custom range. */
staffRouter.post(
  '/:id/unavailability',
  validate({ params: idParams, body: addUnavailabilitySchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    res.status(201).json(await addUnavailability(id, req.body as AddUnavailabilityInput));
  },
);

/** DELETE /:id/unavailability/:unavailabilityId: remove one range. */
staffRouter.delete(
  '/:id/unavailability/:unavailabilityId',
  validate({ params: unavailabilityParams }),
  async (req, res) => {
    const { id, unavailabilityId } = req.params as unknown as UnavailabilityParams;
    await deleteUnavailability(id, unavailabilityId);
    res.status(204).end();
  },
);
