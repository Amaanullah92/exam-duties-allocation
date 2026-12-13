// Demo add-on for V4 (staff shortage): marks the staff in demo-data's shortageCodes unavailable
// for the whole of Day 4, so a fresh generate leaves vacancies. Only adds unavailability rows;
// roster versions are never touched. Run after db:seed:demo. Running it twice adds nothing.
import { shortageCodes, shortageDate, shortageNote } from './demo-data';
import { createPrisma, databaseName, runSeed } from './seed-support';

const prisma = createPrisma();
const WHOLE_DAY = { startMin: 0, endMin: 24 * 60 };

/** Looks up the shortage staff; fails clearly if the demo seed was not loaded. */
async function findShortageStaff(): Promise<{ id: number; code: string }[]> {
  const staff = await prisma.staff.findMany({
    where: { code: { in: shortageCodes } },
    select: { id: true, code: true },
  });
  if (staff.length !== shortageCodes.length) {
    throw new Error(
      `Only ${staff.length} of ${shortageCodes.length} demo staff found in "${databaseName()}". ` +
        'Load the demo data first: npm run db:seed:demo -w apps/api',
    );
  }
  return staff;
}

/** Adds the whole-day row for each staff member who does not have it yet. */
async function main(): Promise<void> {
  const staff = await findShortageStaff();
  const existing = await prisma.unavailability.findMany({
    where: { staffId: { in: staff.map((s) => s.id) }, date: shortageDate, ...WHOLE_DAY },
    select: { staffId: true },
  });
  const alreadyBlocked = new Set(existing.map((row) => row.staffId));
  const toAdd = staff.filter((s) => !alreadyBlocked.has(s.id));

  await prisma.unavailability.createMany({
    data: toAdd.map((s) => ({
      staffId: s.id,
      date: shortageDate,
      ...WHOLE_DAY,
      note: shortageNote,
    })),
  });

  console.log(
    `Shortage applied to "${databaseName()}": ${toAdd.length} staff newly unavailable on ` +
      `${shortageDate} (${alreadyBlocked.size} already were).`,
  );
  console.log(
    'Next, as coordinator: if the roster is published, revise it first (POST /api/rosters/revise).',
  );
  console.log(
    'Then click "Reset and generate" on the Draft roster page and open the vacancies panel.',
  );
}

runSeed(prisma, main);
