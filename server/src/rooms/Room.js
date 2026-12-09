import { randomBytes } from 'node:crypto';
import { config } from '../config.js';

export class Room {
  constructor(code) {
    this.code = code;
    this.players = []; // { id, token, socketId, name, ready, connected, dropTimer }
    this.hostId = null;
    this.status = 'lobby'; // 'lobby' | 'in-match'
    this.cleanupTimer = null;
  }

  isFull() { return this.players.length >= config.maxPlayersPerRoom; }

  addPlayer(socketId, name) {
    if (this.isFull()) return null;
    const player = {
      id: randomBytes(6).toString('hex'),
      token: randomBytes(16).toString('hex'),
      socketId, name, ready: false, connected: true, dropTimer: null,
    };
    this.players.push(player);
    if (!this.hostId) this.hostId = player.id;
    return player;
  }

  getByToken(token) { return this.players.find(p => p.token === token); }

  removePlayer(playerId) {
    const p = this.players.find(x => x.id === playerId);
    if (p?.dropTimer) clearTimeout(p.dropTimer);
    this.players = this.players.filter(x => x.id !== playerId);
    if (this.hostId === playerId) this.hostId = this.players[0]?.id ?? null; // host migrates
    this.players.forEach(x => { x.ready = false; });
    if (this.status === 'in-match' && this.players.length < 2) this.status = 'lobby';
  }

  canStart() {
    return this.status === 'lobby' && this.players.length === 2 &&
      this.players.every(p => p.connected && p.ready);
  }

  // Public view: never exposes tokens or socket ids
  toPublic() {
    return {
      code: this.code,
      status: this.status,
      hostId: this.hostId,
      maxPlayers: config.maxPlayersPerRoom,
      canStart: this.canStart(),
      players: this.players.map(p => ({
        id: p.id, name: p.name, ready: p.ready, connected: p.connected, isHost: p.id === this.hostId,
      })),
    };
  }
}
