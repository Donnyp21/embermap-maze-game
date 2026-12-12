// The HUD: a top bar that times and counts the run (timer, steps, score,
// keys, hearts, lantern oil), and the side panel that frames the parchment
// map with the objective and a legend.

import { KEYS_PER_GATE } from "./levels.js";
import { OIL_MAX } from "./lantern.js";
import { chartedShare, roundRect } from "./minimap.js";

export const LAYOUT = {
  width: 1280, height: 720,
  hudBar: { x: 0, y: 0, w: 1280, h: 62 },
  mazeView: { x: 14, y: 74, w: 884, h: 578 },
  sidePanel: { x: 912, y: 74, w: 354, h: 578 },
  mapRect: { x: 928, y: 132, w: 322, h: 286 },
  hintBar: { x: 0, y: 662, w: 1280, h: 58 },
};

export function formatTime(seconds) {
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function drawHeart(ctx, cx, cy, size, filled) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 20, size / 20);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-11, -3, -6, -11, 0, -5);
  ctx.bezierCurveTo(6, -11, 11, -3, 0, 7);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = "#e04434";
    ctx.shadowColor = "rgba(224,68,52,0.7)";
    ctx.shadowBlur = 7;
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.arc(-3.4, -4.6, 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(190,170,190,0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawKeyIcon(ctx, cx, cy, size, held) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.6);
  const colour = held ? "#ffbe3d" : "rgba(190,175,150,0.4)";
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = Math.max(2, size * 0.14);
  if (held) { ctx.shadowColor = "rgba(255,190,61,0.85)"; ctx.shadowBlur = 9; }
  ctx.beginPath();
  ctx.arc(-size * 0.28, 0, size * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.02, 0);
  ctx.lineTo(size * 0.52, 0);
  ctx.stroke();
  ctx.fillRect(size * 0.3, 0, size * 0.11, size * 0.3);
  ctx.fillRect(size * 0.46, 0, size * 0.11, size * 0.38);
  ctx.restore();
}

function statBlock(ctx, x, label, value, colour = "#f4e9cf") {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#9d94c8";
  ctx.font = "bold 12px Georgia, serif";
  ctx.fillText(label, x, 24);
  ctx.fillStyle = colour;
  ctx.font = "bold 27px Georgia, serif";
  ctx.fillText(value, x, 52);
  return ctx.measureText(value).width;
}

export function drawTopHud(ctx, game) {
  const { hudBar } = LAYOUT;
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, hudBar.h);
  grad.addColorStop(0, "#171d42");
  grad.addColorStop(1, "#10142f");
  ctx.fillStyle = grad;
  ctx.fillRect(hudBar.x, hudBar.y, hudBar.w, hudBar.h);
  ctx.fillStyle = "#ffb84d";
  ctx.fillRect(0, hudBar.h - 2, hudBar.w, 2);

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd27a";
  ctx.font = "bold 25px Georgia, serif";
  ctx.fillText("EMBERMAP", 18, 30);
  ctx.fillStyle = "#b9b1dd";
  ctx.font = "italic 15px Georgia, serif";
  ctx.fillText(game.level.name, 18, 52);

  statBlock(ctx, 252, "TIME", formatTime(game.timer));
  statBlock(ctx, 372, "STEPS", String(game.steps));
  statBlock(ctx, 486, "SCORE", String(game.score), "#ffd27a");

  // Ember keys held, as three key icons.
  ctx.fillStyle = "#9d94c8";
  ctx.font = "bold 12px Georgia, serif";
  ctx.fillText("EMBER KEYS", 640, 24);
  for (let i = 0; i < KEYS_PER_GATE; i++) {
    drawKeyIcon(ctx, 662 + i * 40, 42, 26, i < game.keysHeld);
  }
  ctx.fillStyle = game.gateOpen ? "#7fe7d2" : "#f4e9cf";
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText(`${game.keysHeld}/${KEYS_PER_GATE}`, 786, 50);

  // Hearts.
  ctx.fillStyle = "#9d94c8";
  ctx.font = "bold 12px Georgia, serif";
  ctx.fillText("HEARTS", 856, 24);
  for (let i = 0; i < 3; i++) {
    drawHeart(ctx, 872 + i * 34, 42, 26, i < game.hearts);
  }

  // Lantern oil meter: the run's second clock.
  const oilX = 1006, oilW = 248;
  ctx.fillStyle = "#9d94c8";
  ctx.font = "bold 12px Georgia, serif";
  ctx.fillText("LANTERN OIL", oilX, 24);
  ctx.fillStyle = "#0a0d24";
  roundRect(ctx, oilX, 32, oilW, 18, 9);
  ctx.fill();
  const share = game.lantern.oil / OIL_MAX;
  const oilGrad = ctx.createLinearGradient(oilX, 0, oilX + oilW, 0);
  oilGrad.addColorStop(0, share < 0.22 ? "#e04434" : "#ff8a2a");
  oilGrad.addColorStop(1, share < 0.22 ? "#ff7a4d" : "#ffd27a");
  ctx.fillStyle = oilGrad;
  if (share > 0.005) {
    roundRect(ctx, oilX + 2, 34, Math.max(10, (oilW - 4) * share), 14, 7);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(255,210,122,0.65)";
  ctx.lineWidth = 1.4;
  roundRect(ctx, oilX, 32, oilW, 18, 9);
  ctx.stroke();
  ctx.fillStyle = "#fff3d6";
  ctx.font = "bold 14px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(`${Math.ceil(game.lantern.oil)}%`, oilX + oilW / 2, 46);
  ctx.restore();
}

