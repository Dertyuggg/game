import { socket } from './socket.js';

const SESSION_KEY = 'ola-session';
const emit = (event, payload) => new Promise(resolve => {
  const timer = setTimeout(() => resolve({ ok: false, error: 'The server did not respond.' }), 8000);
  socket.emit(event, payload, res => { clearTimeout(timer); resolve(res); });
});

export const saveSession = s => { try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch {} };
export const loadSession = () => { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; } };
export const clearSession = () => { try { sessionStorage.removeItem(SESSION_KEY); } catch {} };

export const RoomClient = {
  create: name => emit('room:create', { name }),
  join: (code, name) => emit('room:join', { code, name }),
  rejoin: s => emit('room:rejoin', { code: s.code, token: s.token }),
  leave: () => emit('room:leave', {}),
  ready: ready => emit('room:ready', { ready }),
  start: () => emit('match:start', {}),
};
