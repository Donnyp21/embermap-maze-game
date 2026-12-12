// EMBERMAP — chart the dark, outrun the wardens.
// Game state, the main loop, movement and collision, pickups, and the
// deterministic ?shot= scenes used for screenshots. Drawing lives in
// render.js / hud.js / minimap.js; rules live in maze-gen, wardens, lantern.

import { LEVELS, KEYS_PER_GATE, PLAYER_HEARTS, SCORE } from "./levels.js";
import {
  WALL, bfsPath, cellIndex, generateMaze, hasWall, makeRng, placeGardenContents,
} from "./maze-gen.js";
import { spawnWardens, stunWarden, updateWarden } from "./wardens.js";
import {
  OIL_BRAZIER_REFILL, OIL_FLASK_REFILL, drainOil, lanternIsStarving,
  lanternSpeedFactor, makeLantern, refillOil,
} from "./lantern.js";
import { makeAudio, sfx, toggleMute, wakeAudio } from "./audio.js";
import { makeInput } from "./input.js";
import {
  burst, drawParticles, gateFanfare, makeParticleField, seedMotes,
  stoneShards, updateParticles,
} from "./particles.js";
import { LAYOUT, drawHintBar, drawSidePanelFrame, drawTopHud } from "./hud.js";
import { drawParchmentMap } from "./minimap.js";
import {
  cellToPx, drawCampaignWin, drawGameOver, drawGarden, drawHelpScreen,
  drawLevelComplete, drawPauseOverlay, drawTitleScreen, panelButton, titleButtons,
} from "./render.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const audio = makeAudio();
const particles = makeParticleField();
seedMotes(particles, LAYOUT.width, LAYOUT.height);

const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");
const baseSeed = Number(params.get("seed") || 20261212);

const game = {
  state: "title", // title | help | play | pause | levelComplete | win | gameOver
  levelIndex: 0,
  level: LEVELS[0],
  maze: null, contents: null, explored: null,
  player: null, wardens: [], lantern: makeLantern(),
  keysLeft: [], embersLeft: [], flasksLeft: [], litBraziers: new Set(),
  keysHeld: 0, gateOpen: false, checkpoint: { x: 0, y: 0 },
  hearts: PLAYER_HEARTS, score: 0, timer: 0, steps: 0,
  campaignTime: 0, campaignSteps: 0,
  clickPath: [], message: "", messageUntil: 0,
  view: { tile: 44, originX: 0, originY: 0 },
  rng: makeRng(baseSeed),
  gateBumpCooldown: 0, catchFlash: 0,
};

function say(text, seconds = 3.2) {
  game.message = text;
  game.messageUntil = performance.now() / 1000 + seconds;
}

function startGarden(levelIndex, seed) {
  game.levelIndex = levelIndex;
  game.level = LEVELS[levelIndex];
  game.maze = generateMaze(game.level.cols, game.level.rows, seed, game.level.braid);
  game.contents = placeGardenContents(game.maze, game.level, seed);
  game.explored = new Uint8Array(game.maze.cols * game.maze.rows);
  game.rng = makeRng(seed * 31 + 7);
  game.wardens = spawnWardens(game.maze, game.contents, game.level, game.rng);
  game.keysLeft = game.contents.keys.map((k) => ({ ...k }));
  game.embersLeft = game.contents.embers.map((e) => ({ ...e }));
  game.flasksLeft = game.contents.flasks.map((f) => ({ ...f }));
  game.litBraziers = new Set();
  game.keysHeld = 0;
  game.gateOpen = false;
  game.checkpoint = { ...game.contents.start };
  game.lantern = makeLantern();
  game.timer = 0;
  game.steps = 0;
  game.clickPath = [];
  game.gateBumpCooldown = 0;
  game.player = {
    x: game.contents.start.x + 0.5, y: game.contents.start.y + 0.5,
    cell: { ...game.contents.start },
    facing: 1, moving: false, invulnerableIn: 0,
  };
  markExploredAroundPlayer();
  updateCamera(true);
}

function startCampaign() {
  game.score = 0;
  game.hearts = PLAYER_HEARTS;
  game.campaignTime = 0;
  game.campaignSteps = 0;
  startGarden(0, baseSeed);
  game.state = "play";
  say("Find 3 ember keys. The EXIT beacon marks the sealed gate.", 4.5);
}

