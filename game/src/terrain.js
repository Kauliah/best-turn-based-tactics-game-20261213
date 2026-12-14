// terrain.js — the Thornford map and what every kind of ground does.
// Movement costs are doubled so roads can be cheaper than plains:
// a unit with Move 5 has 10 movement points to spend.

import { BOARD_W, BOARD_H, inBounds } from "./config.js";

export const TERRAIN = {
  ".": {
    id: "plains", name: "Plains", cost: 2, def: 0, evade: 0, heal: 0,
    blurb: "Open ground. No cover.",
  },
  "=": {
    id: "road", name: "Road", cost: 1, def: 0, evade: 0, heal: 0,
    blurb: "Fast going: half movement cost.",
  },
  F: {
    id: "forest", name: "Forest", cost: 4, def: 2, evade: 20, heal: 0,
    blurb: "+2 Def, +20 evade. Slow to cross.",
  },
  H: {
    id: "hill", name: "Hill", cost: 4, def: 1, evade: 0, heal: 0,
    blurb: "+1 Def. Ranged units gain +1 range, +1 Atk.",
  },
  R: {
    id: "ruins", name: "Ruins", cost: 3, def: 3, evade: 10, heal: 0,
    blurb: "Broken walls: +3 Def, +10 evade.",
  },
  "~": {
    id: "river", name: "River", cost: Infinity, def: 0, evade: 0, heal: 0,
    blurb: "Impassable. Cross at the bridge road.",
  },
  S: {
    id: "shrine", name: "Shrine", cost: 2, def: 1, evade: 0, heal: 3,
    blurb: "Heals 3 HP when a unit starts here. +1 Def.",
  },
  T: {
    id: "fort", name: "Thorn Keep", cost: 2, def: 3, evade: 10, heal: 2,
    blurb: "Warlord's keep: +3 Def, +10 evade, heals 2.",
  },
};

// The Thornford crossing: your company enters from the west, the
// Thornbanner warband holds the keep and the east bank of the river.
export const MAP_ROWS = [
  "..FF...~.FF.",
  ".F..H..~..F.",
  "....F..~.R..",
  ".FF....~...T",
  "S...=======.",
  ".FF....~..F.",
  "....H..~.R.H",
  ".F..HH.~..F.",
  "..FF...~.FF.",
];

export function terrainCharAt(x, y) {
  if (!inBounds(x, y)) return "~";
  return MAP_ROWS[y][x];
}

export function terrainAt(x, y) {
  return TERRAIN[terrainCharAt(x, y)];
}

export function isPassable(x, y) {
  return inBounds(x, y) && terrainAt(x, y).cost !== Infinity;
}

export function eachTile(fn) {
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) fn(x, y, terrainAt(x, y));
  }
}

export const LEGEND = [
  { ch: ".", label: "Plains" },
  { ch: "=", label: "Road fast" },
  { ch: "F", label: "Forest +2D/+20 evade" },
  { ch: "H", label: "Hill +1 range" },
  { ch: "R", label: "Ruins +3 Def" },
  { ch: "~", label: "River blocked" },
  { ch: "S", label: "Shrine heal 3" },
  { ch: "T", label: "Keep +3 Def" },
];
