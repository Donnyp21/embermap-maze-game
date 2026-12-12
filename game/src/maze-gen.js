// Seeded maze generation for EMBERMAP: a recursive-backtracker maze with
// braided loops knocked through some dead ends, plus BFS distance maps used
// to place the exit gate, the three ember keys, braziers, flasks and embers
// where a run has to earn them.

export const WALL = { N: 1, E: 2, S: 4, W: 8 };
export const DIRS = [
  { dx: 0, dy: -1, wall: WALL.N, opposite: WALL.S },
  { dx: 1, dy: 0, wall: WALL.E, opposite: WALL.W },
  { dx: 0, dy: 1, wall: WALL.S, opposite: WALL.N },
  { dx: -1, dy: 0, wall: WALL.W, opposite: WALL.E },
];

/** Small deterministic PRNG (mulberry32) so a seed always grows the same garden. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellIndex(maze, x, y) { return y * maze.cols + x; }
export function inBounds(maze, x, y) { return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows; }
export function hasWall(maze, x, y, wallBit) {
  return (maze.walls[cellIndex(maze, x, y)] & wallBit) !== 0;
}

/** Open neighbours of a cell: the cells you can walk to without crossing stone. */
export function openNeighbours(maze, x, y) {
  const out = [];
  for (const d of DIRS) {
    const nx = x + d.dx, ny = y + d.dy;
    if (inBounds(maze, nx, ny) && !hasWall(maze, x, y, d.wall)) out.push({ x: nx, y: ny });
  }
  return out;
}

function carvePassage(maze, x, y, dir) {
  maze.walls[cellIndex(maze, x, y)] &= ~dir.wall;
  maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
}

/**
 * Grow one garden: recursive backtracker for the spine, then braid a share
 * of dead ends open so chases have loops to break line of sight in.
 */
export function generateMaze(cols, rows, seed, braidShare) {
  const rng = makeRng(seed);
  const maze = { cols, rows, walls: new Uint8Array(cols * rows).fill(15), seed };
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[cellIndex(maze, 0, rows - 1)] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    carvePassage(maze, cur.x, cur.y, dir);
    const next = { x: cur.x + dir.dx, y: cur.y + dir.dy };
    visited[cellIndex(maze, next.x, next.y)] = 1;
    stack.push(next);
  }
  braidDeadEnds(maze, rng, braidShare);
  return maze;
}

function braidDeadEnds(maze, rng, braidShare) {
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbours(maze, x, y).length !== 1) continue; // not a dead end
      if (rng() > braidShare) continue;
      const closed = DIRS.filter((d) =>
        inBounds(maze, x + d.dx, y + d.dy) && hasWall(maze, x, y, d.wall));
      if (closed.length > 0) carvePassage(maze, x, y, closed[Math.floor(rng() * closed.length)]);
    }
  }
}

/** BFS distance (in cells) from a start cell to every reachable cell. -1 = unreachable. */
export function bfsDistances(maze, start) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[cellIndex(maze, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze, n.x, n.y);
      if (dist[i] === -1) { dist[i] = dist[cellIndex(maze, cur.x, cur.y)] + 1; queue.push(n); }
    }
  }
  return dist;
}

/** Shortest open path from start to goal as a list of cells (goal last), or null. */
export function bfsPath(maze, start, goal) {
  if (start.x === goal.x && start.y === goal.y) return [{ x: goal.x, y: goal.y }];
  const cameFrom = new Int32Array(maze.cols * maze.rows).fill(-2);
  cameFrom[cellIndex(maze, start.x, start.y)] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze, n.x, n.y);
      if (cameFrom[i] !== -2) continue;
      cameFrom[i] = cellIndex(maze, cur.x, cur.y);
      if (n.x === goal.x && n.y === goal.y) {
        const path = [];
        let at = i;
        while (at !== -1) {
          path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
          at = cameFrom[at];
        }
        return path.reverse();
      }
      queue.push(n);
    }
  }
  return null;
}

function farthestCell(maze, dist, taken) {
  let best = null, bestDist = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > bestDist && !taken.has(cellIndex(maze, x, y))) { bestDist = d; best = { x, y }; }
    }
  }
  return best;
}

/**
 * Place everything a run needs. The gate sits at the cell farthest (by BFS)
 * from the start; ember keys hide in far dead ends spread apart from each
 * other; braziers mark mid-route checkpoints; flasks and embers scatter.
 */
export function placeGardenContents(maze, level, seed) {
  const rng = makeRng(seed * 7919 + 13);
  const start = { x: 0, y: maze.rows - 1 };
  const distFromStart = bfsDistances(maze, start);
  const taken = new Set([cellIndex(maze, start.x, start.y)]);
  const take = (cell) => { taken.add(cellIndex(maze, cell.x, cell.y)); return cell; };

  const gate = take(farthestCell(maze, distFromStart, taken));

  // Ember keys: prefer dead ends far from the start and far from each other.
  const deadEnds = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (taken.has(cellIndex(maze, x, y))) continue;
      if (openNeighbours(maze, x, y).length === 1) {
        deadEnds.push({ x, y, d: distFromStart[cellIndex(maze, x, y)] });
      }
    }
  }
  deadEnds.sort((a, b) => b.d - a.d);
  const keys = [];
  const keyPool = deadEnds.slice(0, Math.max(9, deadEnds.length >> 1));
  while (keys.length < 3 && keyPool.length > 0) {
    let pick = keyPool[0], pickScore = -Infinity;
    for (const cand of keyPool) {
      const spread = keys.length === 0 ? cand.d
        : Math.min(...keys.map((k) => Math.abs(k.x - cand.x) + Math.abs(k.y - cand.y)));
      const score = cand.d * 0.6 + spread * 2.2 + rng() * 4;
      if (score > pickScore) { pickScore = score; pick = cand; }
    }
    keys.push(take({ x: pick.x, y: pick.y }));
    keyPool.splice(keyPool.indexOf(pick), 1);
  }
  while (keys.length < 3) keys.push(take(farthestCell(maze, distFromStart, taken)));

  // Braziers: checkpoints part-way along the long road to the gate.
  const maxDist = distFromStart[cellIndex(maze, gate.x, gate.y)];
  const braziers = [];
  for (let i = 0; i < level.braziers; i++) {
    const want = maxDist * (0.35 + 0.3 * i);
    let best = null, bestErr = Infinity;
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (taken.has(cellIndex(maze, x, y))) continue;
        const err = Math.abs(distFromStart[cellIndex(maze, x, y)] - want) + rng() * 3;
        if (err < bestErr) { bestErr = err; best = { x, y }; }
      }
    }
    if (best) braziers.push(take(best));
  }

  const scatter = (count, minDist) => {
    const cells = [];
    let guard = 0;
    while (cells.length < count && guard++ < 4000) {
      const x = Math.floor(rng() * maze.cols), y = Math.floor(rng() * maze.rows);
      const i = cellIndex(maze, x, y);
      if (taken.has(i) || distFromStart[i] < minDist) continue;
      cells.push(take({ x, y }));
    }
    return cells;
  };

  return {
    start, gate, keys, braziers,
    flasks: scatter(level.flasks, 4),
    embers: scatter(level.embers, 2),
    distFromStart,
    longestRoad: maxDist,
  };
}