function markExploredAroundPlayer() {
  const radius = 2.7;
  const pc = game.player.cell;
  for (let y = Math.max(0, pc.y - 3); y <= Math.min(game.maze.rows - 1, pc.y + 3); y++) {
    for (let x = Math.max(0, pc.x - 3); x <= Math.min(game.maze.cols - 1, pc.x + 3); x++) {
      if (Math.hypot(x + 0.5 - game.player.x, y + 0.5 - game.player.y) <= radius) {
        game.explored[cellIndex(game.maze, x, y)] = 1;
      }
    }
  }
}

function updateCamera(snap = false) {
  const view = LAYOUT.mazeView;
  const fit = Math.min(view.w / game.maze.cols, view.h / game.maze.rows);
  const tile = fit >= 38 ? Math.floor(fit) : 38;
  game.view.tile = tile;
  const mazeW = game.maze.cols * tile;
  const mazeH = game.maze.rows * tile;
  let originX, originY;
  if (mazeW <= view.w) originX = view.x + (view.w - mazeW) / 2;
  else {
    originX = view.x + view.w / 2 - game.player.x * tile;
    originX = Math.min(view.x, Math.max(view.x + view.w - mazeW, originX));
  }
  if (mazeH <= view.h) originY = view.y + (view.h - mazeH) / 2;
  else {
    originY = view.y + view.h / 2 - game.player.y * tile;
    originY = Math.min(view.y, Math.max(view.y + view.h - mazeH, originY));
  }
  if (snap || game.view.originX === 0) {
    game.view.originX = originX;
    game.view.originY = originY;
  } else {
    game.view.originX += (originX - game.view.originX) * 0.16;
    game.view.originY += (originY - game.view.originY) * 0.16;
  }
}

/** Wall rectangles (in cell units) around a cell, for circle collision. */
function wallRectsNear(cx, cy) {
  const thick = 0.30;
  const rects = [];
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (x < 0 || y < 0 || x >= game.maze.cols || y >= game.maze.rows) continue;
      if (hasWall(game.maze, x, y, WALL.N)) rects.push({ x, y: y - thick / 2, w: 1, h: thick });
      if (hasWall(game.maze, x, y, WALL.W)) rects.push({ x: x - thick / 2, y, w: thick, h: 1 });
      if (y === game.maze.rows - 1 && hasWall(game.maze, x, y, WALL.S)) {
        rects.push({ x, y: y + 1 - thick / 2, w: 1, h: thick });
      }
      if (x === game.maze.cols - 1 && hasWall(game.maze, x, y, WALL.E)) {
        rects.push({ x: x + 1 - thick / 2, y, w: thick, h: 1 });
      }
    }
  }
  return rects;
}

function movePlayer(dx, dy, dt, dashing) {
  const speed = (dashing ? 8.0 : 4.35) * lanternSpeedFactor(game.lantern);
  const radius = 0.30;
  const player = game.player;
  // Axis-separated movement with circle-vs-wall-rect clamping: sliding
  // along stone feels right and never tunnels at dash speed.
  for (const axis of ["x", "y"]) {
    const delta = (axis === "x" ? dx : dy) * speed * dt;
    if (delta === 0) continue;
    player[axis] += delta;
    const cell = { x: Math.floor(player.x), y: Math.floor(player.y) };
    for (const rect of wallRectsNear(cell.x, cell.y)) {
      const nearX = Math.max(rect.x, Math.min(player.x, rect.x + rect.w));
      const nearY = Math.max(rect.y, Math.min(player.y, rect.y + rect.h));
      const distX = player.x - nearX, distY = player.y - nearY;
      if (distX * distX + distY * distY >= radius * radius) continue;
      if (axis === "x") {
        player.x = delta > 0 ? rect.x - radius : rect.x + rect.w + radius;
      } else {
        player.y = delta > 0 ? rect.y - radius : rect.y + rect.h + radius;
      }
    }
  }
  player.x = Math.max(radius, Math.min(game.maze.cols - radius, player.x));
  player.y = Math.max(radius, Math.min(game.maze.rows - radius, player.y));
  if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
  player.moving = dx !== 0 || dy !== 0;

  const newCell = { x: Math.floor(player.x), y: Math.floor(player.y) };
  if (newCell.x !== player.cell.x || newCell.y !== player.cell.y) {
    player.cell = newCell;
    game.steps++;
    sfx.step(audio);
    markExploredAroundPlayer();
  }
}

