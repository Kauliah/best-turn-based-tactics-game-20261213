// render.js — draws the Thornford board: terrain, move/range overlays,
// paths, and a distinct vector silhouette for every unit class.
// Overlays are translucent tints with bright edges, so the ground and
// the units underneath always stay readable.

import {
  BOARD_W, BOARD_H, TILE, BOARD_X, BOARD_Y, COLORS, tileToPx, tileCenter, tileKey,
} from "./config.js";
import { terrainCharAt } from "./terrain.js";
import { classOf } from "./units.js";

const GROUND_FILL = {
  ".": ["#7fae56", "#76a34f"],
  "=": ["#c9b083", "#bfa678"],
  F: ["#4d7d43", "#45713c"],
  H: ["#a8a06a", "#9c945f"],
  R: ["#8d8a7d", "#807d6f"],
  "~": ["#3d7ea6", "#357292"],
  S: ["#9dbb6e", "#92ae64"],
  T: ["#7a6a72", "#6e5f68"],
};

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function drawBoard(ctx, state, ui, time) {
  ctx.save();
  ctx.fillStyle = "#10161f";
  ctx.fillRect(0, 0, 1280, 800);

  // Board frame
  ctx.fillStyle = "#0c1118";
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, BOARD_W * TILE + 16, BOARD_H * TILE + 16, 10);
  ctx.fill();
  ctx.strokeStyle = "#46586b";
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) drawTile(ctx, x, y, time);
  }

  drawOverlays(ctx, state, ui, time);
  drawGrid(ctx);
  drawPathPreview(ctx, ui);

  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) drawUnit(ctx, state, ui, unit, time);

  if (ui.cursor && state.phase === "play") drawCursor(ctx, ui.cursor, time);
  ctx.restore();
}

