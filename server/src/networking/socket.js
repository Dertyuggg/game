import { Server } from 'socket.io';
import { config } from '../config.js';
import { EVT } from './events.js';
import { cleanName, cleanCode, cleanToken, makeLimiter } from './validation.js';

export function attachSockets(httpServer, roomManager) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigins, methods: ['GET', 'POST'] },
    pingInterval: 10_000, pingTimeout: 15_000, // heartbeats / connection monitoring
  });

  const broadcast = room => io.to(room.code).emit(EVT.ROOM_STATE, room.toPublic());

  io.on('connection', socket => {
    const allowed = makeLimiter();
    let session = null; // { code, playerId }

    // Wrap handlers: rate limit, payload shape, safe ack
    const on = (event, fn) => socket.on(event, (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (!allowed()) return reply({ ok: false, error: 'Too many requests. Slow down.' });
      try { fn(payload && typeof payload === 'object' ? payload : {}, reply); }
      catch (err) { console.error(`[${event}]`, err); reply({ ok: false, error: 'Something went wrong.' }); }
    });

    const attach = (room, player) => {
      player.socketId = socket.id; player.connected = true;
      clearTimeout(player.dropTimer); clearTimeout(room.cleanupTimer);
      session = { code: room.code, playerId: player.id };
      socket.join(room.code);
    };

    const leaveRoom = () => {
      if (!session) return;
      const room = roomManager.get(session.code);
      socket.leave(session.code);
      if (room) {
        const p = room.players.find(x => x.id === session.playerId);
        room.removePlayer(session.playerId);
        if (p) io.to(room.code).emit(EVT.ROOM_PLAYER_LEFT, { id: p.id, name: p.name });
        broadcast(room);
        roomManager.scheduleCleanupIfEmpty(room);
      }
      session = null;
    };

    on(EVT.ROOM_CREATE, ({ name }, reply) => {
      if (session) return reply({ ok: false, error: 'Already in a room.' });
      const room = roomManager.create();
      const player = room.addPlayer(socket.id, cleanName(name, 'Player 1'));
      attach(room, player);
      reply({ ok: true, token: player.token, playerId: player.id, room: room.toPublic() });
      broadcast(room);
    });

    on(EVT.ROOM_JOIN, ({ code, name }, reply) => {
      if (session) return reply({ ok: false, error: 'Already in a room.' });
      const c = cleanCode(code);
      if (!c) return reply({ ok: false, error: 'Room codes are 5 letters or numbers.' });
      const room = roomManager.get(c);
      if (!room) return reply({ ok: false, error: 'No room with that code.' });
      if (room.status !== 'lobby') return reply({ ok: false, error: 'That match already started.' });
      if (room.isFull()) return reply({ ok: false, error: 'That room is full.' });
      const player = room.addPlayer(socket.id, cleanName(name, 'Player 2'));
      room.players.forEach(p => { p.ready = false; });
      attach(room, player);
      reply({ ok: true, token: player.token, playerId: player.id, room: room.toPublic() });
      socket.to(room.code).emit(EVT.ROOM_PLAYER_JOINED, { id: player.id, name: player.name });
      broadcast(room);
    });

    on(EVT.ROOM_REJOIN, ({ code, token }, reply) => {
      const c = cleanCode(code), t = cleanToken(token);
      const room = c && roomManager.get(c);
      const player = room && t && room.getByToken(t);
      if (!player) return reply({ ok: false, error: 'Session expired.' });
      if (session) leaveRoom();
      attach(room, player);
      reply({ ok: true, token: player.token, playerId: player.id, room: room.toPublic() });
      broadcast(room);
    });

    on(EVT.ROOM_READY, ({ ready }, reply) => {
      const room = session && roomManager.get(session.code);
      const player = room?.players.find(p => p.id === session.playerId);
      if (!player || room.status !== 'lobby') return reply({ ok: false, error: 'Not in a lobby.' });
      player.ready = ready === true;
      reply({ ok: true });
      broadcast(room);
    });

    on(EVT.MATCH_START, (_p, reply) => {
      const room = session && roomManager.get(session.code);
      if (!room) return reply({ ok: false, error: 'Not in a room.' });
      if (room.hostId !== session.playerId) return reply({ ok: false, error: 'Only the host can start.' });
      if (!room.canStart()) return reply({ ok: false, error: 'Both players must be connected and ready.' });
      room.status = 'in-match';
      reply({ ok: true });
      io.to(room.code).emit(EVT.MATCH_START, { code: room.code });
      broadcast(room);
    });

    on(EVT.ROOM_LEAVE, (_p, reply) => { leaveRoom(); reply({ ok: true }); });

    socket.on('disconnect', () => {
      if (!session) return;
      const room = roomManager.get(session.code);
      const player = room?.players.find(p => p.id === session.playerId);
      if (!room || !player || player.socketId !== socket.id) return;
      player.connected = false; player.ready = false;
      broadcast(room);
      // Grace period so a refresh or network blip can reconnect with its token
      player.dropTimer = setTimeout(() => {
        room.removePlayer(player.id);
        io.to(room.code).emit(EVT.ROOM_PLAYER_LEFT, { id: player.id, name: player.name });
        broadcast(room);
        roomManager.scheduleCleanupIfEmpty(room);
      }, config.reconnectGraceMs);
      roomManager.scheduleCleanupIfEmpty(room);
    });
  });

  return io;
}
