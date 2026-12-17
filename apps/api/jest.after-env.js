// Loaded before each API test file: test requests close their connection when the response ends.
const http = require('node:http');

// Supertest goes through Node's global agent, which keeps connections alive (Node 19+). An idle
// kept-alive socket holds Supertest's server open after the file ends, so the worker cannot exit
// ("A worker process has failed to exit gracefully"). Without keep-alive every server closes at once.
http.globalAgent = new http.Agent({ keepAlive: false });