function distanceToCellCentre(cell) {
  return Math.hypot(game.player.x - (cell.x + 0.5), game.player.y - (cell.y + 0.5));
}

function collectPickups(time) {
  const playerPx = cellToPx(game, game.player.x, game.player.y);
  game.embersLeft = game.embersLeft.filter((ember) => {
    if (distanceToCellCentre(ember) > 0.55) return true;
    game.score += SCORE.ember;
    refillOil(game.lantern, 2);
    sfx.ember(audio);
    burst(particles, playerPx.x, playerPx.y, { count: 10, colour: "#ffb84d", speed: 90, life: 0.5 });
    return false;
  });
  game.flasksLeft = game.flasksLeft.filter((flask) => {
    if (distanceToCellCentre(flask) > 0.58) return true;
    game.score += SCORE.flask;
    refillOil(game.lantern, OIL_FLASK_REFILL);
    sfx.flask(audio);
    say(`Lantern oil +${OIL_FLASK_REFILL}. The light breathes again.`);
    burst(particles, playerPx.x, playerPx.y, { count: 14, colour: "#7fd4ff", speed: 100, life: 0.6 });
    return false;
  });
  game.keysLeft = game.keysLeft.filter((key) => {
    if (distanceToCellCentre(key) > 0.6) return true;
    game.keysHeld++;
    game.score += SCORE.key;
    sfx.key(audio);
    burst(particles, playerPx.x, playerPx.y - 10, { count: 30, colour: "#ffbe3d", speed: 160, life: 0.9 });
    if (game.keysHeld >= KEYS_PER_GATE) {
      game.gateOpen = true;
      sfx.gateOpens(audio);
      const gatePx = cellToPx(game, game.contents.gate.x + 0.5, game.contents.gate.y + 0.5);
      gateFanfare(particles, gatePx.x, gatePx.y);
      say("All 3 ember keys! The EXIT gate is OPEN — run for the beacon!", 5);
    } else {
      say(`Ember key ${game.keysHeld}/${KEYS_PER_GATE}. ${KEYS_PER_GATE - game.keysHeld} still glint in the dark.`, 4);
    }
    return false;
  });
  for (const brazier of game.contents.braziers) {
    if (distanceToCellCentre(brazier) > 0.72) continue;
    const id = cellIndex(game.maze, brazier.x, brazier.y);
    const isNewCheckpoint = game.checkpoint.x !== brazier.x || game.checkpoint.y !== brazier.y;
    game.checkpoint = { ...brazier };
    if (!game.litBraziers.has(id)) {
      game.litBraziers.add(id);
      game.score += SCORE.brazier;
      refillOil(game.lantern, OIL_BRAZIER_REFILL);
      sfx.brazier(audio);
      say(`Brazier lit — checkpoint set, lantern oil +${OIL_BRAZIER_REFILL}.`, 4);
      burst(particles, playerPx.x, playerPx.y - 14, { count: 20, colour: "#ff8a2a", speed: 120, life: 0.8 });
    } else if (isNewCheckpoint) {
      say("Checkpoint moved to this brazier.", 2.4);
    }
  }
  void time;
}

function onWardenCatch(warden) {
  game.hearts--;
  game.catchFlash = 1;
  sfx.caught(audio);
  const playerPx = cellToPx(game, game.player.x, game.player.y);
  stoneShards(particles, playerPx.x, playerPx.y);
  stunWarden(warden);
  game.clickPath = [];
  if (game.hearts <= 0) {
    game.state = "gameOver";
    sfx.gameOver(audio);
    return;
  }
  game.player.x = game.checkpoint.x + 0.5;
  game.player.y = game.checkpoint.y + 0.5;
  game.player.cell = { ...game.checkpoint };
  game.player.invulnerableIn = 2.2;
  refillOil(game.lantern, 18);
  markExploredAroundPlayer();
  updateCamera(true);
  say(`Caught! −1 heart. You wake at the brazier (${game.hearts} heart${game.hearts === 1 ? "" : "s"} left).`, 4.5);
}