function drawTile(ctx, x, y, time) {
  const ch = terrainCharAt(x, y);
  const { px, py } = tileToPx(x, y);
  const fills = GROUND_FILL[ch] || GROUND_FILL["."];
  ctx.fillStyle = fills[(x + y) % 2];
  ctx.fillRect(px, py, TILE, TILE);

  const r1 = hash2(x, y);
  const r2 = hash2(x + 40, y + 9);
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, TILE, TILE);
  ctx.clip();

  if (ch === ".") {
    ctx.strokeStyle = "rgba(46,84,34,0.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const gx = px + 8 + hash2(x * 7 + i, y) * (TILE - 16);
      const gy = py + 12 + hash2(x, y * 5 + i) * (TILE - 20);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 8);
      ctx.moveTo(gx + 4, gy);
      ctx.lineTo(gx + 6, gy - 9);
      ctx.stroke();
    }
  } else if (ch === "=") {
    ctx.fillStyle = "rgba(120,96,58,0.5)";
    for (let i = 0; i < 5; i++) {
      const sx = px + 6 + hash2(x + i * 3, y + i) * (TILE - 14);
      const sy = py + 6 + hash2(x + i, y * 3 + i) * (TILE - 14);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 5 + r1 * 4, 3 + r2 * 2, r1 * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(96,74,42,0.65)";
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(px, py + TILE / 2);
    ctx.lineTo(px + TILE, py + TILE / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (ch === "F") {
    drawPine(ctx, px + 18 + r1 * 8, py + 40, 1.05);
    drawPine(ctx, px + 42 - r2 * 6, py + 34, 0.85);
    drawPine(ctx, px + 30, py + 52, 0.7);
  } else if (ch === "H") {
    ctx.fillStyle = "rgba(90,82,44,0.55)";
    ctx.beginPath();
    ctx.moveTo(px + 4, py + TILE - 8);
    ctx.lineTo(px + TILE / 2, py + 14);
    ctx.lineTo(px + TILE - 4, py + TILE - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(240,236,205,0.9)";
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2 - 8, py + 26);
    ctx.lineTo(px + TILE / 2, py + 14);
    ctx.lineTo(px + TILE / 2 + 8, py + 26);
    ctx.lineTo(px + TILE / 2 + 2, py + 22);
    ctx.lineTo(px + TILE / 2 - 3, py + 25);
    ctx.closePath();
    ctx.fill();
  } else if (ch === "R") {
    ctx.fillStyle = "#6d6a5e";
    ctx.fillRect(px + 8, py + 22, 12, 30);
    ctx.fillRect(px + 38, py + 14, 13, 38);
    ctx.fillRect(px + 8, py + 22, 43, 8);
    ctx.fillStyle = "#58554a";
    ctx.fillRect(px + 12, py + 44, 8, 8);
    ctx.fillRect(px + 42, py + 36, 7, 9);
    ctx.strokeStyle = "rgba(40,38,30,0.7)";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(px + 8, py + 22, 12, 30);
    ctx.strokeRect(px + 38, py + 14, 13, 38);
  } else if (ch === "~") {
    ctx.strokeStyle = "rgba(210,240,255,0.65)";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(time * 1.6 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + 20, wy - 6, px + 32, wy);
      ctx.quadraticCurveTo(px + 44, wy + 6, px + TILE - 6, wy);
      ctx.stroke();
    }
  } else if (ch === "S") {
    ctx.fillStyle = "#e8e2cc";
    ctx.fillRect(px + 24, py + 16, 15, 30);
    ctx.fillStyle = "#c9a227";
    ctx.beginPath();
    ctx.moveTo(px + 18, py + 18);
    ctx.lineTo(px + 31.5, py + 6);
    ctx.lineTo(px + 45, py + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#57d98a";
    ctx.beginPath();
    ctx.arc(px + 31.5, py + 30, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px + 29.5, py + 25, 4, 10);
    ctx.fillRect(px + 26.5, py + 28, 10, 4);
  } else if (ch === "T") {
    ctx.fillStyle = "#4c3f47";
    ctx.fillRect(px + 10, py + 20, 43, 36);
    ctx.fillStyle = "#3c313a";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 10 + i * 12, py + 12, 8, 10);
    ctx.fillStyle = "#d64541";
    ctx.beginPath();
    ctx.moveTo(px + 31, py + 12);
    ctx.lineTo(px + 31, py - 2);
    ctx.lineTo(px + 47, py + 3);
    ctx.lineTo(px + 31, py + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffd9a0";
    ctx.fillRect(px + 27, py + 34, 9, 14);
  }
  ctx.restore();
}

function drawPine(ctx, cx, baseY, scale) {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#5a3d22";
  ctx.fillRect(-2.5, -8, 5, 9);
  ctx.fillStyle = "#234d2a";
  for (let i = 0; i < 3; i++) {
    const w = 17 - i * 4;
    const y = -6 - i * 11;
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.lineTo(0, y - 18);
    ctx.lineTo(w, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "rgba(140,220,150,0.35)";
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.lineTo(6, -32);
  ctx.lineTo(0, -34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGrid(ctx) {
  ctx.save();
  ctx.strokeStyle = "rgba(16,24,18,0.28)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= BOARD_W; x++) {
    ctx.beginPath();
    ctx.moveTo(BOARD_X + x * TILE, BOARD_Y);
    ctx.lineTo(BOARD_X + x * TILE, BOARD_Y + BOARD_H * TILE);
    ctx.stroke();
  }
  for (let y = 0; y <= BOARD_H; y++) {
    ctx.beginPath();
    ctx.moveTo(BOARD_X, BOARD_Y + y * TILE);
    ctx.lineTo(BOARD_X + BOARD_W * TILE, BOARD_Y + y * TILE);
    ctx.stroke();
  }
  ctx.restore();
}

function tintTile(ctx, x, y, fill, edge) {
  const { px, py } = tileToPx(x, y);
  ctx.fillStyle = fill;
  ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
}

function drawOverlays(ctx, state, ui, time) {
  if (state.phase !== "play") return;
  const pulse = 0.82 + Math.sin(time * 4) * 0.18;

  if (ui.moveTiles) {
    for (const t of ui.moveTiles.values()) {
      if (t.cost === 0) continue;
      tintTile(ctx, t.x, t.y, COLORS.moveTile, COLORS.moveEdge);
      const { cx, cy } = tileCenter(t.x, t.y);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Weapon-range ring drawn over the move tint so both stay visible
  // where they overlap (red over blue reads as a violet-red tile).
  if (ui.rangeTiles) {
    for (const t of ui.rangeTiles) tintTile(ctx, t.x, t.y, COLORS.rangeTile, COLORS.rangeEdge);
  }
  if (ui.targetTiles) {
    const fill = ui.targetKind === "heal" ? COLORS.healTile
      : ui.targetKind === "nova" ? COLORS.novaTile : COLORS.rangeTile;
    for (const t of ui.targetTiles) tintTile(ctx, t.x, t.y, fill, "rgba(255,255,255,0.9)");
  }
  if (ui.novaPreview) {
    for (const t of ui.novaPreview) {
      if (t.x < 0 || t.y < 0 || t.x >= BOARD_W || t.y >= BOARD_H) continue;
      tintTile(ctx, t.x, t.y, COLORS.novaTile, "#ffb347");
      const { cx, cy } = tileCenter(t.x, t.y);
      ctx.fillStyle = "#fff3d6";
      ctx.font = "800 17px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("8", cx, cy + 6);
    }
  }
  if (ui.hover && ui.moveTiles && ui.moveTiles.has(tileKey(ui.hover.x, ui.hover.y))) {
    const { px, py } = tileToPx(ui.hover.x, ui.hover.y);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.restore();
  }
}

function drawPathPreview(ctx, ui) {
  if (!ui.pathPreview || ui.pathPreview.length < 2) return;
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 4;
  ctx.setLineDash([2, 9]);
  ctx.lineCap = "round";
  ctx.beginPath();
  ui.pathPreview.forEach((t, i) => {
    const { cx, cy } = tileCenter(t.x, t.y);
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const last = ui.pathPreview[ui.pathPreview.length - 1];
  const { cx, cy } = tileCenter(last.x, last.y);
  ctx.strokeStyle = "#e9b949";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawCursor(ctx, cursor, time) {
  const { px, py } = tileToPx(cursor.x, cursor.y);
  ctx.save();
  ctx.strokeStyle = "#ffe28a";
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 6]);
  ctx.lineDashOffset = -time * 22;
  ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
  ctx.restore();
}

export function drawUnit(ctx, state, ui, unit, time) {
  const cx = BOARD_X + (unit.drawX + 0.5) * TILE + unit.lungeX;
  const baseY = BOARD_Y + (unit.drawY + 0.92) * TILE + unit.lungeY;
  const isActive = state.activeId === unit.id && state.phase === "play";
  const teamColor = unit.team === "player" ? COLORS.player : COLORS.enemy;

  ctx.save();
  // Ground shadow + team ring
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 2, 21, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = teamColor;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 2, 22, 8, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (isActive) {
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 2, 27 * pulse, 10.5 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Bouncing marker arrow
    const ay = baseY - 98 + Math.sin(time * 5) * 3.4;
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.moveTo(cx - 9, ay);
    ctx.lineTo(cx + 9, ay);
    ctx.lineTo(cx, ay + 12);
    ctx.closePath();
    ctx.fill();
  }

  if (unit.acted && state.phase === "play" && !isActive) ctx.globalAlpha = 0.72;
  drawFigure(ctx, unit, cx, baseY, time);
  ctx.globalAlpha = 1;

  if (unit.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.75, unit.flash * 2.4);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 26, 20, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Name label
  ctx.font = "700 13px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  const label = unit.name;
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = unit.team === "player" ? "rgba(18,52,86,0.88)" : "rgba(86,22,18,0.88)";
  roundRect(ctx, cx - w / 2, baseY - 76, w, 17, 5);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, cx, baseY - 63.5);

  // HP bar with numbers
  const barW = 46;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = "rgba(8,12,16,0.85)";
  roundRect(ctx, cx - barW / 2 - 1, baseY - 57, barW + 2, 11, 3);
  ctx.fill();
  ctx.fillStyle = frac > 0.5 ? "#57d98a" : frac > 0.25 ? "#ffc857" : "#ff6b5e";
  if (frac > 0) {
    roundRect(ctx, cx - barW / 2, baseY - 56, barW * frac, 9, 3);
    ctx.fill();
  }
  ctx.font = "800 10px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(unit.hp + "/" + unit.maxHp, cx, baseY - 48);

  // Status pips: slowed, shielded, rally
  let pipX = cx + 26;
  if (unit.slowed) {
    ctx.fillStyle = "#9b7ed9";
    ctx.beginPath();
    ctx.arc(pipX, baseY - 50, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "800 9px Arial, sans-serif";
    ctx.fillText("S", pipX, baseY - 47);
    pipX += 16;
  }
  if (unit.buffs.some((b) => b.kind === "shield" && state.round <= b.untilRound)) {
    ctx.fillStyle = "#3f8fe0";
    ctx.beginPath();
    ctx.arc(pipX, baseY - 50, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "800 9px Arial, sans-serif";
    ctx.fillText("+", pipX, baseY - 47);
  }
  ctx.restore();
}

// One silhouette per class: plume and shield, hood and bow, pointed hat
// and staff, halo and robe, cloak and daggers, horns, bulk, and so on.
export function drawFigure(ctx, unit, cx, baseY, time) {
  const c = classOf(unit);
  const bob = Math.sin(time * 2.2 + unit.id * 1.7) * 1.1;
  const y = baseY + bob;
  ctx.save();
  ctx.translate(cx, y);
  ctx.lineJoin = "round";

  const body = (w, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.quadraticCurveTo(-w / 2, -h * 0.72, -w * 0.3, -h);
    ctx.lineTo(w * 0.3, -h);
    ctx.quadraticCurveTo(w / 2, -h * 0.72, w / 2, 0);
    ctx.closePath();
    ctx.fill();
  };
  const head = (r, skin = "#f0c8a0") => {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -44, r, 0, Math.PI * 2);
    ctx.fill();
  };

  switch (unit.classId) {
    case "knight": {
      body(34, 40, "#5b7fa6");
      ctx.fillStyle = "#46648a";
      ctx.fillRect(-13, -30, 26, 6);
      head(10, "#d9dee6");
      ctx.fillStyle = "#8fa9c4";
      ctx.fillRect(-10, -50, 20, 7);
      ctx.fillStyle = c.trim;
      ctx.beginPath();
      ctx.moveTo(0, -58);
      ctx.quadraticCurveTo(14, -62, 17, -50);
      ctx.quadraticCurveTo(7, -52, 0, -50);
      ctx.closePath();
      ctx.fill();
      // Tower shield with banner stripe
      ctx.fillStyle = "#2c5f96";
      ctx.beginPath();
      ctx.moveTo(10, -38);
      ctx.lineTo(28, -38);
      ctx.lineTo(28, -12);
      ctx.quadraticCurveTo(19, -3, 10, -12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c.trim;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = c.trim;
      ctx.fillRect(17, -36, 4, 26);
      // Sword
      ctx.strokeStyle = "#e8eef4";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(-16, -26);
      ctx.lineTo(-27, -46);
      ctx.stroke();
      break;
    }
    case "archer": {
      body(27, 38, "#3f6b35");
      head(9.5);
      ctx.fillStyle = "#2f5227";
      ctx.beginPath();
      ctx.arc(0, -46, 12, Math.PI * 0.95, Math.PI * 2.05);
      ctx.quadraticCurveTo(0, -38, -12, -46);
      ctx.closePath();
      ctx.fill();
      // Bow
      ctx.strokeStyle = "#7a4a22";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(17, -26, 19, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1.4;
      const bx = 17 + Math.cos(Math.PI * 0.42) * 19;
      ctx.beginPath();
      ctx.moveTo(bx, -26 - Math.sin(Math.PI * 0.42) * 19);
      ctx.lineTo(bx, -26 + Math.sin(Math.PI * 0.42) * 19);
      ctx.stroke();
      // Quiver
      ctx.fillStyle = "#6b4423";
      ctx.save();
      ctx.rotate(0.5);
      ctx.fillRect(-19, -40, 7, 20);
      ctx.restore();
      break;
    }
    case "mage": {
      body(30, 42, "#5b2d8e");
      ctx.fillStyle = "#ffb347";
      ctx.beginPath();
      ctx.arc(0, -18, 4.4, 0, Math.PI * 2);
      ctx.fill();
      head(9.5);
      // Pointed hat
      ctx.fillStyle = "#472273";
      ctx.beginPath();
      ctx.moveTo(-15, -50);
      ctx.lineTo(15, -50);
      ctx.lineTo(4, -76);
      ctx.quadraticCurveTo(-2, -64, -7, -54);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffb347";
      ctx.fillRect(-13, -53, 26, 4);
      // Staff with ember orb
      ctx.strokeStyle = "#6b4423";
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(17, 0);
      ctx.lineTo(21, -52);
      ctx.stroke();
      const glow = 0.65 + Math.sin(time * 6 + unit.id) * 0.35;
      ctx.fillStyle = "rgba(255,150,60," + (0.35 * glow) + ")";
      ctx.beginPath();
      ctx.arc(21, -57, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffb347";
      ctx.beginPath();
      ctx.arc(21, -57, 5.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "cleric": {
      body(30, 42, "#e8e2cc");
      ctx.fillStyle = "#c9a227";
      ctx.fillRect(-3, -40, 6, 34);
      ctx.fillRect(-11, -30, 22, 5);
      head(9.5);
      ctx.strokeStyle = "#ffd95e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -58, 11, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Mace
      ctx.strokeStyle = "#8a6a3a";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(16, -14);
      ctx.lineTo(24, -34);
      ctx.stroke();
      ctx.fillStyle = "#d9dee6";
      ctx.beginPath();
      ctx.arc(25, -38, 6.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "scout": {
      // Cloak
      ctx.fillStyle = "#8a4d16";
      ctx.beginPath();
      ctx.moveTo(-15, 0);
      ctx.quadraticCurveTo(-19, -34, -6, -46);
      ctx.lineTo(8, -46);
      ctx.quadraticCurveTo(17, -30, 14, 0);
      ctx.quadraticCurveTo(0, -7, -15, 0);
      ctx.closePath();
      ctx.fill();
      body(23, 36, "#c47b33");
      head(9);
      ctx.fillStyle = "#5e3410";
      ctx.beginPath();
      ctx.arc(0, -47, 11, Math.PI, Math.PI * 2);
      ctx.fill();
      // Twin daggers
      ctx.strokeStyle = "#e8eef4";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-14, -20);
      ctx.lineTo(-24, -34);
      ctx.moveTo(14, -20);
      ctx.lineTo(24, -34);
      ctx.stroke();
      break;
    }
    case "warlord": {
      body(40, 44, "#5e1a16");
      ctx.fillStyle = "#3a0d0b";
      ctx.fillRect(-16, -32, 32, 7);
      ctx.fillStyle = c.trim;
      ctx.beginPath();
      ctx.arc(0, -20, 5, 0, Math.PI * 2);
      ctx.fill();
      head(11, "#c9a184");
      // Horned helm
      ctx.fillStyle = "#2c2c34";
      ctx.beginPath();
      ctx.arc(0, -47, 12.5, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e8dcc0";
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(-11, -52);
      ctx.quadraticCurveTo(-24, -58, -25, -70);
      ctx.moveTo(11, -52);
      ctx.quadraticCurveTo(24, -58, 25, -70);
      ctx.stroke();
      // Great axe
      ctx.strokeStyle = "#6b4423";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.lineTo(27, -52);
      ctx.stroke();
      ctx.fillStyle = "#c8ccd4";
      ctx.beginPath();
      ctx.moveTo(27, -54);
      ctx.quadraticCurveTo(44, -48, 40, -32);
      ctx.quadraticCurveTo(32, -40, 26, -40);
      ctx.closePath();
      ctx.fill();
      // Thorn banner on his back
      ctx.fillStyle = "#d64541";
      ctx.beginPath();
      ctx.moveTo(-18, -44);
      ctx.lineTo(-34, -50);
      ctx.lineTo(-30, -30);
      ctx.lineTo(-18, -32);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "brute": {
      body(44, 42, "#7a4a2c");
      ctx.fillStyle = "#5e3820";
      ctx.beginPath();
      ctx.arc(-19, -36, 10, 0, Math.PI * 2);
      ctx.arc(19, -36, 10, 0, Math.PI * 2);
      ctx.fill();
      head(10.5, "#b98a63");
      ctx.fillStyle = "#3c2413";
      ctx.fillRect(-11, -52, 22, 6);
      // Club
      ctx.strokeStyle = "#5a3d22";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(20, -18);
      ctx.lineTo(31, -44);
      ctx.stroke();
      ctx.lineCap = "butt";
      break;
    }
    case "skirmisher": {
      body(26, 38, "#9c4a26");
      head(9.5, "#d9a87a");
      ctx.fillStyle = "#d64541";
      ctx.fillRect(-11, -53, 22, 6);
      ctx.beginPath();
      ctx.moveTo(11, -50);
      ctx.lineTo(22, -44);
      ctx.lineTo(11, -42);
      ctx.closePath();
      ctx.fill();
      // Spear
      ctx.strokeStyle = "#8a6a3a";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(16, 2);
      ctx.lineTo(23, -56);
      ctx.stroke();
      ctx.fillStyle = "#d9dee6";
      ctx.beginPath();
      ctx.moveTo(23, -64);
      ctx.lineTo(19, -54);
      ctx.lineTo(27, -54);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "hexer": {
      body(29, 42, "#33204f");
      head(9.5, "#cbb8e8");
      ctx.fillStyle = "#241640";
      ctx.beginPath();
      ctx.moveTo(-14, -50);
      ctx.lineTo(14, -50);
      ctx.lineTo(0, -72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#9b7ed9";
      ctx.beginPath();
      ctx.arc(0, -56, 3.6, 0, Math.PI * 2);
      ctx.fill();
      // Thorn staff
      ctx.strokeStyle = "#3d2b18";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(17, 0);
      ctx.lineTo(20, -50);
      ctx.stroke();
      ctx.strokeStyle = "#9b7ed9";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(20, -50);
      ctx.quadraticCurveTo(30, -58, 27, -66);
      ctx.moveTo(20, -50);
      ctx.quadraticCurveTo(12, -60, 16, -67);
      ctx.stroke();
      break;
    }
    case "thornbow": {
      body(27, 38, "#6e2b24");
      head(9.5, "#d9a87a");
      ctx.fillStyle = "#471512";
      ctx.beginPath();
      ctx.arc(0, -46, 12, Math.PI * 0.95, Math.PI * 2.05);
      ctx.quadraticCurveTo(0, -38, -12, -46);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#4a2c14";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(-17, -26, 19, Math.PI * 0.58, Math.PI * 1.42);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1.4;
      const bx = -17 - Math.cos(Math.PI * 0.42) * 19;
      ctx.beginPath();
      ctx.moveTo(bx, -26 - Math.sin(Math.PI * 0.42) * 19);
      ctx.lineTo(bx, -26 + Math.sin(Math.PI * 0.42) * 19);
      ctx.stroke();
      break;
    }
    case "acolyte": {
      body(29, 42, "#4a3436");
      ctx.fillStyle = "#d64541";
      ctx.fillRect(-2.5, -40, 5, 32);
      head(9.5, "#e0cbb0");
      ctx.strokeStyle = "#8c2f28";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -58, 10, 3.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Censer
      ctx.strokeStyle = "#c9a227";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(15, -28);
      ctx.lineTo(23, -16);
      ctx.stroke();
      ctx.fillStyle = "#c9a227";
      ctx.beginPath();
      ctx.arc(24, -12, 5.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default: {
      body(28, 38, c.color);
      head(9.5);
    }
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