export function drawSidePanelFrame(ctx, game) {
  const p = LAYOUT.sidePanel;
  ctx.save();
  ctx.fillStyle = "#121736";
  roundRect(ctx, p.x, p.y, p.w, p.h, 10);
  ctx.fill();
  ctx.strokeStyle = "#2c3568";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd27a";
  ctx.font = "bold 21px Georgia, serif";
  ctx.fillText("PARCHMENT MAP", p.x + p.w / 2, p.y + 30);
  ctx.fillStyle = "#b9b1dd";
  ctx.font = "italic 14.5px Georgia, serif";
  const pct = Math.round(chartedShare(game) * 100);
  ctx.fillText(`charted ${pct}% — the map fills as you walk`, p.x + p.w / 2, p.y + 52);

  // Objective line under the map.
  const objY = LAYOUT.mapRect.y + LAYOUT.mapRect.h + 34;
  ctx.fillStyle = game.gateOpen ? "#7fe7d2" : "#f4e9cf";
  const objective = game.gateOpen
    ? "The gate is OPEN — run for the beacon!"
    : `Find ${KEYS_PER_GATE - game.keysHeld} more ember key${KEYS_PER_GATE - game.keysHeld === 1 ? "" : "s"} to unseal the EXIT`;
  let objectiveSize = 19;
  ctx.font = `bold ${objectiveSize}px Georgia, serif`;
  while (ctx.measureText(objective).width > p.w - 24 && objectiveSize > 13) {
    objectiveSize -= 1;
    ctx.font = `bold ${objectiveSize}px Georgia, serif`;
  }
  ctx.fillText(objective, p.x + p.w / 2, objY);

  // Legend.
  const legend = [
    ["#ff9d2e", "you, the lantern-bearer"],
    ["#d99a16", "ember key (dead ends)"],
    ["#b3372e", "EXIT gate — sealed / open"],
    ["#46545c", "stone warden — do not touch"],
    ["#c96a1e", "brazier — checkpoint + oil"],
  ];
  ctx.textAlign = "left";
  ctx.font = "16px Georgia, serif";
  legend.forEach(([colour, text], i) => {
    const y = objY + 34 + i * 27;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(p.x + 42, y - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(244,233,207,0.5)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#d9d2f2";
    ctx.fillText(text, p.x + 60, y);
  });
  ctx.restore();
}

export function drawHintBar(ctx, game) {
  const bar = LAYOUT.hintBar;
  ctx.save();
  ctx.fillStyle = "#0d1129";
  ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
  ctx.fillStyle = "#ffb84d";
  ctx.fillRect(0, bar.y, bar.w, 2);
  ctx.textAlign = "center";
  ctx.fillStyle = "#c9c2e8";
  ctx.font = "17px Georgia, serif";
  const hints = game && game.message
    ? game.message
    : "WASD / arrows walk   ·   SHIFT dash (burns oil)   ·   CLICK a corridor to pathfind there   ·   P pause   ·   M mute   ·   R restart garden";
  ctx.fillStyle = game && game.message ? "#ffd27a" : "#c9c2e8";
  if (game && game.message) ctx.font = "bold 19px Georgia, serif";
  ctx.fillText(hints, bar.x + bar.w / 2, bar.y + 37);
  ctx.restore();
}
