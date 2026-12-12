// Socket.IO server: checks the login token on connect, puts each staff socket in its own room,
// and sends "your duties changed" events to the staff a publish affected.
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { verifyToken, type AuthUser } from './auth';
import { config } from './config';
import { AppError } from './errors';

/** Event sent to a staff member when a newly published version changed their duties. */
export const DUTIES_REVISED = 'duties:revised';

/** What the duties:revised event carries. */
export type DutiesRevisedPayload = { versionNo: number; message: string };

let io: Server | null = null;

/** The room holding every open connection of one staff member (several tabs share it). */
export function staffRoom(staffId: number): string {
  return `staff:${staffId}`;
}

/**
 * Socket.IO middleware: accepts the connection only with a valid token in `auth.token`, using the
 * same verifyToken as HTTP routes. A refusal reaches the client as connect_error with the error code.
 */
export function authenticateSocket(socket: Socket, next: (err?: Error) => void): void {
  const token: unknown = socket.handshake.auth?.token;
  if (typeof token !== 'string' || token === '') {
    next(new Error('UNAUTHENTICATED'));
    return;
  }
  try {
    socket.data.user = verifyToken(token);
    next();
  } catch (err) {
    next(new Error(err instanceof AppError ? err.code : 'INVALID_TOKEN'));
  }
}

/** Creates the Socket.IO server on the API's HTTP server. Called once at startup. */
export function attachSocket(httpServer: HttpServer): Server {
  io = new Server(httpServer, { cors: { origin: config.CORS_ORIGIN } });
  io.use(authenticateSocket);
  io.on('connection', (socket) => {
    const user = socket.data.user as AuthUser;
    // The room comes from the verified token, so a client can never join someone else's room.
    if (user.staffId !== null) void socket.join(staffRoom(user.staffId));
  });
  return io;
}

/** Tells the given staff members, on every tab they have open, that their duties changed. */
export function notifyStaff(staffIds: number[], payload: DutiesRevisedPayload): void {
  // No server in Supertest tests and scripts, and nobody to tell for an unchanged publish.
  if (!io || staffIds.length === 0) return;
  io.to(staffIds.map(staffRoom)).emit(DUTIES_REVISED, payload);
}

/** Closes the server and all connections. Used by tests. */
export async function closeSocket(): Promise<void> {
  if (!io) return;
  await io.close();
  io = null;
}
