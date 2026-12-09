import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { RoomManager } from './rooms/RoomManager.js';
import { attachSockets } from './networking/socket.js';

const app = express();
app.use(cors({ origin: config.clientOrigins }));
app.get('/health', (_req, res) => res.json({ ok: true }));

const server = http.createServer(app);
const roomManager = new RoomManager();
attachSockets(server, roomManager);

server.listen(config.port, () => console.log(`Server listening on :${config.port}`));
process.on('unhandledRejection', e => console.error('unhandledRejection', e));
