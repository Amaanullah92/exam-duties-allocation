// The master data routers, gathered so core/app.ts needs one import.
// Each is mounted on its own path (not all of /api) so the coordinator-only guard
// never catches routes that belong to other modules.
export { roomsRouter } from './rooms.routes';
export { sessionsRouter } from './sessions.routes';
export { staffRouter } from './staff.routes';
