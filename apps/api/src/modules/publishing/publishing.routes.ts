// Routes for publishing: /api/rosters (publish, revise, versions) and /api/changelog. Coordinator only.
// /api/rosters/draft/* belongs to the allocation module and is mounted before this router.
import { Router } from 'express';
import { requireAuth, requireRole } from '../../core/auth';
import { notifyStaff } from '../../core/socket';
import { validate } from '../../core/validate';
import { idParams, type IdParams } from '../masterdata/common.schemas';
import { listChangeLog } from './changelog.service';
import { exportRoster } from './export.service';
import { publish } from './publish.service';
import {
  changeLogQuerySchema,
  exportQuerySchema,
  rosterViewQuerySchema,
  type ChangeLogQuery,
  type ExportQuery,
  type RosterViewQuery,
} from './publishing.schemas';
import { revise } from './revise.service';
import { getRosterView, getVersion, listVersions, listVersionVacancies } from './versions.service';

/** Router mounted at /api/rosters in core/app.ts, after the draft router. */
export const rostersRouter = Router();

// Runs before validation and the database, so other roles learn nothing (V9).
rostersRouter.use(requireAuth, requireRole('COORDINATOR'));

/** GET /: every version with status, dates, publisher and counts. */
rostersRouter.get('/', async (_req, res) => {
  res.json(await listVersions());
});

/** POST /publish: freeze the draft into a published version and tell the affected staff live. */
rostersRouter.post('/publish', async (req, res) => {
  const result = await publish(req.user!.userId);
  // publish() has committed, so nobody is told about a version that was rolled back.
  notifyStaff(result.changedStaffIds, {
    versionNo: result.version.versionNo,
    message: `Roster version ${result.version.versionNo} is published. Your duties changed.`,
  });
  res.json(result);
});

/** POST /revise: start a new draft from the latest published version. */
rostersRouter.post('/revise', async (req, res) => {
  res.status(201).json(await revise(req.user!.userId));
});

/** GET /:id: one version's assignments (published ones from the snapshot). */
rostersRouter.get('/:id', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await getVersion(id));
});

/** GET /:id/view?by=staff|date|room: one version grouped for the roster views and exports. */
rostersRouter.get(
  '/:id/view',
  validate({ params: idParams, query: rosterViewQuerySchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    const { by } = req.query as unknown as RosterViewQuery;
    res.json(await getRosterView(id, by));
  },
);

/** GET /:id/export?format=csv|xlsx|pdf&by=staff|date|room: the roster view as a file download. */
rostersRouter.get(
  '/:id/export',
  validate({ params: idParams, query: exportQuerySchema }),
  async (req, res) => {
    const { id } = req.params as unknown as IdParams;
    const { by, format } = req.query as unknown as ExportQuery;
    const file = await exportRoster(id, by, format);
    res
      .type(file.contentType)
      .attachment(file.fileName)
      // Exports of a draft change with every edit, so the browser must not reuse an old copy.
      .set('Cache-Control', 'no-store')
      // The web app is on another origin; without this its script cannot read the file name.
      .set('Access-Control-Expose-Headers', 'Content-Disposition')
      .send(file.body);
  },
);

/** GET /:id/vacancies: open seats and standby positions of one version. */
rostersRouter.get('/:id/vacancies', validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as unknown as IdParams;
  res.json(await listVersionVacancies(id));
});

/** Router mounted at /api/changelog in core/app.ts. */
export const changelogRouter = Router();

changelogRouter.use(requireAuth, requireRole('COORDINATOR'));

/** GET /: filtered, paginated change log, newest first. */
changelogRouter.get('/', validate({ query: changeLogQuerySchema }), async (req, res) => {
  res.json(await listChangeLog(req.query as unknown as ChangeLogQuery));
});
