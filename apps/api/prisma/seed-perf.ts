// Performance dataset (PRD 12): 100 staff, 15 rooms, 40 exam sessions with all 15 rooms each
// (600 session rooms, 760 seats, 40 standby positions). Meant for a separate database such as
// exam_duties_perf; see "Demo and performance data" in the README. Needs an empty database.
import type { Prisma } from '../src/generated/prisma/client';
import {
  createCoordinator,
  createPrisma,
  databaseName,
  hashPassword,
  refuseUnlessEmpty,
  runSeed,
  staffEmail,
  staffPassword,
} from './seed-support';

const prisma = createPrisma();

const STAFF_COUNT = 100;
const EXAM_DAYS = 20;
const FIRST_DAY = '2027-02-01';
const SLOTS = [
  { label: 'Morning', startMin: 9 * 60, endMin: 11 * 60 },
  { label: 'Afternoon', startMin: 13 * 60, endMin: 15 * 60 },
];
const SEATS_PER_SESSION = 11 * 1 + 2 * 2 + 2 * 2; // classrooms + labs + syndicate rooms
const TRANSACTION_TIMEOUT_MS = 120_000;

type Tx = Prisma.TransactionClient;

/** "P-007" style code for staff number n. */
function perfCode(n: number): string {
  return `P-${String(n).padStart(3, '0')}`;
}

/** The first `count` weekdays from FIRST_DAY as YYYY-MM-DD. Seed-only date math, never in the engine. */
function examDates(count: number): string[] {
  const dates: string[] = [];
  const day = new Date(`${FIRST_DAY}T00:00:00Z`);
  while (dates.length < count) {
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6) dates.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return dates;
}

/** 11 classrooms, 2 labs and 2 syndicate rooms: 19 invigilators per session. */
function perfRooms() {
  const classrooms = Array.from({ length: 11 }, (_, i) => ({
    name: `Room ${201 + i}`,
    type: 'CLASSROOM' as const,
    capacity: 40,
  }));
  return [
    ...classrooms,
    { name: 'Lab A', type: 'LAB' as const, capacity: 30 },
    { name: 'Lab B', type: 'LAB' as const, capacity: 30 },
    { name: 'Syndicate Hall 1', type: 'SYNDICATE' as const, capacity: 25 },
    { name: 'Syndicate Hall 2', type: 'SYNDICATE' as const, capacity: 25 },
  ];
}

/** Creates P-001..P-100 with STAFF logins and default limits; returns their ids in code order. */
async function createStaff(tx: Tx, passwordHash: string): Promise<number[]> {
  const numbers = Array.from({ length: STAFF_COUNT }, (_, i) => i + 1);
  await tx.user.createMany({
    data: numbers.map((n) => ({
      email: staffEmail(perfCode(n)),
      passwordHash,
      role: 'STAFF' as const,
    })),
  });
  const users = await tx.user.findMany({ where: { role: 'STAFF' }, orderBy: { email: 'asc' } });
  await tx.staff.createMany({
    data: users.map((user, i) => ({
      userId: user.id,
      code: perfCode(i + 1),
      name: `Perf Staff ${i + 1}`,
      designation: 'Lecturer',
      department: i % 2 === 0 ? 'Software Engineering' : 'Computer Science',
    })),
  });
  const staff = await tx.staff.findMany({ orderBy: { code: 'asc' }, select: { id: true } });
  return staff.map((s) => s.id);
}

/** Creates 40 sessions (2 per exam day) and puts every room in every session. */
async function createSessions(tx: Tx, dates: string[]): Promise<void> {
  await tx.examSession.createMany({
    data: dates.flatMap((date, d) =>
      SLOTS.map((slot) => ({
        date,
        startMin: slot.startMin,
        endMin: slot.endMin,
        label: `Day ${d + 1} ${slot.label}`,
      })),
    ),
  });
  const [sessions, rooms] = await Promise.all([
    tx.examSession.findMany({ orderBy: [{ date: 'asc' }, { startMin: 'asc' }] }),
    tx.room.findMany({ orderBy: { id: 'asc' } }),
  ]);
  await tx.sessionRoom.createMany({
    data: sessions.flatMap((session, s) =>
      rooms.map((room, r) => ({
        sessionId: session.id,
        roomId: room.id,
        courseCode: `CRS-${String(s * rooms.length + r + 1).padStart(3, '0')}`,
        courseTitle: `Course ${s * rooms.length + r + 1}`,
      })),
    ),
  });
}

/**
 * A fixed spread of unavailability so the rule checks do real work: every 10th staff member is
 * away one whole day, every 7th is away for one morning hour on another day.
 */
async function createUnavailability(tx: Tx, staffIds: number[], dates: string[]): Promise<void> {
  const rows = staffIds.flatMap((staffId, i) => {
    const n = i + 1;
    const result = [];
    if (n % 10 === 0)
      result.push({
        staffId,
        date: dates[n % dates.length],
        startMin: 0,
        endMin: 1440,
        note: 'Leave',
      });
    if (n % 7 === 0) {
      result.push({
        staffId,
        date: dates[(n * 3) % dates.length],
        startMin: 600,
        endMin: 660,
        note: 'Meeting',
      });
    }
    return result;
  });
  await tx.unavailability.createMany({ data: rows });
}

/** Seeds the performance dataset after checking the database is empty. */
async function main(): Promise<void> {
  console.log(`Seeding performance data into "${databaseName()}"...`);
  await refuseUnlessEmpty(prisma);
  const passwordHash = await hashPassword(staffPassword);
  const dates = examDates(EXAM_DAYS);

  await prisma.$transaction(
    async (tx) => {
      await createCoordinator(tx);
      const staffIds = await createStaff(tx, passwordHash);
      await tx.room.createMany({ data: perfRooms() });
      await createSessions(tx, dates);
      await createUnavailability(tx, staffIds, dates);
    },
    { timeout: TRANSACTION_TIMEOUT_MS },
  );

  console.log('Performance seed complete:', {
    staff: await prisma.staff.count(),
    rooms: await prisma.room.count(),
    sessions: await prisma.examSession.count(),
    sessionRooms: await prisma.sessionRoom.count(),
    unavailability: await prisma.unavailability.count(),
    seats: EXAM_DAYS * SLOTS.length * SEATS_PER_SESSION,
    standby: EXAM_DAYS * SLOTS.length,
  });
  console.log('Start the API with the same DATABASE_URL and run Generate to time it.');
}

runSeed(prisma, main);
