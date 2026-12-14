// ai.js — how the Thornbanner warband thinks.
// For every tile it can reach, a unit scores every action it could take
// from there (attack, hex, heal) plus the value of the ground itself,
// then picks the best plan. Kills and wounded targets score highest;
// cover, the Warlord's rally aura and keeping ranged units at range
// all pull on the decision.

import { manhattan, ENRAGE_ROUND } from "./config.js";
import { terrainAt } from "./terrain.js";
import { reachableTiles, pathTo } from "./pathfinding.js";
import { forecastAttack, weaponRange, DARK_MEND_HEAL } from "./combat.js";

function groundValue(unit, x, y) {
  const ground = terrainAt(x, y);
  let value = ground.def * 2.2 + ground.evade * 0.09 + ground.heal * 1.4;
  if (unit.ranged && ground.id === "hill") value += 3.2;
  if (unit.classId === "warlord" && ground.id === "fort") value += 4;
  return value;
}

function nearestFoeDistance(units, unit, x, y) {
  let best = 99;
  for (const u of units) {
    if (u.alive && u.team !== unit.team) {
      best = Math.min(best, manhattan(x, y, u.x, u.y));
    }
  }
  return best;
}

function dangerAt(state, unit, x, y) {
  // Rough threat: how many player units could hit this tile next round.
  let danger = 0;
  for (const foe of state.units) {
    if (!foe.alive || foe.team === unit.team) continue;
    const reach = foe.move + foe.maxRange;
    if (manhattan(x, y, foe.x, foe.y) <= reach) danger += foe.atk * 0.55;
  }
  return danger;
}

function attackScore(state, unit, target, fromX, fromY) {
  const fc = forecastAttack(state, unit, target, { fromX, fromY });
  const expected = (fc.hit / 100) * ((fc.dmgMin + fc.dmgMax) / 2);
  let score = expected * 2.4;
  if (fc.dmgMax >= target.hp) score += 16 * (fc.hit / 100); // likely kill
  if (fc.dmgMin >= target.hp) score += 14; // certain kill if it lands
  score += (1 - target.hp / target.maxHp) * 9; // finish the wounded
  if (target.classId === "cleric" || target.classId === "mage") score += 4;
  if (target.classId === "archer") score += 2.5;
  if (fc.flanked) score += 3;
  if (unit.classId === "hexer" && !target.slowed && unit.cooldown === 0) {
    score += 5; // slowing a fresh target is worth real tempo
  }
  // Counterattack risk matters more when the attacker is fragile.
  const range = weaponRange(target, target.x, target.y);
  const dist = manhattan(fromX, fromY, target.x, target.y);
  if (dist >= range.min && dist <= range.max) {
    const counter = forecastAttack(state, target, unit, {
      counter: true, fromX: target.x, fromY: target.y,
    });
    // forecastAttack reads defender position for cover; approximate risk:
    const risk = (counter.hit / 100) * ((counter.dmgMin + counter.dmgMax) / 2);
    score -= risk * (unit.hp <= 12 ? 1.5 : 0.8);
  }
  return score;
}

function healScore(unit, ally) {
  const missing = ally.maxHp - ally.hp;
  if (missing <= 0) return -Infinity;
  let score = Math.min(missing, DARK_MEND_HEAL) * 1.9;
  if (ally.classId === "warlord") score += 9;
  if (ally.hp <= ally.maxHp * 0.35) score += 7;
  return score;
}

// Returns { dest, path, action } where action is one of:
// {type:"attack", targetId} {type:"heal", targetId} {type:"wait"}
export function planActivation(state, unit, movePoints) {
  const reachable = reachableTiles(state.units, unit, movePoints);
  const foes = state.units.filter((u) => u.alive && u.team !== unit.team);
  const allies = state.units.filter((u) => u.alive && u.team === unit.team);
  const warlord = state.units.find((u) => u.alive && u.classId === "warlord");

  let best = null;
  for (const tile of reachable.values()) {
    const range = weaponRange(unit, tile.x, tile.y);
    let tileScore = groundValue(unit, tile.x, tile.y);
    tileScore -= dangerAt(state, unit, tile.x, tile.y) * (unit.ranged ? 0.32 : 0.14);
    if (warlord && unit.id !== warlord.id && manhattan(tile.x, tile.y, warlord.x, warlord.y) <= 2) {
      tileScore += 2.6; // stay inside the rally aura
    }
    if (unit.classId === "warlord") {
      // The boss advances, but does not wander off alone.
      const nearAllies = allies.filter(
        (a) => a.id !== unit.id && manhattan(tile.x, tile.y, a.x, a.y) <= 2
      ).length;
      tileScore += nearAllies * 1.6;
      if (state.round < ENRAGE_ROUND) tileScore -= Math.max(0, 8 - tile.x) * 0.7;
    }

    let action = { type: "wait" };
    let actionScore = 0;

    if (unit.classId === "acolyte" && unit.cooldown === 0) {
      for (const ally of allies) {
        const d = manhattan(tile.x, tile.y, ally.x, ally.y);
        if (d < 1 || d > 2) continue;
        const s = healScore(unit, ally);
        if (s > actionScore) {
          actionScore = s;
          action = { type: "heal", targetId: ally.id };
        }
      }
    }

    for (const foe of foes) {
      const d = manhattan(tile.x, tile.y, foe.x, foe.y);
      if (d < range.min || d > range.max) continue;
      const s = attackScore(state, unit, foe, tile.x, tile.y);
      if (s > actionScore) {
        actionScore = s;
        action = { type: "attack", targetId: foe.id };
      }
    }

    // No action from here: value closing the distance (or, for ranged
    // units and the acolyte, holding a safe firing distance).
    let approach = 0;
    if (action.type === "wait") {
      const dist = nearestFoeDistance(state.units, unit, tile.x, tile.y);
      if (unit.ranged || unit.classId === "acolyte") {
        approach = -Math.abs(dist - (unit.maxRange + 1)) * 1.5;
      } else {
        approach = -dist * 2.1;
      }
    }

    const total = tileScore + actionScore + approach - tile.cost * 0.04;
    if (!best || total > best.total) {
      best = { dest: { x: tile.x, y: tile.y }, action, total, reachable };
    }
  }

  if (!best) {
    return { dest: { x: unit.x, y: unit.y }, path: [{ x: unit.x, y: unit.y }], action: { type: "wait" } };
  }
  return {
    dest: best.dest,
    path: pathTo(best.reachable, best.dest.x, best.dest.y),
    action: best.action,
  };
}
