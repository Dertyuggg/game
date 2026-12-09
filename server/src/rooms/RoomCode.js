import { randomInt } from 'node:crypto';
import { config } from '../config.js';
// No 0/O/1/I so codes are easy to read aloud
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generateRoomCode(isTaken) {
  for (let i = 0; i < 100; i++) {
    let code = '';
    for (let j = 0; j < config.roomCodeLength; j++) code += ALPHABET[randomInt(ALPHABET.length)];
    if (!isTaken(code)) return code;
  }
  throw new Error('Could not allocate a room code');
}
