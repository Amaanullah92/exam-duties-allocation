// Base seed: one coordinator, five staff, four rooms, three sessions over two days.
// Safe to run more than once: every row is matched on a unique key and existing rows are left as they are.
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, RoomType } from '../src/generated/prisma/client';

const BCRYPT_COST = 10;

const coordinatorEmail = process.env.SEED_COORDINATOR_EMAIL ?? 'coordinator@examduties.local';
const coordinatorPassword = process.env.SEED_COORDINATOR_PASSWORD ?? 'Coordinator@123';
const staffPassword = process.env.SEED_STAFF_PASSWORD ?? 'Staff@123';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const staffMembers = [
  { code: 'T-001', name: 'Dr. Ayesha Siddiqui', designation: 'Associate Professor', maxPerDay: 2 },
  { code: 'T-002', name: 'Mr. Bilal Ahmed', designation: 'Assistant Professor', maxPerDay: 2 },
  { code: 'T-003', name: 'Ms. Sana Tariq', designation: 'Lecturer', maxPerDay: 2 },
  { code: 'T-004', name: 'Mr. Usman Raza', designation: 'Lecturer', maxPerDay: 1 },
  { code: 'T-005', name: 'Ms. Hira Khan', designation: 'Junior Lecturer', maxPerDay: 2 },
];

const rooms = [
  { name: 'Room 101', type: RoomType.CLASSROOM, capacity: 40 },
  { name: 'Room 102', type: RoomType.CLASSROOM, capacity: 40 },
  { name: 'Computer Lab 1', type: RoomType.LAB, capacity: 30 },
  { name: 'Syndicate Room A', type: RoomType.SYNDICATE, capacity: 20 },
];

const sessions = [
  {
    date: '2027-01-11',
    startMin: 9 * 60,
    endMin: 11 * 60,
    label: 'Day 1 Morning',
    rooms: [
      { room: 'Room 101', courseCode: 'SEN-311', courseTitle: 'Software Construction' },
      { room: 'Computer Lab 1', courseCode: 'CSL-220', courseTitle: 'Database Systems Lab' },
      {
        room: 'Syndicate Room A',
        courseCode: 'SEN-320',
        courseTitle: 'Software Quality Engineering',
        requiredOverride: 1,
      },
    ],
  },
  {
    date: '2027-01-11',
    startMin: 12 * 60,
    endMin: 14 * 60,
    label: 'Day 1 Afternoon',
    rooms: [
      { room: 'Room 101', courseCode: 'CSC-221', courseTitle: 'Design and Analysis of Algorithms' },
      { room: 'Room 102', courseCode: 'SEN-310', courseTitle: 'Software Requirements Engineering' },
    ],
  },
  {
    date: '2027-01-12',
    startMin: 9 * 60,
    endMin: 11 * 60,
    label: 'Day 2 Morning',
    rooms: [
      { room: 'Room 102', courseCode: 'CSC-301', courseTitle: 'Operating Systems' },
      { room: 'Computer Lab 1', courseCode: 'CSL-301', courseTitle: 'Operating Systems Lab' },
    ],
  },
];

const unavailability = [
  { code: 'T-003', date: '2027-01-11', startMin: 0, endMin: 1440, note: 'On leave (whole day)' },
  {
    code: 'T-005',
    date: '2027-01-12',
    startMin: 9 * 60 + 30,
    endMin: 10 * 60 + 30,
    note: 'Department meeting',
  },
];

async function seedCoordinator() {
  await prisma.user.upsert({
    where: { email: coordinatorEmail },
    update: {},
    create: {
      email: coordinatorEmail,
      passwordHash: await bcrypt.hash(coordinatorPassword, BCRYPT_COST),
      role: 'COORDINATOR',
    },
  });
}

async function seedStaff() {
  const passwordHash = await bcrypt.hash(staffPassword, BCRYPT_COST);
  const staffIdByCode = new Map<string, number>();

  for (const member of staffMembers) {
    const email = `${member.code.replace('-', '').toLowerCase()}@examduties.local`;
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, passwordHash, role: 'STAFF' },
    });
    const staff = await prisma.staff.upsert({
      where: { code: member.code },
      update: {},
      create: { ...member, department: 'Software Engineering', userId: user.id },
    });
    staffIdByCode.set(member.code, staff.id);
  }
  return staffIdByCode;
}

async function seedRooms() {
  const roomIdByName = new Map<string, number>();
  for (const room of rooms) {
    const saved = await prisma.room.upsert({
      where: { name: room.name },
      update: {},
      create: room,
    });
    roomIdByName.set(room.name, saved.id);
  }
  return roomIdByName;
}

async function seedSessions(roomIdByName: Map<string, number>) {
  for (const { rooms: sessionRooms, ...slot } of sessions) {
    const session = await prisma.examSession.upsert({
      where: {
        date_startMin_endMin: { date: slot.date, startMin: slot.startMin, endMin: slot.endMin },
      },
      update: {},
      create: slot,
    });
    for (const { room, ...paper } of sessionRooms) {
      const roomId = roomIdByName.get(room)!;
      await prisma.sessionRoom.upsert({
        where: { sessionId_roomId: { sessionId: session.id, roomId } },
        update: {},
        create: { ...paper, sessionId: session.id, roomId },
      });
    }
  }
}

async function seedUnavailability(staffIdByCode: Map<string, number>) {
  for (const { code, ...range } of unavailability) {
    const staffId = staffIdByCode.get(code)!;
    const existing = await prisma.unavailability.findFirst({
      where: { staffId, date: range.date, startMin: range.startMin, endMin: range.endMin },
    });
    if (!existing) {
      await prisma.unavailability.create({ data: { ...range, staffId } });
    }
  }
}

async function main() {
  await seedCoordinator();
  const staffIdByCode = await seedStaff();
  const roomIdByName = await seedRooms();
  await seedSessions(roomIdByName);
  await seedUnavailability(staffIdByCode);

  const counts = {
    users: await prisma.user.count(),
    staff: await prisma.staff.count(),
    rooms: await prisma.room.count(),
    sessions: await prisma.examSession.count(),
    sessionRooms: await prisma.sessionRoom.count(),
    unavailability: await prisma.unavailability.count(),
  };
  console.log('Seed complete:', counts);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
