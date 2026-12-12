// The Socket.IO server on a real port: bad tokens are refused, a staff socket joins only its own
// room, and notifyStaff reaches only the staff it names.
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { io as connect, type Socket as ClientSocket } from 'socket.io-client';
import type { Server } from 'socket.io';
import { signToken } from '../../../core/auth';
import { attachSocket, closeSocket, notifyStaff, staffRoom } from '../../../core/socket';

let httpServer: HttpServer;
let io: Server;
let url: string;
const clients: ClientSocket[] = [];

const staffToken = (staffId: number) =>
  signToken({ userId: 100 + staffId, role: 'STAFF', staffId });
const coordinatorToken = signToken({ userId: 1, role: 'COORDINATOR', staffId: null });

beforeEach(async () => {
  httpServer = createServer();
  io = attachSocket(httpServer);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
  clients.splice(0).forEach((c) => c.disconnect());
  await closeSocket();
});

/** Opens a client with the given auth and waits until it connects. */
async function connected(auth: Record<string, unknown>): Promise<ClientSocket> {
  const client = connect(url, { auth, transports: ['websocket'], reconnection: false });
  clients.push(client);
  await new Promise<void>((resolve, reject) => {
    client.once('connect', resolve);
    client.once('connect_error', reject);
  });
  return client;
}

/** Opens a client and returns the message of the connect_error it gets. */
async function refusal(auth: Record<string, unknown>): Promise<string> {
  const client = connect(url, { auth, transports: ['websocket'], reconnection: false });
  clients.push(client);
  return new Promise<string>((resolve, reject) => {
    client.once('connect', () => reject(new Error('connected, but should have been refused')));
    client.once('connect_error', (err) => resolve(err.message));
  });
}

/** The rooms the server put this client's socket in. */
function serverRooms(client: ClientSocket): string[] {
  const socket = io.sockets.sockets.get(client.id!);
  return [...(socket?.rooms ?? [])];
}

/** Collects the duties:revised events a client receives. */
function received(client: ClientSocket): unknown[] {
  const events: unknown[] = [];
  client.on('duties:revised', (payload) => events.push(payload));
  return events;
}

/** Gives in-flight events time to arrive before checking that some did not. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

describe('socket authentication', () => {
  it('refuses a connection without a token', async () => {
    expect(await refusal({})).toBe('UNAUTHENTICATED');
  });

  it('refuses a garbage token', async () => {
    expect(await refusal({ token: 'not-a-jwt' })).toBe('INVALID_TOKEN');
  });

  it('refuses a token signed with another secret', async () => {
    const forged = jwt.sign({ userId: 9, role: 'STAFF', staffId: 1 }, 'another-secret-0123456789');
    expect(await refusal({ token: forged })).toBe('INVALID_TOKEN');
  });

  it('refuses an expired token', async () => {
    const expired = jwt.sign(
      { userId: 9, role: 'STAFF', staffId: 1, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET!,
      { algorithm: 'HS256' },
    );
    expect(await refusal({ token: expired })).toBe('TOKEN_EXPIRED');
  });
});

describe('rooms', () => {
  it('puts a staff socket in exactly its own room, taken from the token', async () => {
    const client = await connected({ token: staffToken(7) });

    // Every socket also sits in a private room named after its own id.
    expect(serverRooms(client).sort()).toEqual([client.id, staffRoom(7)].sort());
  });

  it('puts the coordinator in no staff room', async () => {
    const client = await connected({ token: coordinatorToken });

    expect(serverRooms(client)).toEqual([client.id]);
  });
});

describe('notifyStaff', () => {
  it('reaches every tab of the named staff and nobody else', async () => {
    const mine = await connected({ token: staffToken(1) });
    const mySecondTab = await connected({ token: staffToken(1) });
    const other = await connected({ token: staffToken(2) });
    const coordinator = await connected({ token: coordinatorToken });
    const [mineEvents, secondTabEvents, otherEvents, coordinatorEvents] = [
      mine,
      mySecondTab,
      other,
      coordinator,
    ].map(received);

    notifyStaff([1], { versionNo: 2, message: 'Roster version 2 is published.' });
    await settle();

    expect(mineEvents).toEqual([{ versionNo: 2, message: 'Roster version 2 is published.' }]);
    expect(secondTabEvents).toHaveLength(1);
    expect(otherEvents).toEqual([]);
    expect(coordinatorEvents).toEqual([]);
  });

  it('sends one event per socket when several staff are named', async () => {
    const one = await connected({ token: staffToken(1) });
    const five = await connected({ token: staffToken(5) });
    const [oneEvents, fiveEvents] = [one, five].map(received);

    notifyStaff([1, 5], { versionNo: 3, message: 'x' });
    await settle();

    expect(oneEvents).toHaveLength(1);
    expect(fiveEvents).toHaveLength(1);
  });

  it('sends nothing for an empty list', async () => {
    const client = await connected({ token: staffToken(1) });
    const events = received(client);

    notifyStaff([], { versionNo: 2, message: 'x' });
    await settle();

    expect(events).toEqual([]);
  });
});
