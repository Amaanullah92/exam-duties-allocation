// Routes for the staff portal, mounted at /api/me. Staff only, and always about the caller.
import { Router } from 'express';
import { requireAuth, requireRole } from '../../core/auth';
import { validate } from '../../core/validate';
import { idParams, type IdParams } from '../masterdata/common.schemas';
import { currentStaffId } from './current-staff';
import { getMyDuties } from './duties.service';
import { listMyNotifications, markAllRead, markRead } from './notifications.service';

/** Router mounted at /api/me in core/app.ts. */
export const meRouter = Router();

// Runs before validation and the database, so the coordinator gets 403 without any lookup.
meRouter.use(requireAuth, requireRole('STAFF'));

/** GET /duties: the caller's duties in the latest published version, with count and hours. */
meRouter.get('/duties', async (req, res) => {
  res.json(await getMyDuties(currentStaffId(req)));
});

/** GET /notifications: the caller's notifications, unread first, with the unread count. */
meRouter.get('/notifications', async (req, res) => {
  res.json(await listMyNotifications(currentStaffId(req)));
});

/** POST /notifications/read-all: marks every unread notification of the caller as read. */
meRouter.post('/notifications/read-all', async (req, res) => {
  res.json(await markAllRead(currentStaffId(req)));
});

/** POST /notifications/:id/read: marks one of the caller's notifications as read. */
meRouter.post('/notifications/:id/read', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await markRead(currentStaffId(req), id));
});
