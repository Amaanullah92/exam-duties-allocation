// Entry point: starts the HTTP server.
import { createApp } from './core/app';
import { config } from './core/config';

createApp().listen(config.PORT, () => {
  console.log(`API listening on port ${config.PORT}`);
});
