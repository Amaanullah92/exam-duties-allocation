// Entry point: starts the HTTP server with the Express app and the Socket.IO server on one port.
import { createServer } from 'node:http';
import { createApp } from './core/app';
import { config } from './core/config';
import { attachSocket } from './core/socket';

const server = createServer(createApp());
attachSocket(server);

server.listen(config.PORT, () => {
  console.log(`API listening on port ${config.PORT}`);
});
