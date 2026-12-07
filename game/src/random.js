// A small seeded random source, so a screenshot seed always stages the same match.
// Mulberry32: short, fast, and good enough for kick-off scatter and crowd colours.

/** Build a generator from any integer seed; the same seed plays the same sequence. */
export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  function next() {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** An integer in [min, max]. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** One item from an array, uniformly. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    /** True with the given probability. */
    chance(probability) {
      return next() < probability;
    },
  };
}
