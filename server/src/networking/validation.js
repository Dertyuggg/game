import { config } from '../config.js';

const CODE_RE = /^[A-Z0-9]{5}$/;

export function cleanName(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const n = raw.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, config.nameMaxLength);
  return n || fallback;
}
export function cleanCode(raw) {
  if (typeof raw !== 'string') return null;
  const c = raw.trim().toUpperCase();
  return CODE_RE.test(c) ? c : null;
}
export function cleanToken(raw) {
  return typeof raw === 'string' && /^[a-f0-9]{32}$/.test(raw) ? raw : null;
}

// Sliding-window rate limiter, one per socket
export function makeLimiter() {
  let stamps = [];
  return () => {
    const now = Date.now();
    stamps = stamps.filter(t => now - t < config.rateLimit.windowMs);
    if (stamps.length >= config.rateLimit.maxEvents) return false;
    stamps.push(now);
    return true;
  };
}
