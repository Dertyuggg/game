export const config = {
  port: Number(process.env.PORT) || 3001,
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map(s => s.trim().replace(/\/+$/, '')),
  maxPlayersPerRoom: 2,
  roomCodeLength: 5,
  reconnectGraceMs: 30_000,
  emptyRoomTtlMs: 60_000,
  nameMaxLength: 16,
  rateLimit: { windowMs: 5_000, maxEvents: 25 },
};
