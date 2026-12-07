export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const lerp = (a, b, t) => a + (b - a) * t;

export const damp = (current, target, lambda, dt) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

let seedState = null;
let seedLabel = null;

export function setSeed(seed) {
  if (seed === null || seed === undefined || seed === '') {
    seedState = null;
    seedLabel = null;
    return null;
  }
  seedLabel = String(seed);
  let hash = 2166136261;
  for (const char of seedLabel) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  seedState = (hash >>> 0) || 1;
  return seedLabel;
}

export function getSeed() {
  return seedLabel;
}

export function random() {
  if (seedState === null) return Math.random();
  seedState = (Math.imul(seedState, 1664525) + 1013904223) >>> 0;
  return seedState / 4294967296;
}

export const rand = (min, max) => min + random() * (max - min);

export const randInt = (min, max) => Math.floor(rand(min, max + 1));
