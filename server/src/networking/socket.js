import { Server } from 'socket.io';
import { config } from '../config.js';
import { EVT } from './events.js';
import { cleanName, cleanCode, cleanToken, makeLimiter } from './validation.js';
import { Match } from '../game/Match.js';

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
      if (room.status === 'in-match' && room.match) {
        socket.emit('match:snapshot', room.match.snapshot());
      }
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
      room.match = new Match(room, (e, payload) => io.to(room.code).emit(e, payload));
      reply({ ok: true });
      io.to(room.code).emit(EVT.MATCH_START, { code: room.code });
      broadcast(room);
    });

    // ---- In-game events: own per-second limits, no ack required ----
    const buckets = {};
    const gameOn = (event, maxPerSec, fn) => socket.on(event, (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const now = Date.now(), b = buckets[event] || (buckets[event] = { start: now, n: 0 });
      if (now - b.start > 1000) { b.start = now; b.n = 0; }
      if (++b.n > maxPerSec) return reply({ ok: false, error: 'Too fast.' });
      const room = session && roomManager.get(session.code);
      if (!room?.match) return reply({ ok: false, error: 'No active match.' });
      try { fn(room, room.match, session.playerId, payload && typeof payload === 'object' ? payload : {}, reply); }
      catch (err) { console.error(`[${event}]`, err); reply({ ok: false, error: 'Something went wrong.' }); }
    });
    gameOn('player:input', 40, (_r, m, id, d) => m.onInput(id, d));
    gameOn('weapon:shoot', 30, (_r, m, id, d) => m.onShoot(id, d));
    gameOn('weapon:reload', 5, (_r, m, id) => m.onReload(id));
    gameOn('weapon:switch', 10, (_r, m, id, d) => m.onSwitch(id, d));
    gameOn('world:wall-buy', 6, (_r, m, id, d, reply) => reply(m.onBuy(id, d)));
    gameOn('generator:repair:start', 10, (_r, m, id, _d, reply) => reply(m.startRepair(id)));
    gameOn('generator:repair:cancel', 15, (_r, m, id) => m.cancelRepair(id));
    gameOn('player:revive:start', 10, (_r, m, id, _d, reply) => reply(m.startRevive(id)));
    gameOn('player:revive:cancel', 15, (_r, m, id) => m.cancelRevive(id));
    gameOn('match:rematch', 2, (room, m, _id, _d, reply) => {
      if (m.phase !== 'ended') return reply({ ok: false, error: 'The match is still running.' });
      room.resetToLobby(); broadcast(room); reply({ ok: true });
    });

    on(EVT.ROOM_LEAVE, (_p, reply) => { leaveRoom(); reply({ ok: true }); });

    socket.on('disconnect', () => {
      if (!session) return;
      const room = roomManager.get(session.code);
      const player = room?.players.find(p => p.id === session.playerId);
      if (!room || !player || player.socketId !== socket.id) return;
      player.connected = false; player.ready = false;
      room.match?.cancelRepair(player.id);
      room.match?.cancelRevive(player.id);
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
