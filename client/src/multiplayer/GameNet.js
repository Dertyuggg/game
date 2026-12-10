import { socket } from './socket.js';

// Thin wrapper for in-match messages. The server validates and decides everything.
export const GameNet = {
  sendInput: d => socket.volatile.emit('player:input', d),
  shoot: d => socket.emit('weapon:shoot', d),
  reload: () => socket.emit('weapon:reload', {}),
  switchWeapon: slot => socket.emit('weapon:switch', { slot }),
  buy: id => new Promise(resolve => {
    const t = setTimeout(() => resolve({ ok: false, error: 'No response from the server.' }), 4000);
    socket.emit('world:wall-buy', { id }, r => { clearTimeout(t); resolve(r || { ok: false, error: 'Purchase failed.' }); });
  }),
  repairStart: () => new Promise(resolve => {
    const t = setTimeout(() => resolve({ ok: false, error: 'No response from the server.' }), 4000);
    socket.emit('generator:repair:start', {}, r => { clearTimeout(t); resolve(r || { ok: false }); });
  }),
  repairCancel: () => socket.emit('generator:repair:cancel', {}),
  reviveStart: () => new Promise(resolve => {
    const t = setTimeout(() => resolve({ ok: false }), 4000);
    socket.emit('player:revive:start', {}, r => { clearTimeout(t); resolve(r || { ok: false }); });
  }),
  reviveCancel: () => socket.emit('player:revive:cancel', {}),
  rematch: () => new Promise(resolve => {
    const t = setTimeout(() => resolve({ ok: false }), 4000);
    socket.emit('match:rematch', {}, r => { clearTimeout(t); resolve(r || { ok: false }); });
  }),
};
