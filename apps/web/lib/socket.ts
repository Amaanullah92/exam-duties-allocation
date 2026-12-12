// Opens the real-time connection to the API. The server checks the token before accepting it.
import { io, type Socket } from 'socket.io-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/** Connects with the login token in the handshake; the caller disconnects it on logout. */
export function connectSocket(token: string): Socket {
  return io(API_URL, { auth: { token } });
}
