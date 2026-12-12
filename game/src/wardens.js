// Stone wardens: golems that patrol the garden on BFS waypoint routes and
// give chase when the lantern-bearer wanders within their sight. A catch
// costs a heart and sends you back to your last brazier.

import { bfsDistances, bfsPath, cellIndex } from "./maze-gen.js";

export const WARDEN_CATCH_RADIUS = 0.46; // in cells

/** Spawn wardens far from the start, spread across the garden. */
export function spawnWardens(maze, contents, level, rng) {
  const wardens = [];
  const candidates = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = contents.distFromStart[cellIndex(maze, x, y)];
      if (d >= contents.longestRoad * 0.45) candidates.push({ x, y, d });
    }
  }
  candidates.sort((a, b) => b.d - a.d);
  for (let i = 0; i < level.wardens && candidates.length > 0; i++) {
    let pick = candidates[0], pickScore = -Infinity;
    for (const cand of candidates.slice(0, 40)) {
      const spread = wardens.length === 0 ? cand.d
        : Math.min(...wardens.map((w) => Math.abs(w.cell.x - cand.x) + Math.abs(w.cell.y - cand.y)));
      const score = cand.d + spread * 3 + rng() * 5;
      if (score > pickScore) { pickScore = score; pick = cand; }
    }
    wardens.push({
      cell: { x: pick.x, y: pick.y },
      x: pick.x + 0.5, y: pick.y + 0.5, // position in cell units
      path: [], pathStep: 0,
      mode: "patrol", // "patrol" | "chase"
      repathIn: rng() * 0.5,
      stunIn: 0,
      facing: 1,
      stride: rng() * Math.PI * 2,
    });
    candidates.splice(candidates.indexOf(pick), 1);
  }
  return wardens;
}

function randomPatrolTarget(maze, warden, rng) {
  for (let tries = 0; tries < 24; tries++) {
    const x = Math.floor(rng() * maze.cols);
    const y = Math.floor(rng() * maze.rows);
    if (Math.abs(x - warden.cell.x) + Math.abs(y - warden.cell.y) >= 5) return { x, y };
  }
  return { x: Math.floor(rng() * maze.cols), y: Math.floor(rng() * maze.rows) };
}

/**
 * Advance one warden. `senses` carries the player's cell and whether the
 * player is currently catchable (not respawning / invulnerable).
 * Returns "caught" on the frame the warden reaches the player, else null.
 */
export function updateWarden(warden, maze, level, player, dt, rng) {
  if (warden.stunIn > 0) { warden.stunIn -= dt; return null; }

  const distToPlayer = bfsDistances(maze, warden.cell);
  const playerDist = distToPlayer[cellIndex(maze, player.cell.x, player.cell.y)];
  const canSee = playerDist !== -1 && playerDist <= level.sight;
  warden.mode = canSee ? "chase" : "patrol";

  warden.repathIn -= dt;
  const pathDone = warden.pathStep >= warden.path.length;
  if ((warden.mode === "chase" && warden.repathIn <= 0) || pathDone) {
    const target = warden.mode === "chase"
      ? { x: player.cell.x, y: player.cell.y }
      : randomPatrolTarget(maze, warden, rng);
    const path = bfsPath(maze, warden.cell, target);
    if (path && path.length > 1) { warden.path = path.slice(1); warden.pathStep = 0; }
    warden.repathIn = warden.mode === "chase" ? 0.45 : 1.2;
  }

  if (warden.pathStep < warden.path.length) {
    const next = warden.path[warden.pathStep];
    const tx = next.x + 0.5, ty = next.y + 0.5;
    const dx = tx - warden.x, dy = ty - warden.y;
    const len = Math.hypot(dx, dy);
    const speed = level.wardenSpeed * (warden.mode === "chase" ? 1.12 : 0.72);
    if (len < 0.02) {
      warden.cell = { x: next.x, y: next.y };
      warden.pathStep++;
    } else {
      const step = Math.min(len, speed * dt);
      warden.x += (dx / len) * step;
      warden.y += (dy / len) * step;
      if (Math.abs(dx) > 0.01) warden.facing = dx > 0 ? 1 : -1;
      warden.stride += dt * speed * 3.4;
      warden.cell = { x: Math.floor(warden.x), y: Math.floor(warden.y) };
    }
  }

  return wardenCaughtPlayer(warden, player) ? "caught" : null;
}

/** Pure catch test, shared by the game loop and the headless playtest. */
export function wardenCaughtPlayer(warden, player) {
  if (player.invulnerableIn > 0) return false;
  const dx = warden.x - player.x, dy = warden.y - player.y;
  return dx * dx + dy * dy < WARDEN_CATCH_RADIUS * WARDEN_CATCH_RADIUS;
}

/** After a catch the warden that got you is briefly stunned, so respawning
 *  at a brazier is a breather, not a second ambush. */
export function stunWarden(warden, seconds = 2.5) {
  warden.stunIn = seconds;
  warden.mode = "patrol";
  warden.path = [];
  warden.pathStep = 0;
}
