// A small seeded random generator (mulberry32): the same seed always gives the
// same clearing, which is what makes the screenshot scenes repeatable. Written
// here so the whole game is self-contained and deterministic from a seed.
export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a value in [min, max) from a random function. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick an integer in [min, max] from a random function. */
export function rangeInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
