// Rendering EMBERMAP: teal stone walls on indigo night floors, a lantern
// that punches a warm hole in the darkness, a gate beacon you can always
// find, and the title / help / results screens. Canvas 2D, no image assets —
// every sprite below is drawn from shapes.

import { WALL, cellIndex, hasWall } from "./maze-gen.js";
import { KEYS_PER_GATE, LEVELS } from "./levels.js";
import { lanternRadiusPx } from "./lantern.js";
import { LAYOUT, drawHeart, drawKeyIcon, formatTime } from "./hud.js";
import { roundRect } from "./minimap.js";

/** Deterministic per-cell hash for stone shading and floor speckles. */
function hash2(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function cellToPx(game, cx, cy) {
  return {
    x: game.view.originX + cx * game.view.tile,
    y: game.view.originY + cy * game.view.tile,
  };
}

function visibleCellRange(game) {
  const v = LAYOUT.mazeView, t = game.view.tile;
  const x0 = Math.max(0, Math.floor((v.x - game.view.originX) / t) - 1);
  const y0 = Math.max(0, Math.floor((v.y - game.view.originY) / t) - 1);
  const x1 = Math.min(game.maze.cols - 1, Math.ceil((v.x + v.w - game.view.originX) / t) + 1);
  const y1 = Math.min(game.maze.rows - 1, Math.ceil((v.y + v.h - game.view.originY) / t) + 1);
  return { x0, y0, x1, y1 };
}

export function drawGarden(ctx, game, time) {
  const v = LAYOUT.mazeView;
  ctx.save();
  roundRect(ctx, v.x, v.y, v.w, v.h, 10);
  ctx.clip();
  ctx.fillStyle = "#0a0e2a";
  ctx.fillRect(v.x, v.y, v.w, v.h);
  drawFloor(ctx, game);
  drawClickPath(ctx, game, time);
  drawPickups(ctx, game, time);
  drawBraziers(ctx, game, time);
  drawGate(ctx, game, time);
  drawWalls(ctx, game);
  for (const warden of game.wardens) drawWarden(ctx, game, warden, time);
  drawLanternBearer(ctx, game, time);
  drawDarkness(ctx, game);
  drawGateBeacon(ctx, game, time);
  drawPickupGlints(ctx, game, time);
  ctx.restore();

  // Frame around the garden view.
  ctx.strokeStyle = "#2c3568";
  ctx.lineWidth = 2;
  roundRect(ctx, v.x, v.y, v.w, v.h, 10);
  ctx.stroke();
}

function drawFloor(ctx, game) {
  const t = game.view.tile;
  const { x0, y0, x1, y1 } = visibleCellRange(game);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = cellToPx(game, x, y);
      const explored = game.explored[cellIndex(game.maze, x, y)];
      ctx.fillStyle = (x + y) % 2 === 0 ? "#1b2150" : "#171c44";
      if (explored) ctx.fillStyle = (x + y) % 2 === 0 ? "#232a5e" : "#1e2554";
      ctx.fillRect(p.x, p.y, t + 1, t + 1);
      // Worn stone speckles and the odd teal moss patch.
      const h = hash2(x, y, 3);
      ctx.fillStyle = "rgba(140,160,220,0.16)";
      ctx.beginPath();
      ctx.arc(p.x + t * (0.2 + h * 0.6), p.y + t * (0.25 + hash2(x, y, 4) * 0.5), t * 0.045, 0, Math.PI * 2);
      ctx.fill();
      if (h > 0.82) {
        ctx.fillStyle = "rgba(64, 180, 150, 0.20)";
        ctx.beginPath();
        ctx.ellipse(p.x + t * 0.7, p.y + t * 0.78, t * 0.2, t * 0.11, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawWalls(ctx, game) {
  const t = game.view.tile;
  const thick = Math.max(7, t * 0.30);
  const { x0, y0, x1, y1 } = visibleCellRange(game);
  const segments = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = cellToPx(game, x, y);
      if (hasWall(game.maze, x, y, WALL.N)) segments.push({ x: p.x, y: p.y - thick / 2, w: t, h: thick, cx: x, cy: y, horiz: true });
      if (hasWall(game.maze, x, y, WALL.W)) segments.push({ x: p.x - thick / 2, y: p.y, w: thick, h: t, cx: x, cy: y, horiz: false });
      if (y === game.maze.rows - 1 && hasWall(game.maze, x, y, WALL.S)) {
        segments.push({ x: p.x, y: p.y + t - thick / 2, w: t, h: thick, cx: x, cy: y + 1, horiz: true });
      }
      if (x === game.maze.cols - 1 && hasWall(game.maze, x, y, WALL.E)) {
        segments.push({ x: p.x + t - thick / 2, y: p.y, w: thick, h: t, cx: x + 1, cy: y, horiz: false });
      }
    }
  }
  // Drop shadow first, so walls sit above the floor.
  ctx.fillStyle = "rgba(2,4,16,0.55)";
  for (const s of segments) ctx.fillRect(s.x + 3, s.y + 5, s.w, s.h);
  for (const s of segments) {
    const shade = hash2(s.cx, s.cy, s.horiz ? 11 : 12);
    const body = shade > 0.66 ? "#1f6f6a" : shade > 0.33 ? "#1a605e" : "#15524f";
    ctx.fillStyle = body;
    ctx.fillRect(s.x, s.y, s.w, s.h);
    // Sunlit top face of the stone.
    ctx.fillStyle = shade > 0.5 ? "#2e8f83" : "#278276";
    if (s.horiz) ctx.fillRect(s.x, s.y, s.w, s.h * 0.42);
    else ctx.fillRect(s.x, s.y, s.w * 0.42, s.h);
    // Brick seam.
    ctx.fillStyle = "rgba(6,30,30,0.5)";
    if (s.horiz) ctx.fillRect(s.x + s.w * (0.3 + shade * 0.4), s.y, 2, s.h);
    else ctx.fillRect(s.x, s.y + s.h * (0.3 + shade * 0.4), s.w, 2);
    // Moss creeping over old stone.
    if (shade > 0.78) {
      ctx.fillStyle = "rgba(92, 200, 140, 0.5)";
      ctx.beginPath();
      ctx.ellipse(s.x + s.w / 2, s.y + s.h / 2, Math.max(4, s.w * 0.16), Math.max(3, s.h * 0.3), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Corner posts where wall ends meet.
  ctx.fillStyle = "#237a70";
  for (let gy = y0; gy <= y1 + 1; gy++) {
    for (let gx = x0; gx <= x1 + 1; gx++) {
      const p = cellToPx(game, gx, gy);
      ctx.beginPath();
      ctx.arc(p.x, p.y, thick * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#31998a";
      ctx.beginPath();
      ctx.arc(p.x - thick * 0.14, p.y - thick * 0.16, thick * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#237a70";
    }
  }
}

function drawClickPath(ctx, game, time) {
  if (!game.clickPath || game.clickPath.length === 0) return;
  ctx.save();
  game.clickPath.forEach((cell, i) => {
    const p = cellToPx(game, cell.x + 0.5, cell.y + 0.5);
    const pulse = 0.55 + 0.45 * Math.sin(time * 6 - i * 0.7);
    ctx.globalAlpha = 0.35 + pulse * 0.5;
    ctx.fillStyle = "#ffd27a";
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2.6, game.view.tile * 0.09), 0, Math.PI * 2);
    ctx.fill();
  });
  const goal = game.clickPath[game.clickPath.length - 1];
  const gp = cellToPx(game, goal.x + 0.5, goal.y + 0.5);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = "#ffd27a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(gp.x, gp.y, game.view.tile * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function glowDot(ctx, x, y, radius, colour, alpha = 0.55) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, colour);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPickups(ctx, game, time) {
  const t = game.view.tile;
  for (const ember of game.embersLeft) {
    const p = cellToPx(game, ember.x + 0.5, ember.y + 0.5);
    const bob = Math.sin(time * 2.6 + ember.x * 1.7 + ember.y) * t * 0.05;
    glowDot(ctx, p.x, p.y + bob, t * 0.42, "rgba(255,150,50,0.8)", 0.5);
    ctx.fillStyle = "#ffb84d";
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, Math.max(3, t * 0.11), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff3d6";
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, Math.max(1.4, t * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const flask of game.flasksLeft) {
    const p = cellToPx(game, flask.x + 0.5, flask.y + 0.5);
    const bob = Math.sin(time * 2 + flask.x) * t * 0.04;
    glowDot(ctx, p.x, p.y + bob, t * 0.4, "rgba(90,200,255,0.75)", 0.45);
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.fillStyle = "#3fa7d6";
    roundRect(ctx, -t * 0.13, -t * 0.1, t * 0.26, t * 0.34, t * 0.09);
    ctx.fill();
    ctx.fillStyle = "#bdeaff";
    ctx.fillRect(-t * 0.13, t * 0.08, t * 0.26, t * 0.07);
    ctx.fillStyle = "#8a5a2b";
    ctx.fillRect(-t * 0.07, -t * 0.24, t * 0.14, t * 0.15);
    ctx.restore();
  }
  for (const key of game.keysLeft) drawEmberKey(ctx, game, key, time);
}

export function drawEmberKey(ctx, game, key, time) {
  const t = game.view.tile;
  const p = cellToPx(game, key.x + 0.5, key.y + 0.5);
  const bob = Math.sin(time * 2.2 + key.x * 2.1) * t * 0.07;
  glowDot(ctx, p.x, p.y + bob, t * 0.85, "rgba(255,190,61,0.9)", 0.65);
  drawKeyIcon(ctx, p.x, p.y + bob, t * 0.72, true);
}

function drawBraziers(ctx, game, time) {
  const t = game.view.tile;
  for (const b of game.contents.braziers) {
    const p = cellToPx(game, b.x + 0.5, b.y + 0.5);
    const lit = game.checkpoint.x === b.x && game.checkpoint.y === b.y;
    glowDot(ctx, p.x, p.y - t * 0.1, t * (lit ? 1.05 : 0.7), "rgba(255,140,40,0.85)", lit ? 0.6 : 0.4);
    ctx.fillStyle = "#3c4652";
    ctx.beginPath();
    ctx.moveTo(p.x - t * 0.3, p.y + t * 0.08);
    ctx.lineTo(p.x + t * 0.3, p.y + t * 0.08);
    ctx.lineTo(p.x + t * 0.16, p.y + t * 0.3);
    ctx.lineTo(p.x - t * 0.16, p.y + t * 0.3);
    ctx.closePath();
    ctx.fill();
    // Flame: two nested teardrops, flickering.
    const flick = Math.sin(time * 11 + b.x * 3 + b.y) * 0.12;
    for (const [scale, colour] of [[1, "#ff8a2a"], [0.62, "#ffc44d"], [0.34, "#fff3d6"]]) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      const fh = t * 0.52 * scale * (1 + flick);
      const fw = t * 0.2 * scale;
      ctx.moveTo(p.x - fw, p.y + t * 0.08);
      ctx.quadraticCurveTo(p.x - fw, p.y - fh * 0.5, p.x + flick * t * 0.3, p.y - fh);
      ctx.quadraticCurveTo(p.x + fw, p.y - fh * 0.5, p.x + fw, p.y + t * 0.08);
      ctx.closePath();
      ctx.fill();
    }
    void lit; // the CHECKPOINT plate is drawn after darkness, in drawPickupGlints
  }
}

function drawGate(ctx, game, time) {
  const t = game.view.tile;
  const gate = game.contents.gate;
  const p = cellToPx(game, gate.x + 0.5, gate.y + 0.5);
  const w = t * 0.92, h = t * 1.06;
  // Stone pillars and arch.
  ctx.fillStyle = "#15524f";
  ctx.fillRect(p.x - w / 2, p.y - h / 2, t * 0.2, h);
  ctx.fillRect(p.x + w / 2 - t * 0.2, p.y - h / 2, t * 0.2, h);
  ctx.fillStyle = "#237a70";
  ctx.fillRect(p.x - w / 2, p.y - h / 2, t * 0.2, t * 0.14);
  ctx.fillRect(p.x + w / 2 - t * 0.2, p.y - h / 2, t * 0.2, t * 0.14);
  ctx.beginPath();
  ctx.arc(p.x, p.y - h / 2 + t * 0.1, w / 2, Math.PI, 0);
  ctx.lineWidth = t * 0.18;
  ctx.strokeStyle = "#1a605e";
  ctx.stroke();
  if (game.gateOpen) {
    // Open portal: swirling teal light you walk into.
    const grad = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, w * 0.62);
    grad.addColorStop(0, "rgba(220,255,244,0.98)");
    grad.addColorStop(0.45, "rgba(127,231,210,0.9)");
    grad.addColorStop(1, "rgba(29,158,122,0.15)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w * 0.34, h * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const r = w * (0.14 + i * 0.09);
      const a0 = time * (1.6 + i * 0.5) + i * 2.1;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 1.35, 0, a0, a0 + 2.2);
      ctx.stroke();
    }
  } else {
    // Sealed: iron bars, and one keyhole socket per ember key.
    ctx.fillStyle = "rgba(8,10,30,0.88)";
    ctx.fillRect(p.x - w / 2 + t * 0.2, p.y - h / 2 + t * 0.12, w - t * 0.4, h - t * 0.12);
    ctx.strokeStyle = "#8d99ad";
    ctx.lineWidth = Math.max(2.4, t * 0.07);
    for (let i = 0; i < 4; i++) {
      const bx = p.x - w * 0.3 + i * w * 0.2;
      ctx.beginPath();
      ctx.moveTo(bx, p.y - h / 2 + t * 0.12);
      ctx.lineTo(bx, p.y + h / 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2 + t * 0.2, p.y);
    ctx.lineTo(p.x + w / 2 - t * 0.2, p.y);
    ctx.stroke();
    for (let i = 0; i < KEYS_PER_GATE; i++) {
      const sx = p.x + (i - 1) * t * 0.34;
      ctx.fillStyle = i < game.keysHeld ? "#ffbe3d" : "#232a52";
      ctx.strokeStyle = "#ffd27a";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, p.y - t * 0.02, t * 0.13, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
  }
}

/** The beacon: a pillar of light over the gate, visible through darkness,
 *  plus an edge arrow when the gate is off-screen. The exit is never lost. */
function drawGateBeacon(ctx, game, time) {
  if (game.suppressBeacon) return;
  const v = LAYOUT.mazeView;
  const gate = game.contents.gate;
  const p = cellToPx(game, gate.x + 0.5, gate.y + 0.5);
  const colour = game.gateOpen ? "127,231,210" : "255,120,90";
  const pulse = 0.75 + 0.25 * Math.sin(time * 3);
  if (p.x > v.x - 40 && p.x < v.x + v.w + 40 && p.y > v.y - 40 && p.y < v.y + v.h + 40) {
    const beam = ctx.createLinearGradient(0, v.y, 0, p.y);
    beam.addColorStop(0, `rgba(${colour},0)`);
    beam.addColorStop(1, `rgba(${colour},${0.52 * pulse})`);
    ctx.fillStyle = beam;
    const bw = game.view.tile * 0.72;
    ctx.fillRect(p.x - bw / 2, v.y, bw, Math.max(0, p.y - v.y));
    glowDot(ctx, p.x, p.y, game.view.tile * 1.5, `rgba(${colour},0.9)`, 0.5 * pulse);
    // Label plate.
    const label = game.gateOpen ? "EXIT — OPEN!" : `EXIT GATE · ${game.keysHeld}/${KEYS_PER_GATE} KEYS`;
    ctx.font = "bold 17px Georgia, serif";
    const tw = ctx.measureText(label).width + 22;
    const lx = Math.min(Math.max(p.x - tw / 2, v.x + 6), v.x + v.w - tw - 6);
    const ly = Math.max(v.y + 8, p.y - game.view.tile * 1.35);
    ctx.fillStyle = "rgba(10,13,36,0.88)";
    roundRect(ctx, lx, ly, tw, 30, 8);
    ctx.fill();
    ctx.strokeStyle = `rgba(${colour},0.95)`;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = game.gateOpen ? "#a9f2df" : "#ffc9b8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, lx + tw / 2, ly + 16);
    ctx.textBaseline = "alphabetic";
  } else {
    // Off-screen: an arrow on the view edge pointing at the gate.
    const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
    const angle = Math.atan2(p.y - cy, p.x - cx);
    const ex = Math.min(Math.max(cx + Math.cos(angle) * (v.w / 2 - 46), v.x + 40), v.x + v.w - 40);
    const ey = Math.min(Math.max(cy + Math.sin(angle) * (v.h / 2 - 40), v.y + 36), v.y + v.h - 36);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(angle);
    ctx.fillStyle = `rgba(${colour},0.95)`;
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = game.gateOpen ? "#a9f2df" : "#ffc9b8";
    ctx.font = "bold 15px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("EXIT", ex, ey + 30);
  }
}

/** Keys glint through the dark from far away — worth finding, faintly seen.
 *  The lit brazier's CHECKPOINT plate also lives here, above the darkness. */
function drawPickupGlints(ctx, game, time) {
  for (const key of game.keysLeft) {
    const p = cellToPx(game, key.x + 0.5, key.y + 0.5);
    const twinkle = 0.5 + 0.5 * Math.sin(time * 3.4 + key.x * 2.7);
    glowDot(ctx, p.x, p.y, game.view.tile * 0.6, "rgba(255,190,61,0.9)", 0.22 + twinkle * 0.3);
  }
  const t = game.view.tile;
  for (const b of game.contents.braziers) {
    if (game.checkpoint.x !== b.x || game.checkpoint.y !== b.y) continue;
    const p = cellToPx(game, b.x + 0.5, b.y + 0.5);
    ctx.save();
    ctx.font = `bold ${Math.max(11, t * 0.27)}px Georgia, serif`;
    const tw = ctx.measureText("CHECKPOINT").width + 16;
    ctx.fillStyle = "rgba(10,13,36,0.85)";
    roundRect(ctx, p.x - tw / 2, p.y + t * 0.36, tw, Math.max(18, t * 0.42), 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,184,77,0.8)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#ffd27a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CHECKPOINT", p.x, p.y + t * 0.36 + Math.max(18, t * 0.42) / 2 + 1);
    ctx.restore();
  }
}

let darknessCanvas = null;
function drawDarkness(ctx, game) {
  const v = LAYOUT.mazeView;
  if (!darknessCanvas) {
    darknessCanvas = document.createElement("canvas");
    darknessCanvas.width = LAYOUT.width;
    darknessCanvas.height = LAYOUT.height;
  }
  const dctx = darknessCanvas.getContext("2d");
  dctx.clearRect(0, 0, LAYOUT.width, LAYOUT.height);
  dctx.globalCompositeOperation = "source-over";
  dctx.fillStyle = "rgba(4,6,22,0.90)";
  dctx.fillRect(v.x, v.y, v.w, v.h);
  // Charted corridors stay dimly remembered instead of pitch black.
  dctx.globalCompositeOperation = "destination-out";
  const t = game.view.tile;
  const { x0, y0, x1, y1 } = visibleCellRange(game);
  dctx.fillStyle = "rgba(0,0,0,0.66)";
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!game.explored[cellIndex(game.maze, x, y)]) continue;
      const p = cellToPx(game, x, y);
      dctx.fillRect(p.x - 1, p.y - 1, t + 2, t + 2);
    }
  }
  // Braziers hold their own little pools of light.
  for (const b of game.contents.braziers) {
    const p = cellToPx(game, b.x + 0.5, b.y + 0.5);
    const grad = dctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, t * 1.7);
    grad.addColorStop(0, "rgba(0,0,0,0.85)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    dctx.fillStyle = grad;
    dctx.beginPath();
    dctx.arc(p.x, p.y, t * 1.7, 0, Math.PI * 2);
    dctx.fill();
  }
  // The lantern itself.
  const playerPx = cellToPx(game, game.player.x, game.player.y);
  const radius = lanternRadiusPx(game.lantern);
  const grad = dctx.createRadialGradient(playerPx.x, playerPx.y, 0, playerPx.x, playerPx.y, radius);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(0.68, "rgba(0,0,0,0.94)");
  grad.addColorStop(0.9, "rgba(0,0,0,0.45)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  dctx.fillStyle = grad;
  dctx.beginPath();
  dctx.arc(playerPx.x, playerPx.y, radius, 0, Math.PI * 2);
  dctx.fill();
  ctx.drawImage(darknessCanvas, 0, 0);
  // Warm amber wash inside the lantern pool.
  glowDot(ctx, playerPx.x, playerPx.y, radius * 0.92, "rgba(255,166,66,0.85)", 0.20);
}

function drawLanternBearer(ctx, game, time) {
  const t = game.view.tile;
  const p = cellToPx(game, game.player.x, game.player.y);
  const player = game.player;
  const bob = player.moving ? Math.abs(Math.sin(time * 11)) * t * 0.05 : Math.sin(time * 2.4) * t * 0.02;
  ctx.save();
  ctx.translate(p.x, p.y - bob);
  ctx.scale(1.14, 1.14);
  if (player.invulnerableIn > 0 && Math.floor(time * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = "rgba(2,4,16,0.5)";
  ctx.beginPath();
  ctx.ellipse(0, t * 0.34 + bob, t * 0.3, t * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const cloakGrad = ctx.createLinearGradient(0, -t * 0.42, 0, t * 0.36);
  cloakGrad.addColorStop(0, "#7a4fa3");
  cloakGrad.addColorStop(1, "#4b2d73");
  ctx.fillStyle = cloakGrad;
  ctx.beginPath();
  ctx.moveTo(0, -t * 0.44);
  ctx.quadraticCurveTo(t * 0.34, -t * 0.1, t * 0.3, t * 0.34);
  ctx.quadraticCurveTo(0, t * 0.44, -t * 0.3, t * 0.34);
  ctx.quadraticCurveTo(-t * 0.34, -t * 0.1, 0, -t * 0.44);
  ctx.fill();
  ctx.strokeStyle = "#ffd27a";
  ctx.lineWidth = Math.max(1.6, t * 0.045);
  ctx.beginPath();
  ctx.moveTo(-t * 0.3, t * 0.34);
  ctx.quadraticCurveTo(0, t * 0.44, t * 0.3, t * 0.34);
  ctx.stroke();
  // Hood and face in shadow, two bright eyes.
  ctx.fillStyle = "#5d3a8a";
  ctx.beginPath();
  ctx.arc(0, -t * 0.3, t * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1d1430";
  ctx.beginPath();
  ctx.arc(player.facing * t * 0.04, -t * 0.28, t * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe9b0";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(player.facing * t * 0.04 + side * t * 0.07, -t * 0.29, Math.max(1.6, t * 0.032), 0, Math.PI * 2);
    ctx.fill();
  }
  // Scarf.
  ctx.fillStyle = "#e0a33e";
  ctx.fillRect(-t * 0.17, -t * 0.13, t * 0.34, t * 0.1);
  // The lantern, held out toward the facing side, swinging as you walk.
  const swing = player.moving ? Math.sin(time * 11) * 0.18 : Math.sin(time * 2.4) * 0.06;
  const lx = player.facing * t * 0.42;
  const ly = t * 0.02 + Math.abs(swing) * t * 0.1;
  ctx.strokeStyle = "#2c2140";
  ctx.lineWidth = Math.max(2.4, t * 0.08);
  ctx.beginPath();
  ctx.moveTo(player.facing * t * 0.16, -t * 0.04);
  ctx.lineTo(lx, ly - t * 0.16);
  ctx.stroke();
  glowDot(ctx, lx, ly, t * 1.05, "rgba(255,176,66,0.95)", 0.85);
  ctx.fillStyle = "#3a2c14";
  roundRect(ctx, lx - t * 0.13, ly - t * 0.18, t * 0.26, t * 0.36, t * 0.05);
  ctx.fill();
  const flameGrad = ctx.createRadialGradient(lx, ly, 0, lx, ly, t * 0.16);
  flameGrad.addColorStop(0, "#fff6dd");
  flameGrad.addColorStop(0.5, "#ffc44d");
  flameGrad.addColorStop(1, "#ff8a2a");
  ctx.fillStyle = flameGrad;
  roundRect(ctx, lx - t * 0.09, ly - t * 0.13, t * 0.18, t * 0.26, t * 0.04);
  ctx.fill();
  ctx.restore();
}

function drawWarden(ctx, game, warden, time) {
  const t = game.view.tile;
  const p = cellToPx(game, warden.x, warden.y);
  const chasing = warden.mode === "chase" && warden.stunIn <= 0;
  const bob = Math.abs(Math.sin(warden.stride)) * t * 0.045;
  ctx.save();
  ctx.translate(p.x, p.y - bob);
  ctx.scale(1.12, 1.12);
  ctx.fillStyle = "rgba(2,4,16,0.55)";
  ctx.beginPath();
  ctx.ellipse(0, t * 0.4 + bob, t * 0.36, t * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Stone body: a squat golem of stacked blocks.
  const bodyGrad = ctx.createLinearGradient(0, -t * 0.45, 0, t * 0.4);
  bodyGrad.addColorStop(0, "#7d8f96");
  bodyGrad.addColorStop(0.55, "#5b6d75");
  bodyGrad.addColorStop(1, "#42525b");
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, -t * 0.34, -t * 0.18, t * 0.68, t * 0.56, t * 0.14);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,30,36,0.7)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Shoulders.
  ctx.fillStyle = "#687d86";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * t * 0.36, -t * 0.12, t * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Head block with a heavy brow.
  ctx.fillStyle = "#84969e";
  roundRect(ctx, -t * 0.24, -t * 0.52, t * 0.48, t * 0.4, t * 0.09);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#54666f";
  ctx.fillRect(-t * 0.24, -t * 0.52, t * 0.48, t * 0.11);
  // Eyes: amber on patrol, burning red on the chase.
  const eyeColour = chasing ? "#ff3b2e" : "#ffb84d";
  ctx.fillStyle = eyeColour;
  ctx.shadowColor = eyeColour;
  ctx.shadowBlur = chasing ? 14 : 7;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(warden.facing * t * 0.03 + side * t * 0.11, -t * 0.33, Math.max(2.4, t * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  // Mouth slit and cracks.
  ctx.strokeStyle = "rgba(24,34,40,0.85)";
  ctx.lineWidth = Math.max(1.6, t * 0.04);
  ctx.beginPath();
  ctx.moveTo(-t * 0.12, -t * 0.2);
  ctx.lineTo(t * 0.12, -t * 0.2);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-t * 0.2, t * 0.02);
  ctx.lineTo(-t * 0.08, t * 0.16);
  ctx.lineTo(-t * 0.16, t * 0.3);
  ctx.moveTo(t * 0.24, -t * 0.05);
  ctx.lineTo(t * 0.14, t * 0.12);
  ctx.stroke();
  // Moss on one shoulder, and the ember heart in its chest.
  ctx.fillStyle = "rgba(92,200,140,0.65)";
  ctx.beginPath();
  ctx.ellipse(-t * 0.3, -t * 0.24, t * 0.14, t * 0.07, -0.4, 0, Math.PI * 2);
  ctx.fill();
  glowDot(ctx, 0, t * 0.1, t * 0.3, chasing ? "rgba(255,59,46,0.9)" : "rgba(255,150,50,0.8)", 0.7);
  ctx.fillStyle = chasing ? "#ff6a5e" : "#ffb84d";
  ctx.beginPath();
  ctx.arc(0, t * 0.1, Math.max(2.6, t * 0.07), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (chasing) {
    ctx.save();
    ctx.fillStyle = "#ff3b2e";
    ctx.strokeStyle = "#fff3d6";
    ctx.lineWidth = 1.4;
    ctx.font = `bold ${Math.max(20, t * 0.52)}px Georgia, serif`;
    ctx.textAlign = "center";
    const bounce = Math.abs(Math.sin(time * 7)) * 5;
    ctx.strokeText("!", p.x, p.y - t * 0.72 - bounce);
    ctx.fillText("!", p.x, p.y - t * 0.72 - bounce);
    ctx.restore();
  }
  if (warden.stunIn > 0) {
    ctx.save();
    ctx.fillStyle = "#ffd27a";
    ctx.font = `bold ${Math.max(15, t * 0.36)}px Georgia, serif`;
    ctx.textAlign = "center";
    for (let i = 0; i < 3; i++) {
      const a = time * 3.4 + (i * Math.PI * 2) / 3;
      ctx.fillText("✦", p.x + Math.cos(a) * t * 0.34, p.y - t * 0.66 + Math.sin(a) * t * 0.1);
    }
    ctx.restore();
  }
}

// ---------- Screens ----------

export function titleButtons() {
  return [
    { id: "play", label: "▶  PLAY — enter Ember Hollow", x: 440, y: 408, w: 400, h: 56 },
    { id: "help", label: "How to play", x: 520, y: 480, w: 240, h: 46 },
  ];
}

export function panelButton(id, label) {
  return { id, label, x: 490, y: 528, w: 300, h: 54 };
}

function drawButton(ctx, button, mouse, primary = false) {
  const hover = mouse.x >= button.x && mouse.x <= button.x + button.w
    && mouse.y >= button.y && mouse.y <= button.y + button.h;
  ctx.save();
  const grad = ctx.createLinearGradient(0, button.y, 0, button.y + button.h);
  if (primary) {
    grad.addColorStop(0, hover ? "#ffb84d" : "#f59a2e");
    grad.addColorStop(1, hover ? "#f08a1d" : "#d97706");
  } else {
    grad.addColorStop(0, hover ? "#2c3568" : "#1d2450");
    grad.addColorStop(1, hover ? "#232a5c" : "#161c40");
  }
  ctx.fillStyle = grad;
  roundRect(ctx, button.x, button.y, button.w, button.h, 12);
  ctx.fill();
  ctx.strokeStyle = primary ? "#ffe1a8" : "#4a549c";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = primary ? "#2c1a05" : "#e9e2ff";
  ctx.font = `bold ${primary ? 23 : 20}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
  ctx.restore();
}

function drawBackdrop(ctx, game, time, dim = 0.72) {
  ctx.fillStyle = "#070a1c";
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  game.suppressBeacon = true; // no EXIT plate peeking from behind panels
  drawGarden(ctx, game, time);
  game.suppressBeacon = false;
  ctx.fillStyle = `rgba(5,7,24,${dim})`;
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  // Stars and drifting embers fill the night beyond the garden frame.
  for (let i = 0; i < 110; i++) {
    const sx = hash2(i, 7, 21) * LAYOUT.width;
    const sy = hash2(i, 13, 22) * LAYOUT.height;
    const twinkle = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * 1.8 + i * 1.7));
    ctx.globalAlpha = twinkle * 0.75;
    ctx.fillStyle = i % 5 === 0 ? "#ffcf87" : "#cdd6ff";
    ctx.beginPath();
    ctx.arc(sx, sy, i % 7 === 0 ? 2 : 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawTitleScreen(ctx, game, time, mouse) {
  drawBackdrop(ctx, game, time, 0.62);
  ctx.save();
  ctx.textAlign = "center";
  // Lantern glow behind the name.
  glowDot(ctx, 640, 168, 340, "rgba(255,166,66,0.9)", 0.30);
  ctx.fillStyle = "#ffd27a";
  ctx.font = "bold 96px Georgia, serif";
  ctx.shadowColor = "rgba(255,150,40,0.65)";
  ctx.shadowBlur = 34;
  ctx.fillText("EMBERMAP", 640, 196);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#f4e9cf";
  ctx.font = "italic 27px Georgia, serif";
  ctx.fillText("chart the dark, outrun the wardens", 640, 244);
  ctx.fillStyle = "#b9b1dd";
  ctx.font = "20px Georgia, serif";
  ctx.fillText("5 lantern gardens  ·  3 ember keys unseal every gate  ·  a parchment map that fills as you walk", 640, 282);
  ctx.fillText("Stone wardens patrol the dark. Your lantern is always dying. The exit beacon never lies.", 640, 312);

  for (const button of titleButtons()) drawButton(ctx, button, mouse, button.id === "play");

  // The five gardens, named like chapters.
  ctx.font = "bold 16px Georgia, serif";
  ctx.fillStyle = "#9d94c8";
  ctx.fillText("THE FIVE LANTERN GARDENS", 640, 578);
  ctx.font = "17px Georgia, serif";
  LEVELS.forEach((level, i) => {
    const x = 190 + i * 228;
    ctx.fillStyle = "#ffd27a";
    ctx.font = "bold 17px Georgia, serif";
    ctx.fillText(level.name, x, 606);
    ctx.fillStyle = "#b9b1dd";
    ctx.font = "15px Georgia, serif";
    ctx.fillText(`${level.cols}×${level.rows} · ${level.wardens} warden${level.wardens > 1 ? "s" : ""}`, x, 630);
  });
  ctx.fillStyle = "#8f87bd";
  ctx.font = "16px Georgia, serif";
  ctx.fillText("WASD walk · SHIFT dash · CLICK to pathfind · P pause · M mute", 640, 682);
  ctx.restore();
}

export function drawHelpScreen(ctx, game, time, mouse) {
  drawBackdrop(ctx, game, time, 0.8);
  ctx.save();
  const panel = { x: 290, y: 84, w: 700, h: 552 };
  ctx.fillStyle = "rgba(16,20,48,0.97)";
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 16);
  ctx.fill();
  ctx.strokeStyle = "#ffb84d";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd27a";
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText("How to play", 640, panel.y + 58);

  const lines = [
    ["Walk", "WASD or arrow keys. SHIFT dashes — fast, but burns lantern oil."],
    ["Pathfind", "CLICK any corridor and you auto-walk the shortest route there."],
    ["The map", "Your parchment map inks in only where you have walked."],
    ["Ember keys", "3 hide in far dead ends. They glint gold through the dark."],
    ["The gate", "Sealed until all 3 keys turn. Its beacon is always visible."],
    ["Wardens", "Stone golems patrol, then chase on sight. A catch costs a heart"],
    ["", "and sends you back to your last lit brazier. Dash breaks a chase."],
    ["Lantern oil", "Always draining; the light shrinks with it. Blue flasks and"],
    ["", "braziers refill it. Empty means slow and nearly blind."],
    ["Score", "Embers +25, keys +250, and a time bonus at every gate."],
  ];
  ctx.textAlign = "left";
  lines.forEach(([term, text], i) => {
    const y = panel.y + 112 + i * 36;
    ctx.fillStyle = "#ffd27a";
    ctx.font = "bold 19px Georgia, serif";
    ctx.fillText(term, panel.x + 44, y);
    ctx.fillStyle = "#e6defc";
    ctx.font = "19px Georgia, serif";
    ctx.fillText(text, panel.x + 196, y);
  });
  drawButton(ctx, { id: "back", label: "Back", x: 545, y: panel.y + panel.h - 76, w: 190, h: 50 }, mouse, true);
  ctx.restore();
}

function drawStatsPanel(ctx, game, { heading, subheading, rows, button, mouse, time }) {
  drawBackdrop(ctx, game, time, 0.66);
  ctx.save();
  const panel = { x: 390, y: 128, w: 500, h: 470 };
  ctx.fillStyle = "rgba(16,20,48,0.96)";
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 16);
  ctx.fill();
  ctx.strokeStyle = "#ffb84d";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.textAlign = "center";
  glowDot(ctx, 640, panel.y + 66, 190, "rgba(255,166,66,0.9)", 0.35);
  ctx.fillStyle = "#ffd27a";
  let headingSize = 46;
  ctx.font = `bold ${headingSize}px Georgia, serif`;
  while (ctx.measureText(heading).width > panel.w - 48 && headingSize > 24) {
    headingSize -= 2;
    ctx.font = `bold ${headingSize}px Georgia, serif`;
  }
  ctx.fillText(heading, 640, panel.y + 78);
  ctx.fillStyle = "#b9b1dd";
  ctx.font = "italic 19px Georgia, serif";
  ctx.fillText(subheading, 640, panel.y + 112);
  rows.forEach(([label, value], i) => {
    const y = panel.y + 168 + i * 44;
    ctx.textAlign = "left";
    ctx.fillStyle = "#9d94c8";
    ctx.font = "bold 17px Georgia, serif";
    ctx.fillText(label, panel.x + 70, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#f4e9cf";
    ctx.font = "bold 25px Georgia, serif";
    ctx.fillText(value, panel.x + panel.w - 70, y + 2);
    ctx.strokeStyle = "rgba(120,110,190,0.3)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(panel.x + 70, y + 14);
    ctx.lineTo(panel.x + panel.w - 70, y + 14);
    ctx.stroke();
  });
  drawButton(ctx, button, mouse, true);
  ctx.restore();
}

export function drawLevelComplete(ctx, game, time, mouse) {
  const next = LEVELS[game.levelIndex + 1];
  drawStatsPanel(ctx, game, {
    heading: "Gate crossed!",
    subheading: `${game.level.name} is charted — ${next ? `next: ${next.name}` : ""}`,
    rows: [
      ["TIME", formatTime(game.timer)],
      ["STEPS", String(game.steps)],
      ["MAP CHARTED", `${Math.round((game.explored.reduce((a, b) => a + b, 0) / game.explored.length) * 100)}%`],
      ["HEARTS LEFT", "♥".repeat(game.hearts) || "—"],
      ["SCORE", String(game.score)],
    ],
    button: panelButton("next", next ? `Enter ${next.name.split("· ")[1]}  ▶` : "Finish  ▶"),
    mouse, time,
  });
}

export function drawCampaignWin(ctx, game, time, mouse) {
  drawStatsPanel(ctx, game, {
    heading: "The Beacon Deep is yours!",
    subheading: "All 5 lantern gardens charted. The wardens sleep again.",
    rows: [
      ["TOTAL TIME", formatTime(game.campaignTime)],
      ["TOTAL STEPS", String(game.campaignSteps)],
      ["GARDENS", "5 / 5"],
      ["HEARTS LEFT", "♥".repeat(game.hearts) || "—"],
      ["FINAL SCORE", String(game.score)],
    ],
    button: panelButton("again", "Play again  ▶"),
    mouse, time,
  });
}

export function drawGameOver(ctx, game, time, mouse) {
  drawStatsPanel(ctx, game, {
    heading: "The lantern goes out…",
    subheading: `The wardens of ${game.level.name} keep their garden.`,
    rows: [
      ["SURVIVED", formatTime(game.timer)],
      ["STEPS", String(game.steps)],
      ["KEYS FOUND", `${game.keysHeld} / ${KEYS_PER_GATE}`],
      ["MAP CHARTED", `${Math.round((game.explored.reduce((a, b) => a + b, 0) / game.explored.length) * 100)}%`],
      ["SCORE", String(game.score)],
    ],
    button: panelButton("retry", "Try the garden again  ▶"),
    mouse, time,
  });
}

export function drawPauseOverlay(ctx, game, time, mouse) {
  drawBackdrop(ctx, game, time, 0.55);
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd27a";
  ctx.font = "bold 58px Georgia, serif";
  ctx.fillText("Paused", 640, 330);
  ctx.fillStyle = "#e6defc";
  ctx.font = "21px Georgia, serif";
  ctx.fillText("The wardens wait. Press P to keep walking.", 640, 372);
  drawButton(ctx, { id: "resume", label: "Resume  ▶", x: 515, y: 408, w: 250, h: 54 }, mouse, true);
  ctx.restore();
}

export { drawHeart, formatTime };
