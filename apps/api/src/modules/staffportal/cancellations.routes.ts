// Routes for the coordinator's side of cancellation requests, mounted at /api/cancellations.
// Coordinator only; staff make their requests through /api/me/cancellations.
import { Router } from 'express';
import { requireAuth, requireRole } from '../../core/auth';
import { validate } from '../../core/validate';
import { idParams, type IdParams } from '../masterdata/common.schemas';
import { approveCancellation, rejectCancellation } from './cancellation-decisions.service';
import { getCancellation, listCancellations } from './cancellation-requests.service';
import {
  approveCancellationSchema,
  cancellationListQuerySchema,
  rejectCancellationSchema,
  type ApproveCancellationInput,
  type CancellationListQuery,
  type RejectCancellationInput,
} from './cancellations.schemas';

/** Router mounted at /api/cancellations in core/app.ts. */
export const cancellationsRouter = Router();

// Runs before validation and the database, so staff get 403 without any lookup (V9).
cancellationsRouter.use(requireAuth, requireRole('COORDINATOR'));

/** GET /?status=: requests, newest first, optionally only one status. */
cancellationsRouter.get('/', validate({ query: cancellationListQuerySchema }), async (req, res) => {
  res.json(await listCancellations(req.query as unknown as CancellationListQuery));
});

/** GET /:id: one request; a pending one includes replacement suggestions and ineligible staff. */
cancellationsRouter.get('/:id', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await getCancellation(id));
});

/** POST /:id/approve: publish a new version without the duty, with the replacement or vacant. */
cancellationsRouter.post(
  '/:id/approve',
  validate({ params: idParams, body: approveCancellationSchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    const { replacementStaffId } = req.body as ApproveCancellationInput;
    res.json(await approveCancellation(id, replacementStaffId, req.user!.userId));
  },
);

/** POST /:id/reject: keep the duty with the staff member and tell them, with an optional note. */
cancellationsRouter.post(
  '/:id/reject',
  validate({ params: idParams, body: rejectCancellationSchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    const { note } = req.body as RejectCancellationInput;
    res.json(await rejectCancellation(id, note, req.user!.userId));
  },
);
