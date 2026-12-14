// config.js — board geometry, palette and shared constants for Thornbanner Tactics.

export const BOARD_W = 12;
export const BOARD_H = 9;
export const TILE = 63;
export const BOARD_X = 18;
export const BOARD_Y = 70;
export const CANVAS_W = 1280;
export const CANVAS_H = 800;
export const PANEL_X = 790;
export const PANEL_W = 472;

export const COLORS = {
  ink: "#e8eef4",
  dim: "#9db4c8",
  faint: "#6e8699",
  panel: "#1e2b3a",
  panelEdge: "#3d5a73",
  panelSoft: "#26384c",
  gold: "#e9b949",
  goldDark: "#9a7618",
  player: "#3f8fe0",
  playerDark: "#1d4e79",
  enemy: "#d64541",
  enemyDark: "#7c211d",
  moveTile: "rgba(64, 156, 255, 0.42)",
  moveEdge: "rgba(140, 205, 255, 0.95)",
  rangeTile: "rgba(255, 84, 70, 0.30)",
  rangeEdge: "rgba(255, 130, 110, 0.9)",
  healTile: "rgba(84, 220, 140, 0.34)",
  novaTile: "rgba(255, 150, 40, 0.45)",
  good: "#57d98a",
  bad: "#ff7a6e",
  warn: "#ffc857",
};

export const TEAM_NAME = { player: "Banner Company", enemy: "Thornbanner Warband" };

export const ENRAGE_ROUND = 12;
export const ENRAGE_ATK = 3;
export const FLANK_HIT = 15;
export const FLANK_DMG = 2;
export const BACKSTAB_DMG = 4;
export const BASE_HIT = 85;
export const MIN_HIT = 35;
export const MAX_HIT = 98;
export const COUNTER_HIT_PENALTY = 10;
export const COUNTER_DMG_SCALE = 0.6;
export const SLOW_MOVE_PENALTY = 2;

export function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function tileKey(x, y) {
  return x + "," + y;
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
}

export function tileToPx(x, y) {
  return { px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE };
}

export function tileCenter(x, y) {
  const { px, py } = tileToPx(x, y);
  return { cx: px + TILE / 2, cy: py + TILE / 2 };
}

// Deterministic seeded RNG (mulberry32). Combat never uses Math.random,
// so a seed in the URL fully decides every roll in the battle.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngInt(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function parseQuery() {
  const params = new URLSearchParams(window.location.search);
  const seedRaw = Number.parseInt(params.get("seed") || "7", 10);
  const shotRaw = Number.parseInt(params.get("shot") || "0", 10);
  return {
    seed: Number.isFinite(seedRaw) ? seedRaw : 7,
    shot: Number.isFinite(shotRaw) ? shotRaw : 0,
  };
}
