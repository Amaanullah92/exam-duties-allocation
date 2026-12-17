// Staff logic: list, read, create with a login account, update, deactivate and reactivate.
import bcrypt from 'bcrypt';
import type { Prisma } from '../../generated/prisma/client';
import { conflict, notFound } from '../../core/errors';
import { prisma } from '../../core/prisma';
import { fieldError } from '../../core/common.schemas';
import { conflictIfDuplicate } from '../../core/db-errors';
import {
  PER_DAY_ABOVE_TOTAL,
  type CreateStaffInput,
  type ListStaffQuery,
  type UpdateStaffInput,
} from './staff.schemas';

/** A staff member as the API returns them: their login email, never the password hash. */
export type StaffResponse = {
  id: number;
  code: string;
  name: string;
  designation: string;
  department: string;
  maxDuties: number;
  maxPerDay: number;
  active: boolean;
  email: string;
};

const BCRYPT_COST = 10;

// Loads only the email from the linked user, so the password hash is never read.
const withEmail = { user: { select: { email: true } } } satisfies Prisma.StaffInclude;

type StaffWithEmail = Prisma.StaffGetPayload<{ include: typeof withEmail }>;

/** Lists staff ordered by code. search matches name, code or email; active filters when given. */
export async function listStaff(query: ListStaffQuery): Promise<StaffResponse[]> {
  const where: Prisma.StaffWhereInput = {};
  if (query.active !== undefined) {
    where.active = query.active;
  }
  if (query.search) {
    const contains = { contains: query.search, mode: 'insensitive' } as const;
    where.OR = [{ name: contains }, { code: contains }, { user: { email: contains } }];
  }
  const rows = await prisma.staff.findMany({ where, include: withEmail, orderBy: { code: 'asc' } });
  return rows.map(toStaffResponse);
}

/** Returns one staff member, or 404. */
export async function getStaff(id: number): Promise<StaffResponse> {
  return toStaffResponse(await findStaffOrThrow(id));
}

/** Creates the staff member and their STAFF login together, so neither can exist without the other. */
export async function createStaff(input: CreateStaffInput): Promise<StaffResponse> {
  const { email, password, ...staffData } = input;
  await assertCodeFree(staffData.code);
  await assertEmailFree(email);
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  try {
    // A nested create runs as one transaction: if the staff row fails, the user is not kept either.
    const row = await prisma.staff.create({
      data: { ...staffData, user: { create: { email, passwordHash, role: 'STAFF' } } },
      include: withEmail,
    });
    return toStaffResponse(row);
  } catch (err) {
    throw conflictIfDuplicate(err, 'A staff member with this code or email already exists');
  }
}

/** Updates any staff fields. An email change updates the login account in the same transaction. */
export async function updateStaff(id: number, changes: UpdateStaffInput): Promise<StaffResponse> {
  const current = await findStaffOrThrow(id);
  assertLimitsValid(changes.maxDuties ?? current.maxDuties, changes.maxPerDay ?? current.maxPerDay);
  const { email, ...staffChanges } = changes;
  if (staffChanges.code !== undefined) {
    await assertCodeFree(staffChanges.code, id);
  }
  if (email !== undefined) {
    await assertEmailFree(email, current.userId);
  }

  try {
    const row = await prisma.staff.update({
      where: { id },
      data: { ...staffChanges, ...(email !== undefined && { user: { update: { email } } }) },
      include: withEmail,
    });
    return toStaffResponse(row);
  } catch (err) {
    throw conflictIfDuplicate(err, 'A staff member with this code or email already exists');
  }
}

/**
 * Turns a staff member on or off. Staff are never deleted, because published rosters refer
 * to them. Inactive staff cannot log in and are never assigned (BR-13).
 */
export async function setStaffActive(id: number, active: boolean): Promise<StaffResponse> {
  await findStaffOrThrow(id);
  const row = await prisma.staff.update({ where: { id }, data: { active }, include: withEmail });
  return toStaffResponse(row);
}

/** Loads a staff member with their email, or throws 404. Also used by the unavailability service. */
export async function findStaffOrThrow(id: number): Promise<StaffWithEmail> {
  const row = await prisma.staff.findUnique({ where: { id }, include: withEmail });
  if (!row) {
    throw notFound(`Staff member ${id} not found`);
  }
  return row;
}

function assertLimitsValid(maxDuties: number, maxPerDay: number) {
  if (maxPerDay > maxDuties) {
    throw fieldError('maxPerDay', PER_DAY_ABOVE_TOTAL);
  }
}

// exceptStaffId lets an update keep its own code.
async function assertCodeFree(code: string, exceptStaffId?: number) {
  const existing = await prisma.staff.findUnique({ where: { code } });
  if (existing && existing.id !== exceptStaffId) {
    throw conflict(`Staff code ${code} is already used by ${existing.name}`);
  }
}

// Checks every user, coordinator included, because login emails must be unique across all accounts.
async function assertEmailFree(email: string, exceptUserId?: number) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.id !== exceptUserId) {
    throw conflict(`Email ${email} is already used by another account`);
  }
}

function toStaffResponse(row: StaffWithEmail): StaffResponse {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    designation: row.designation,
    department: row.department,
    maxDuties: row.maxDuties,
    maxPerDay: row.maxPerDay,
    active: row.active,
    email: row.user.email,
  };
}
