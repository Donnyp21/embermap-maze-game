// The five lantern gardens of EMBERMAP, easiest first. Each garden grows in
// size, warden count and darkness, so later mazes are harder for a reason:
// longer key routes, more patrols to slip past, and a lantern that dies faster.

export const LEVELS = [
  {
    name: "1 · Ember Hollow",
    cols: 15, rows: 11,
    wardens: 1, wardenSpeed: 1.55, sight: 5,
    braid: 0.10, oilDrainPerSecond: 0.62, embers: 16, flasks: 4, braziers: 2,
    blurb: "One warden sleeps here. Learn the dark.",
  },
  {
    name: "2 · Teal Thicket",
    cols: 19, rows: 13,
    wardens: 2, wardenSpeed: 1.75, sight: 5,
    braid: 0.14, oilDrainPerSecond: 0.72, embers: 20, flasks: 4, braziers: 2,
    blurb: "Two wardens, and the hedges loop back on you.",
  },
  {
    name: "3 · The Drowned Arcade",
    cols: 21, rows: 15,
    wardens: 3, wardenSpeed: 1.95, sight: 6,
    braid: 0.18, oilDrainPerSecond: 0.82, embers: 24, flasks: 5, braziers: 3,
    blurb: "Flooded arches. Your lantern hates it here.",
  },
  {
    name: "4 · Warden's Court",
    cols: 25, rows: 17,
    wardens: 4, wardenSpeed: 2.15, sight: 6,
    braid: 0.22, oilDrainPerSecond: 0.92, embers: 28, flasks: 5, braziers: 3,
    blurb: "The court patrols in pairs. Dash, or be caught.",
  },
  {
    name: "5 · The Beacon Deep",
    cols: 27, rows: 19,
    wardens: 5, wardenSpeed: 2.35, sight: 7,
    braid: 0.26, oilDrainPerSecond: 1.02, embers: 32, flasks: 6, braziers: 3,
    blurb: "Five stone wardens guard the last gate.",
  },
];

export const KEYS_PER_GATE = 3;
export const PLAYER_HEARTS = 3;
export const SCORE = { ember: 25, key: 250, flask: 40, brazier: 60, gateBase: 500 };
