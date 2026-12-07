// Routes under /api/auth: login, current user, and one demo route per role for the role middleware.
import { Router } from 'express';
import { requireAuth, requireRole } from '../../core/auth';
import { validate } from '../../core/validate';
import { loginSchema, type LoginInput } from './auth.schemas';
import { getCurrentUser, login } from './auth.service';

/** Router mounted at /api/auth in core/app.ts. */
export const authRouter = Router();

/** POST /login: public. Returns { token, user } or 401 INVALID_CREDENTIALS. */
authRouter.post('/login', validate({ body: loginSchema }), async (req, res) => {
  const { email, password } = req.body as LoginInput;
  res.json(await login(email, password));
});

/** GET /me: any logged-in user. Returns the current user for the web app on start. */
authRouter.get('/me', requireAuth, async (req, res) => {
  res.json({ user: await getCurrentUser(req.user!.userId) });
});

// Demo routes: show that requireRole answers 403 to the wrong role (scenario V9).
/** GET /check/coordinator: coordinator only. */
authRouter.get('/check/coordinator', requireAuth, requireRole('COORDINATOR'), (req, res) => {
  res.json({ ok: true, role: req.user!.role });
});

/** GET /check/staff: staff only. */
authRouter.get('/check/staff', requireAuth, requireRole('STAFF'), (req, res) => {
  res.json({ ok: true, role: req.user!.role });
});