function completeGarden() {
  const timeBonus = Math.max(0, Math.round(900 - game.timer * 2));
  game.score += SCORE.gateBase + timeBonus;
  game.campaignTime += game.timer;
  game.campaignSteps += game.steps;
  if (game.levelIndex >= LEVELS.length - 1) {
    game.state = "win";
  } else {
    game.state = "levelComplete";
  }
  sfx.levelComplete(audio);
  const gatePx = cellToPx(game, game.contents.gate.x + 0.5, game.contents.gate.y + 0.5);
  gateFanfare(particles, gatePx.x, gatePx.y);
}

function updatePlay(dt, time) {
  game.timer += dt;
  if (game.player.invulnerableIn > 0) game.player.invulnerableIn -= dt;
  if (game.gateBumpCooldown > 0) game.gateBumpCooldown -= dt;
  if (game.catchFlash > 0) game.catchFlash = Math.max(0, game.catchFlash - dt * 2.2);

  const move = input.moveVector();
  const dashing = input.dashHeld() && (move.dx !== 0 || move.dy !== 0 || game.clickPath.length > 0);
  if (move.dx !== 0 || move.dy !== 0) {
    game.clickPath = [];
    movePlayer(move.dx, move.dy, dt, dashing);
  } else if (game.clickPath.length > 0) {
    const next = game.clickPath[0];
    const dx = next.x + 0.5 - game.player.x;
    const dy = next.y + 0.5 - game.player.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.08) game.clickPath.shift();
    else movePlayer(dx / len, dy / len, dt, dashing);
  } else {
    game.player.moving = false;
  }

  if (game.player.moving) {
    drainOil(game.lantern, game.level, dt, dashing);
    if (dashing && Math.random() < 0.75) {
      const p = cellToPx(game, game.player.x, game.player.y);
      burst(particles, p.x, p.y + 8, { count: 2, colour: "#ffb84d", speed: 36, life: 0.4, size: 2.4 });
    }
    if (lanternIsStarving(game.lantern) && Math.floor(time * 2) !== Math.floor((time - dt) * 2)) {
      say("The lantern is empty — find a blue flask or a brazier!", 2.6);
    }
  } else {
    drainOil(game.lantern, game.level, dt * 0.35, false);
  }

  for (const warden of game.wardens) {
    const wasPatrolling = warden.mode === "patrol";
    const result = updateWarden(warden, game.maze, game.level, game.player, dt, game.rng);
    if (wasPatrolling && warden.mode === "chase" && warden.stunIn <= 0) {
      sfx.wardenSpotsYou(audio);
      say("A stone warden has seen your lantern — RUN or break its line!", 2.8);
    }
    if (result === "caught") { onWardenCatch(warden); return; }
  }

  collectPickups(time);

  const gate = game.contents.gate;
  if (game.player.cell.x === gate.x && game.player.cell.y === gate.y) {
    if (game.gateOpen) { completeGarden(); return; }
    if (game.gateBumpCooldown <= 0) {
      game.gateBumpCooldown = 2.4;
      sfx.gateSealed(audio);
      say(`Sealed. ${KEYS_PER_GATE - game.keysHeld} ember key${KEYS_PER_GATE - game.keysHeld === 1 ? "" : "s"} still missing — follow the gold glints.`, 3.6);
    }
  }
  updateCamera();
}

function buttonAt(buttons, x, y) {
  return buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
}

