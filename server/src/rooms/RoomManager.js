import { Room } from './Room.js';
import { generateRoomCode } from './RoomCode.js';
import { config } from '../config.js';

export class RoomManager {
  constructor() { this.rooms = new Map(); }

  create() {
    const code = generateRoomCode(c => this.rooms.has(c));
    const room = new Room(code);
    this.rooms.set(code, room);
    return room;
  }
  get(code) { return this.rooms.get(code); }

  scheduleCleanupIfEmpty(room) {
    clearTimeout(room.cleanupTimer);
    if (room.players.length === 0 || !room.players.some(p => p.connected)) {
      room.cleanupTimer = setTimeout(() => {
        if (room.players.length === 0 || !room.players.some(p => p.connected)) {
          room.players.forEach(p => clearTimeout(p.dropTimer));
          room.match?.stop();
          this.rooms.delete(room.code);
        }
      }, room.players.length === 0 ? 0 : config.emptyRoomTtlMs);
    }
  }
}
