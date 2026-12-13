// Demo seed: loads the dataset in demo-data.ts (30 staff, 10 rooms, 8 sessions over 4 days)
// into an EMPTY database. Run `npx -w apps/api prisma migrate reset` first, then
// `npm run db:seed:demo -w apps/api`. It creates no roster: the coordinator clicks Generate.
import { requiredFor } from '@exam-duties/engine';
import type { Prisma } from '../src/generated/prisma/client';
import {
  demoRooms,
  demoSessions,
  demoStaff,
  demoUnavailability,
  type DemoUnavailability,
} from './demo-data';
import {
  coordinatorEmail,
  createCoordinator,
  createPrisma,
  databaseName,
  hashPassword,
  refuseUnlessEmpty,
  runSeed,
  staffEmail,
  staffPassword,
  toMinutes,
} from './seed-support';

const prisma = createPrisma();

/** All inserts in one transaction, so a failure leaves the database empty instead of half seeded. */
const TRANSACTION_TIMEOUT_MS = 60_000;

type Tx = Prisma.TransactionClient;

/** Creates every staff member with a STAFF login; returns staff ids by code. */
async function createStaff(tx: Tx, passwordHash: string): Promise<Map<string, number>> {
  const idByCode = new Map<string, number>();
  for (const member of demoStaff) {
    const staff = await tx.staff.create({
      data: {
        ...member,
        user: { create: { email: staffEmail(member.code), passwordHash, role: 'STAFF' } },
      },
    });
    idByCode.set(member.code, staff.id);
  }
  return idByCode;
}

/** Creates the rooms; returns room ids by name. */
async function createRooms(tx: Tx): Promise<Map<string, number>> {
  await tx.room.createMany({ data: demoRooms });
  const rooms = await tx.room.findMany();
  return new Map(rooms.map((room) => [room.name, room.id]));
}

/** Creates each exam session with its session rooms, in the order listed in demo-data. */
async function createSessions(tx: Tx, roomIdByName: Map<string, number>): Promise<void> {
  for (const { papers, start, end, ...session } of demoSessions) {
    await tx.examSession.create({
      data: {
        ...session,
        startMin: toMinutes(start),
        endMin: toMinutes(end),
        sessionRooms: {
          create: papers.map(({ room, ...paper }) => ({
            ...paper,
            roomId: roomIdByName.get(room)!,
          })),
        },
      },
    });
  }
}

/**
 * Turns each unavailability entry into a stored date + minute range, the same way the
 * unavailability API does: whole day is 00:00-24:00, a session copies that session's times.
 */
function toRange(entry: DemoUnavailability): { date: string; startMin: number; endMin: number } {
  switch (entry.shape) {
    case 'wholeDay':
      return { date: entry.date, startMin: 0, endMin: 24 * 60 };
    case 'range':
      return { date: entry.date, startMin: toMinutes(entry.start), endMin: toMinutes(entry.end) };
    case 'session': {
      const session = demoSessions.find((s) => s.label === entry.session);
      if (!session) throw new Error(`Unknown session "${entry.session}" in demo-data`);
      return {
        date: session.date,
        startMin: toMinutes(session.start),
        endMin: toMinutes(session.end),
      };
    }
  }
}

/** Stores the unavailability rows for the staff codes listed in demo-data. */
async function createUnavailability(tx: Tx, staffIdByCode: Map<string, number>): Promise<void> {
  await tx.unavailability.createMany({
    data: demoUnavailability.map((entry) => ({
      ...toRange(entry),
      staffId: staffIdByCode.get(entry.code)!,
      note: entry.shape === 'session' ? `Session: ${entry.session}. ${entry.note}` : entry.note,
    })),
  });
}

/** Total invigilator seats and standby positions, printed so the presenter knows what to expect. */
function countPositions(): { seats: number; standby: number } {
  const roomType = new Map(demoRooms.map((room) => [room.name, room.type]));
  let seats = 0;
  for (const session of demoSessions) {
    for (const paper of session.papers) {
      seats += requiredFor(paper.requiredOverride ?? null, roomType.get(paper.room)!);
    }
  }
  const standby = demoSessions.reduce((sum, session) => sum + session.standbyCount, 0);
  return { seats, standby };
}

/** Seeds the demo dataset after checking the database is empty. */
async function main(): Promise<void> {
  console.log(`Seeding demo data into "${databaseName()}"...`);
  await refuseUnlessEmpty(prisma);
  const passwordHash = await hashPassword(staffPassword);

  await prisma.$transaction(
    async (tx) => {
      await createCoordinator(tx);
      const staffIdByCode = await createStaff(tx, passwordHash);
      const roomIdByName = await createRooms(tx);
      await createSessions(tx, roomIdByName);
      await createUnavailability(tx, staffIdByCode);
    },
    { timeout: TRANSACTION_TIMEOUT_MS },
  );

  console.log('Demo seed complete:', {
    staff: await prisma.staff.count(),
    activeStaff: await prisma.staff.count({ where: { active: true } }),
    rooms: await prisma.room.count(),
    sessions: await prisma.examSession.count(),
    sessionRooms: await prisma.sessionRoom.count(),
    unavailability: await prisma.unavailability.count(),
    ...countPositions(),
  });
  console.log(`Logins: ${coordinatorEmail}, t001..t030@examduties.local (see README).`);
}

runSeed(prisma, main);