const input = makeInput(canvas, {
  onAnyKey() { wakeAudio(audio); },
  onPause() {
    if (game.state === "play") game.state = "pause";
    else if (game.state === "pause") game.state = "play";
  },
  onMute() {
    wakeAudio(audio);
    say(toggleMute(audio) ? "Sound muted (M to unmute)." : "Sound on.", 2);
  },
  onRestart() {
    if (game.state === "play" || game.state === "pause" || game.state === "gameOver") {
      game.hearts = PLAYER_HEARTS;
      startGarden(game.levelIndex, baseSeed + game.levelIndex * 101);
      game.state = "play";
      say(`${game.level.name} again. Fresh lantern, fresh map.`, 3);
    }
  },
  onConfirm() {
    wakeAudio(audio);
    if (game.state === "title") startCampaign();
    else if (game.state === "levelComplete") nextGarden();
    else if (game.state === "win") startCampaign();
    else if (game.state === "gameOver") retryGarden();
    else if (game.state === "help") game.state = "title";
    else if (game.state === "pause") game.state = "play";
  },
  onHelp() {
    if (game.state === "title") game.state = "help";
    else if (game.state === "help") game.state = "title";
  },
  onClick(x, y) {
    wakeAudio(audio);
    if (game.state === "title") {
      const button = buttonAt(titleButtons(), x, y);
      if (button?.id === "play") { sfx.click(audio); startCampaign(); }
      if (button?.id === "help") { sfx.click(audio); game.state = "help"; }
      return;
    }
    if (game.state === "help") {
      if (buttonAt([{ id: "back", x: 545, y: 560, w: 190, h: 50 }], x, y)) game.state = "title";
      return;
    }
    if (game.state === "pause") {
      if (buttonAt([{ id: "resume", x: 515, y: 408, w: 250, h: 54 }], x, y)) game.state = "play";
      return;
    }
    if (game.state === "levelComplete") {
      if (buttonAt([panelButton("next", "")], x, y)) nextGarden();
      return;
    }
    if (game.state === "win") {
      if (buttonAt([panelButton("again", "")], x, y)) startCampaign();
      return;
    }
    if (game.state === "gameOver") {
      if (buttonAt([panelButton("retry", "")], x, y)) retryGarden();
      return;
    }
    if (game.state === "play") {
      const cellX = Math.floor((x - game.view.originX) / game.view.tile);
      const cellY = Math.floor((y - game.view.originY) / game.view.tile);
      if (cellX < 0 || cellY < 0 || cellX >= game.maze.cols || cellY >= game.maze.rows) return;
      const path = bfsPath(game.maze, game.player.cell, { x: cellX, y: cellY });
      if (path && path.length > 1) {
        game.clickPath = path.slice(1);
        sfx.click(audio);
      }
    }
  },
});

function nextGarden() {
  game.hearts = Math.min(PLAYER_HEARTS, game.hearts + 1);
  startGarden(game.levelIndex + 1, baseSeed + (game.levelIndex + 1) * 101);
  game.state = "play";
  say(`${game.level.name} — ${game.level.blurb}`, 4.5);
}

function retryGarden() {
  game.hearts = PLAYER_HEARTS;
  startGarden(game.levelIndex, baseSeed + game.levelIndex * 101);
  game.state = "play";
  say(`${game.level.name} again. The wardens remember you.`, 3.4);
}

// ---------- Deterministic screenshot scenes (?shot=cover|title|chase|win) ----------

function exploreUpToDistance(share) {
  const limit = game.contents.longestRoad * share;
  for (let i = 0; i < game.explored.length; i++) {
    if (game.contents.distFromStart[i] <= limit) game.explored[i] = 1;
  }
}

function placePlayerOnRoadToGate(share) {
  const path = bfsPath(game.maze, game.contents.start, game.contents.gate);
  const cell = path[Math.min(path.length - 1, Math.floor(path.length * share))];
  game.player.x = cell.x + 0.5;
  game.player.y = cell.y + 0.5;
  game.player.cell = { ...cell };
  game.player.moving = true;
  markExploredAroundPlayer();
  updateCamera(true);
  return cell;
}

