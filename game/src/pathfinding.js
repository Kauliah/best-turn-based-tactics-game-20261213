// pathfinding.js — Dijkstra movement over terrain costs.
// Units block tiles: nobody may end a move on an occupied tile, and
// enemies block passing through; allies may be passed but not stacked.

import { BOARD_W, BOARD_H, tileKey, inBounds } from "./config.js";
import { terrainAt, isPassable } from "./terrain.js";

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function occupiedKeys(units, exceptId) {
  const set = new Set();
  for (const u of units) {
    if (u.alive && u.id !== exceptId) set.add(tileKey(u.x, u.y));
  }
  return set;
}

// Returns a Map from "x,y" to {x, y, cost, prev} for every tile the unit
// can reach with `points` movement points (costs are doubled, see terrain).
export function reachableTiles(units, unit, points) {
  const startKey = tileKey(unit.x, unit.y);
  const best = new Map();
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, prev: null });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (frontier.length) {
    let pick = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (frontier[i].cost < frontier[pick].cost) pick = i;
    }
    const node = frontier.splice(pick, 1)[0];
    const known = best.get(tileKey(node.x, node.y));
    if (!known || node.cost > known.cost) continue;

    for (const [dx, dy] of dirs) {
      const nx = node.x + dx;
      const ny = node.y + dy;
      if (!inBounds(nx, ny) || !isPassable(nx, ny)) continue;
      const blocker = unitAt(units, nx, ny);
      if (blocker && blocker.team !== unit.team) continue;
      const cost = node.cost + terrainAt(nx, ny).cost;
      if (cost > points) continue;
      const key = tileKey(nx, ny);
      const old = best.get(key);
      if (!old || cost < old.cost) {
        best.set(key, { x: nx, y: ny, cost, prev: tileKey(node.x, node.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }

  // Tiles occupied by allies are pass-through only, never destinations.
  for (const [key, tile] of [...best.entries()]) {
    const occupant = unitAt(units, tile.x, tile.y);
    if (occupant && occupant.id !== unit.id) best.delete(key);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let key = tileKey(x, y);
  let guard = BOARD_W * BOARD_H + 4;
  while (key && guard-- > 0) {
    const node = reachable.get(key);
    if (!node) return [];
    path.push({ x: node.x, y: node.y });
    key = node.prev;
  }
  path.reverse();
  return path;
}

export function tilesInRange(cx, cy, minRange, maxRange) {
  const tiles = [];
  for (let y = cy - maxRange; y <= cy + maxRange; y++) {
    for (let x = cx - maxRange; x <= cx + maxRange; x++) {
      if (!inBounds(x, y)) continue;
      const d = Math.abs(x - cx) + Math.abs(y - cy);
      if (d >= minRange && d <= maxRange) tiles.push({ x, y });
    }
  }
  return tiles;
}
