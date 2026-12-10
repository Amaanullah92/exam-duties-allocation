// Routes under /api/rosters/draft: read, generate and edit the draft roster. Coordinator only.
import { Router } from 'express';
import { requireAuth, requireRole } from '../../core/auth';
import { validate } from '../../core/validate';
import { idParams, type IdParams } from '../masterdata/common.schemas';
import {
  addAssignmentSchema,
  candidatesQuerySchema,
  generateSchema,
  replaceAssignmentSchema,
  type AddAssignmentInput,
  type CandidatesQuery,
  type GenerateInput,
  type ReplaceAssignmentInput,
} from './allocation.schemas';
import { addAssignment, removeAssignment, replaceAssignment } from './assignments.service';
import { generate, getDraft } from './draft.service';
import { listCandidates, listDraftVacancies } from './vacancies.service';

/** Router mounted at /api/rosters/draft in core/app.ts. */
export const draftRouter = Router();

// Runs before validation and the database, so other roles learn nothing about the roster (V9).
draftRouter.use(requireAuth, requireRole('COORDINATOR'));

/** GET /: the draft with assignments, workload and conflicts, or null. */
draftRouter.get('/', async (_req, res) => {
  res.json(await getDraft());
});

/** POST /generate: run the greedy allocation in "fill" or "reset" mode. */
draftRouter.post('/generate', validate({ body: generateSchema }), async (req, res) => {
  const { mode } = req.body as GenerateInput;
  res.json(await generate(mode, req.user!.userId));
});

/** GET /vacancies: open seats and standby positions with candidates or reasons. */
draftRouter.get('/vacancies', async (_req, res) => {
  res.json(await listDraftVacancies());
});

/** GET /candidates: eligible and ineligible staff for one slot. */
draftRouter.get('/candidates', validate({ query: candidatesQuerySchema }), async (req, res) => {
  res.json(await listCandidates(req.query as unknown as CandidatesQuery));
});

/** POST /assignments: add one assignment after the engine check. */
draftRouter.post('/assignments', validate({ body: addAssignmentSchema }), async (req, res) => {
  res.status(201).json(await addAssignment(req.body as AddAssignmentInput, req.user!.userId));
});

/** PATCH /assignments/:id: give the assignment to another staff member. */
draftRouter.patch(
  '/assignments/:id',
  validate({ params: idParams, body: replaceAssignmentSchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    const { staffId } = req.body as ReplaceAssignmentInput;
    res.json(await replaceAssignment(id, staffId, req.user!.userId));
  },
);

/** DELETE /assignments/:id: remove one draft assignment. */
draftRouter.delete('/assignments/:id', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  await removeAssignment(id, req.user!.userId);
  res.status(204).end();
});
