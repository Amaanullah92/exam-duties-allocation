// JWT helpers and the requireAuth / requireRole middleware used by every protected route.
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '../generated/prisma/client';
import { config } from './config';
import { forbidden, unauthorized } from './errors';

/** What the token carries and what routes see as req.user. staffId is null for the coordinator. */
export type AuthUser = {
  userId: number;
  role: Role;
  staffId: number | null;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const TOKEN_LIFETIME = '8h';
const ALGORITHM = 'HS256';

/** Creates a signed token for a logged-in user. */
export function signToken(user: AuthUser): string {
  const payload: AuthUser = { userId: user.userId, role: user.role, staffId: user.staffId };
  return jwt.sign(payload, config.JWT_SECRET, { algorithm: ALGORITHM, expiresIn: TOKEN_LIFETIME });
}

/** Checks the token and returns its user, or throws a 401 explaining why it was refused. */
export function verifyToken(token: string): AuthUser {
  try {
    // Fixing the algorithm stops a token from choosing a weaker one (e.g. "none").
    const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: [ALGORITHM] });
    if (typeof payload === 'string' || typeof payload.userId !== 'number') {
      throw unauthorized('Invalid token', 'INVALID_TOKEN');
    }
    // Only signToken creates tokens, so a valid signature means the payload has this shape.
    return { userId: payload.userId, role: payload.role, staffId: payload.staffId ?? null };
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw unauthorized('Your session has expired. Please log in again.', 'TOKEN_EXPIRED');
    }
    throw unauthorized('Invalid token', 'INVALID_TOKEN');
  }
}

/** Requires an "Authorization: Bearer <token>" header and puts the token's user on req.user. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw unauthorized();
  }
  req.user = verifyToken(header.slice('Bearer '.length).trim());
  next();
};

/** Allows the request only for the given roles: 401 if not logged in, 403 for any other role. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      throw unauthorized();
    }
    if (!roles.includes(req.user.role)) {
      throw forbidden();
    }
    next();
  };
}