function setupShotScene(name) {
  // Fixed ambient motes so the frame is the same every render.
  const rng = makeRng(4242);
  particles.motes = Array.from({ length: 70 }, () => ({
    x: rng() * LAYOUT.width, y: rng() * LAYOUT.height,
    drift: 8, phase: rng() * Math.PI * 2, size: 1 + rng() * 2.2,
  }));
  if (name === "title") {
    startGarden(1, 7);
    exploreUpToDistance(0.55);
    placePlayerOnRoadToGate(0.4);
    game.state = "title";
  } else if (name === "chase") {
    startGarden(3, 11);
    exploreUpToDistance(0.85);
    const cell = placePlayerOnRoadToGate(0.62);
    game.keysHeld = KEYS_PER_GATE;
    game.keysLeft = [];
    game.gateOpen = true;
    game.hearts = 2;
    game.score = 3260;
    game.timer = 214;
    game.steps = 512;
    game.lantern.oil = 31;
    // Two wardens mid-chase, a breath behind the lantern.
    const behind = bfsPath(game.maze, game.contents.start, cell);
    game.wardens.forEach((warden, i) => {
      const at = behind[Math.max(0, behind.length - 3 - i * 3)];
      warden.x = at.x + 0.5; warden.y = at.y + 0.5;
      warden.cell = { ...at };
      warden.mode = i < 2 ? "chase" : "patrol";
      warden.stride = 1.2 + i;
    });
    game.message = "The gate is OPEN — outrun the wardens, follow the teal beacon!";
    game.state = "play";
  } else if (name === "win") {
    startGarden(4, 19);
    game.explored.fill(1);
    placePlayerOnRoadToGate(0.97);
    game.keysHeld = KEYS_PER_GATE;
    game.keysLeft = [];
    game.gateOpen = true;
    game.hearts = 2;
    game.score = 8940;
    game.timer = 342;
    game.steps = 918;
    game.campaignTime = 1187;
    game.campaignSteps = 3412;
    game.lantern.oil = 47;
    game.state = "win";
  } else { // cover: a mid-run garden that shows the whole game at a glance
    startGarden(1, 7);
    exploreUpToDistance(0.78);
    const coverCell = placePlayerOnRoadToGate(0.55);
    game.keysHeld = 2;
    game.keysLeft = game.keysLeft.slice(2);
    // The last key is charted on the parchment, so its gold diamond shows.
    for (const key of game.keysLeft) game.explored[cellIndex(game.maze, key.x, key.y)] = 1;
    // One warden patrols in lantern light just off the road; the other lurks far.
    const road = bfsPath(game.maze, game.contents.start, game.contents.gate);
    const roadAt = road.indexOf(road.find((c) => c.x === coverCell.x && c.y === coverCell.y));
    game.wardens.forEach((warden, i) => {
      const at = i === 0
        ? road[Math.min(road.length - 1, roadAt + 5)]
        : road[Math.max(0, roadAt - 16)];
      warden.x = at.x + 0.5; warden.y = at.y + 0.5;
      warden.cell = { ...at };
      warden.mode = "patrol";
      warden.stride = 0.8 + i * 2;
      game.explored[cellIndex(game.maze, at.x, at.y)] = 1;
    });
    game.embersLeft = game.embersLeft.slice(6);
    game.score = 1480;
    game.timer = 97;
    game.steps = 231;
    game.hearts = 3;
    game.lantern.oil = 64;
    game.checkpoint = { ...game.contents.braziers[0] };
    game.litBraziers.add(cellIndex(game.maze, game.checkpoint.x, game.checkpoint.y));
    game.message = "Two ember keys turned — one still glints in the dark. Mind the wardens.";
    game.state = "play";
  }
}

// ---------- Frame ----------

function draw(time) {
  ctx.fillStyle = "#070a1c";
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  const mouse = { x: input.mouseX, y: input.mouseY };
  if (game.state === "title") { drawTitleScreen(ctx, game, time, mouse); return; }
  if (game.state === "help") { drawHelpScreen(ctx, game, time, mouse); return; }

  drawTopHud(ctx, game);
  drawGarden(ctx, game, time);
  drawSidePanelFrame(ctx, game);
  drawParchmentMap(ctx, game, LAYOUT.mapRect);
  drawHintBar(ctx, game);
  drawParticles(ctx, particles, time);
  if (game.catchFlash > 0) {
    ctx.fillStyle = `rgba(224,44,32,${game.catchFlash * 0.32})`;
    ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  }
  if (game.state === "pause") drawPauseOverlay(ctx, game, time, mouse);
  if (game.state === "levelComplete") drawLevelComplete(ctx, game, time, mouse);
  if (game.state === "win") drawCampaignWin(ctx, game, time, mouse);
  if (game.state === "gameOver") drawGameOver(ctx, game, time, mouse);
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  const time = now / 1000;
  if (game.message && time > game.messageUntil && !shotMode) game.message = "";
  if (game.state === "play" && !shotMode) updatePlay(dt, time);
  if (!shotMode) updateParticles(particles, dt, time, LAYOUT.width, LAYOUT.height);
  draw(shotMode ? 12.34 : time);
  requestAnimationFrame(frame);
}

if (shotMode) {
  setupShotScene(shotMode);
} else {
  startGarden(0, baseSeed);
  exploreUpToDistance(0.3);
  game.state = "title";
}
requestAnimationFrame(frame);
