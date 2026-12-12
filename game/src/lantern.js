// The lantern: oil drains as you walk (faster while dashing), the light
// radius shrinks with it, and flasks and braziers top it back up. An empty
// lantern never kills you outright — it leaves you slow and nearly blind,
// which the wardens are happy to finish.

export const OIL_MAX = 100;
export const OIL_FLASK_REFILL = 42;
export const OIL_BRAZIER_REFILL = 30;

export function makeLantern() {
  return { oil: OIL_MAX };
}

/** Drain oil for dt seconds. Returns the new oil level, clamped at zero. */
export function drainOil(lantern, level, dt, dashing) {
  const rate = level.oilDrainPerSecond * (dashing ? 2.4 : 1);
  lantern.oil = Math.max(0, lantern.oil - rate * dt);
  return lantern.oil;
}

export function refillOil(lantern, amount) {
  lantern.oil = Math.min(OIL_MAX, lantern.oil + amount);
  return lantern.oil;
}

/** Light radius in pixels for the current oil: a wide amber pool when full,
 *  a candle's breath when empty. */
export function lanternRadiusPx(lantern) {
  const share = lantern.oil / OIL_MAX;
  return 84 + share * share * 230 + share * 40;
}

export function lanternIsStarving(lantern) {
  return lantern.oil <= 0.01;
}

/** Walking speed multiplier: starving lantern, careful feet. */
export function lanternSpeedFactor(lantern) {
  return lanternIsStarving(lantern) ? 0.72 : 1;
}
