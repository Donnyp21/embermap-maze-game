// The parchment map: it inks in only the corridors you have actually
// walked near, so the map filling up IS your progress. Keys, braziers and
// the exit gate are charted once seen; you are the amber dot.

import { WALL, cellIndex, hasWall } from "./maze-gen.js";

export function drawParchmentMap(ctx, game, rect) {
  const { maze, explored, contents } = game;
  // Aged parchment sheet with a burnt, uneven edge.
  ctx.save();
  const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
  grad.addColorStop(0, "#e8d5a8");
  grad.addColorStop(0.55, "#dec491");
  grad.addColorStop(1, "#cdb07c");
  ctx.fillStyle = grad;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.strokeStyle = "#8a6b3a";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(122, 90, 45, 0.45)";
  ctx.lineWidth = 1;
  roundRect(ctx, rect.x + 5, rect.y + 5, rect.w - 10, rect.h - 10, 6);
  ctx.stroke();
  // Tea-stain blotches.
  ctx.fillStyle = "rgba(160, 116, 58, 0.13)";
  for (const [bx, by, br] of [[0.16, 0.2, 34], [0.82, 0.72, 44], [0.6, 0.14, 22], [0.3, 0.86, 28]]) {
    ctx.beginPath();
    ctx.arc(rect.x + bx * rect.w, rect.y + by * rect.h, br, 0, Math.PI * 2);
    ctx.fill();
  }

  const pad = 16;
  const cell = Math.min((rect.w - pad * 2) / maze.cols, (rect.h - pad * 2) / maze.rows);
  const ox = rect.x + (rect.w - cell * maze.cols) / 2;
  const oy = rect.y + (rect.h - cell * maze.rows) / 2;
  const px = (cx) => ox + cx * cell;
  const py = (cy) => oy + cy * cell;

  // Explored corridors inked in; unexplored stone stays blank parchment.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored[cellIndex(maze, x, y)]) continue;
      ctx.fillStyle = "rgba(255, 248, 220, 0.55)";
      ctx.fillRect(px(x), py(y), cell, cell);
    }
  }
  ctx.strokeStyle = "#4c3a20";
  ctx.lineWidth = Math.max(1.6, cell * 0.14);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored[cellIndex(maze, x, y)]) continue;
      if (hasWall(maze, x, y, WALL.N)) { ctx.moveTo(px(x), py(y)); ctx.lineTo(px(x + 1), py(y)); }
      if (hasWall(maze, x, y, WALL.W)) { ctx.moveTo(px(x), py(y)); ctx.lineTo(px(x), py(y + 1)); }
      if (y === maze.rows - 1 && hasWall(maze, x, y, WALL.S)) {
        ctx.moveTo(px(x), py(y + 1)); ctx.lineTo(px(x + 1), py(y + 1));
      }
      if (x === maze.cols - 1 && hasWall(maze, x, y, WALL.E)) {
        ctx.moveTo(px(x + 1), py(y)); ctx.lineTo(px(x + 1), py(y + 1));
      }
    }
  }
  ctx.stroke();

  const charted = (cellPos) => explored[cellIndex(maze, cellPos.x, cellPos.y)];

  // Braziers: little flame dots.
  for (const b of contents.braziers) {
    if (!charted(b)) continue;
    ctx.fillStyle = "#c96a1e";
    ctx.beginPath();
    ctx.arc(px(b.x + 0.5), py(b.y + 0.5), Math.max(2.4, cell * 0.2), 0, Math.PI * 2);
    ctx.fill();
  }
  // Ember keys still waiting: gold diamonds.
  for (const key of game.keysLeft) {
    if (!charted(key)) continue;
    const cx = px(key.x + 0.5), cy = py(key.y + 0.5), r = Math.max(3.4, cell * 0.3);
    ctx.fillStyle = "#d99a16";
    ctx.strokeStyle = "#7a5410";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // The exit gate is always charted — its beacon can be seen from anywhere.
  {
    const cx = px(contents.gate.x + 0.5), cy = py(contents.gate.y + 0.5);
    const r = Math.max(11, cell * 0.62);
    ctx.fillStyle = game.gateOpen ? "#1d9e7a" : "#b3372e";
    ctx.strokeStyle = "#3d2c12";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff6dd";
    ctx.font = `bold ${Math.max(9.5, r * 0.82)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("EXIT", cx, cy + 0.5);
  }
  // Wardens you have charted: slate dots with red hearts.
  for (const w of game.wardens) {
    if (!charted(w.cell)) continue;
    ctx.fillStyle = "#46545c";
    ctx.beginPath();
    ctx.arc(px(w.x), py(w.y), Math.max(2.6, cell * 0.24), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e04434";
    ctx.beginPath();
    ctx.arc(px(w.x), py(w.y), Math.max(1.2, cell * 0.1), 0, Math.PI * 2);
    ctx.fill();
  }
  // You: the amber lantern dot, ringed so it reads at a glance.
  {
    const cx = px(game.player.x), cy = py(game.player.y);
    ctx.strokeStyle = "#8a5410";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(5, cell * 0.42), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ff9d2e";
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(3.2, cell * 0.27), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff2cf";
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.4, cell * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** How much of the garden is inked in, 0..1 — shown as "charted %". */
export function chartedShare(game) {
  let seen = 0;
  for (let i = 0; i < game.explored.length; i++) if (game.explored[i]) seen++;
  return seen / game.explored.length;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
