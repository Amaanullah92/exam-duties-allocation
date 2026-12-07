// Login and current-user logic.
import bcrypt from 'bcrypt';
import type { Role } from '../../generated/prisma/client';
import { signToken } from '../../core/auth';
import { AppError, forbidden, unauthorized } from '../../core/errors';
import { prisma } from '../../core/prisma';

/** The user as the web app sees it. Never includes the password hash. */
export type PublicUser = {
  id: number;
  email: string;
  role: Role;
  staffId: number | null;
  name: string;
};

type UserWithStaff = {
  id: number;
  email: string;
  role: Role;
  passwordHash: string;
  staff: { id: number; name: string; active: boolean } | null;
};

const COORDINATOR_NAME = 'Exam Coordinator';

const BCRYPT_COST = 10;

// Comparing against this hash when the email is unknown makes both failure paths take
// about the same time, so response timing does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST);

/** Checks the credentials and returns a token with the public user. */
export async function login(email: string, password: string) {
  const user = await findUserByEmail(email);
  const passwordMatches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  // Same error for unknown email and wrong password, so the API never says which emails exist.
  if (!user || !passwordMatches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
  if (user.staff && !user.staff.active) {
    throw forbidden(
      'This account has been deactivated. Contact the exam coordinator.',
      'ACCOUNT_INACTIVE',
    );
  }

  const publicUser = toPublicUser(user);
  const token = signToken({ userId: user.id, role: user.role, staffId: publicUser.staffId });
  return { token, user: publicUser };
}

/** Loads the logged-in user for GET /auth/me. */
export async function getCurrentUser(userId: number): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { staff: true } });
  if (!user) {
    throw unauthorized('Your account no longer exists. Please log in again.');
  }
  return toPublicUser(user);
}

/** Strips private fields and adds a display name. */
export function toPublicUser(user: UserWithStaff): PublicUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    staffId: user.staff?.id ?? null,
    name: user.staff?.name ?? COORDINATOR_NAME,
  };
}

function findUserByEmail(email: string) {
  return prisma.user.findUnique({ where: { email }, include: { staff: true } });
}
