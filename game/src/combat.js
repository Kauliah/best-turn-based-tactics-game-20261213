// combat.js — hit chances, damage, flanking, forecasts and resolution.
// The forecast the player confirms is computed by the same code that
// resolves the blow, so the preview never lies.

import {
  BASE_HIT, MIN_HIT, MAX_HIT, FLANK_HIT, FLANK_DMG, BACKSTAB_DMG,
  COUNTER_HIT_PENALTY, COUNTER_DMG_SCALE, ENRAGE_ROUND, ENRAGE_ATK,
  clamp, manhattan, rngInt,
} from "./config.js";
import { terrainAt } from "./terrain.js";
import { unitAt } from "./pathfinding.js";

export function effectiveDef(unit, round) {
  let def = unit.def;
  for (const buff of unit.buffs) {
    if (buff.kind === "shield" && round <= buff.untilRound) def += buff.amt;
  }
  return def;
}

export function rallyBonus(units, unit) {
  if (unit.team !== "enemy" || unit.classId === "warlord") return 0;
  const warlord = units.find((u) => u.alive && u.classId === "warlord");
  if (!warlord) return 0;
  return manhattan(unit.x, unit.y, warlord.x, warlord.y) <= 2 ? 2 : 0;
}

export function effectiveAtk(units, unit, round) {
  let atk = unit.atk + rallyBonus(units, unit);
  if (unit.classId === "warlord" && round >= ENRAGE_ROUND) atk += ENRAGE_ATK;
  return atk;
}

export function weaponRange(unit, fromX, fromY) {
  let max = unit.maxRange;
  if (unit.ranged && terrainAt(fromX, fromY).id === "hill") max += 1;
  return { min: unit.minRange, max };
}

export function inWeaponRange(unit, fromX, fromY, target) {
  const range = weaponRange(unit, fromX, fromY);
  const d = manhattan(fromX, fromY, target.x, target.y);
  return d >= range.min && d <= range.max;
}

// A flank needs a living ally of the attacker on the exact opposite
// side of the defender from the attacker.
export function flankInfo(units, attacker, defender, fromX, fromY) {
  const dx = Math.sign(defender.x - fromX);
  const dy = Math.sign(defender.y - fromY);
  if (Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY) !== 1) {
    return { flanked: false, partner: null };
  }
  const partner = unitAt(units, defender.x + dx, defender.y + dy);
  if (partner && partner.team === attacker.team && partner.id !== attacker.id) {
    return { flanked: true, partner };
  }
  return { flanked: false, partner: null };
}

// opts: { ignoreTerrain, bonusDmg, fromX, fromY, counter }
export function forecastAttack(state, attacker, defender, opts = {}) {
  const fromX = opts.fromX ?? attacker.x;
  const fromY = opts.fromY ?? attacker.y;
  const ground = terrainAt(defender.x, defender.y);
  const mods = [];

  let hit = BASE_HIT;
  const evade = opts.ignoreTerrain ? 0 : ground.evade;
  if (evade) {
    hit -= evade;
    mods.push({ label: ground.name + " cover", value: "-" + evade + " hit" });
  }
  if (opts.ignoreTerrain && (ground.evade || ground.def)) {
    mods.push({ label: "Piercing ignores cover", value: "no penalty" });
  }

  const flank = flankInfo(state.units, attacker, defender, fromX, fromY);
  let flankDmg = 0;
  if (flank.flanked) {
    hit += FLANK_HIT;
    flankDmg = FLANK_DMG + (attacker.classId === "scout" ? BACKSTAB_DMG : 0);
    mods.push({
      label: (attacker.classId === "scout" ? "Backstab flank with " : "Flank with ") + flank.partner.name,
      value: "+" + FLANK_HIT + " hit, +" + flankDmg + " dmg",
    });
  }

  let atk = effectiveAtk(state.units, attacker, state.round);
  if (rallyBonus(state.units, attacker)) {
    mods.push({ label: "Thorn Rally aura", value: "+2 Atk" });
  }
  if (attacker.classId === "warlord" && state.round >= ENRAGE_ROUND) {
    mods.push({ label: "Warlord enrage", value: "+" + ENRAGE_ATK + " Atk" });
  }
  if (attacker.ranged && terrainAt(fromX, fromY).id === "hill") {
    atk += 1;
    mods.push({ label: "High ground", value: "+1 Atk, +1 range" });
  }
  if (opts.bonusDmg) {
    atk += opts.bonusDmg;
    mods.push({ label: opts.bonusLabel || "Ability bonus", value: "+" + opts.bonusDmg + " dmg" });
  }

  const terrainDef = opts.ignoreTerrain ? 0 : ground.def;
  if (terrainDef) {
    mods.push({ label: ground.name + " defence", value: "+" + terrainDef + " Def" });
  }
  const shield = effectiveDef(defender, state.round) - defender.def;
  if (shield) mods.push({ label: "Shield Wall", value: "+" + shield + " Def" });

  const raw = atk + flankDmg - effectiveDef(defender, state.round) - terrainDef;
  let base = Math.max(1, raw);
  if (opts.counter) {
    base = Math.max(1, Math.round(base * COUNTER_DMG_SCALE));
    hit -= COUNTER_HIT_PENALTY;
  }
  hit = clamp(hit, MIN_HIT, MAX_HIT);

  return {
    attackerId: attacker.id,
    defenderId: defender.id,
    hit,
    dmgMin: Math.max(1, base - 1),
    dmgMax: base + 2,
    base,
    flanked: flank.flanked,
    mods,
    lethal: base + 2 >= defender.hp,
    sureKill: Math.max(1, base - 1) >= defender.hp && hit >= MAX_HIT,
  };
}

export function forecastWithCounter(state, attacker, defender, opts = {}) {
  const main = forecastAttack(state, attacker, defender, opts);
  let counter = null;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const range = weaponRange(defender, defender.x, defender.y);
  if (dist >= range.min && dist <= range.max && !opts.noCounter) {
    counter = forecastAttack(state, defender, attacker, { counter: true });
  }
  return { main, counter };
}

// Rolls one attack. Returns an event describing exactly what happened,
// including the reason for a miss, for the log and floating text.
export function rollAttack(state, attacker, defender, opts = {}) {
  const fc = forecastAttack(state, attacker, defender, opts);
  const roll = rngInt(state.rng, 1, 100);
  const hit = roll <= fc.hit;
  const ground = terrainAt(defender.x, defender.y);
  let damage = 0;
  let missReason = "";
  if (hit) {
    damage = fc.base + rngInt(state.rng, -1, 2);
    damage = Math.max(1, damage);
    defender.hp = Math.max(0, defender.hp - damage);
    if (defender.hp === 0) defender.alive = false;
  } else if (ground.evade && !opts.ignoreTerrain) {
    missReason = ground.name.toLowerCase() + " cover";
  } else if (defender.spd >= 10) {
    missReason = defender.name + " dodged";
  } else {
    missReason = "wide of the mark";
  }
  return { hit, damage, roll, forecast: fc, missReason, killed: !defender.alive };
}

export function novaTiles(cx, cy) {
  return [
    { x: cx, y: cy },
    { x: cx + 1, y: cy },
    { x: cx - 1, y: cy },
    { x: cx, y: cy + 1 },
    { x: cx, y: cy - 1 },
  ];
}

export const NOVA_DAMAGE = 8;
export const MEND_HEAL = 12;
export const DARK_MEND_HEAL = 10;
