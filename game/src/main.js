// main.js — Thornbanner Tactics game state and turn loop.
// Initiative activations: every unit acts once per round in Speed order.
// A player activation is move-then-action (or action alone); enemy
// activations are planned by ai.js and played out with visible delays
// so the player can follow every blow.

import {
  COLORS, TILE, SLOW_MOVE_PENALTY, manhattan, tileKey, makeRng, parseQuery,
} from "./config.js";
import { terrainAt } from "./terrain.js";
import { makeParty, makeWarband, classOf, resetUnitIds } from "./units.js";
import { reachableTiles, pathTo, tilesInRange, unitAt } from "./pathfinding.js";
import {
  forecastWithCounter, rollAttack, weaponRange, inWeaponRange,
  novaTiles, NOVA_DAMAGE, MEND_HEAL, DARK_MEND_HEAL,
} from "./combat.js";
import { planActivation } from "./ai.js";
import {
  makeEffects, burst, emberDrift, healSparkles, addFloater,
  addProjectile, shakeScreen, updateEffects, drawEffects,
} from "./effects.js";
import { sfx } from "./audio.js";
import { drawBoard } from "./render.js";
import {
  drawTopBar, drawTurnOrder, drawUnitCard, drawForecastOrLog,
  drawActionBar, drawLegend, drawBanner, drawHelp, drawEndScreen,
} from "./hud.js";
import { attachInput } from "./input.js";
import { stageShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const query = parseQuery();

let state = null;
const ui = {
  buttons: [],
  hover: null,
  hoverTile: null,
  cursor: { x: 2, y: 4 },
  moveTiles: null,
  rangeTiles: null,
  targetTiles: null,
  targetKind: null,
  novaPreview: null,
  pathPreview: null,
  targeting: null,
  forecast: null,
  inspectId: null,
  cardUnit: null,
  activeUnit: null,
  canAct: false,
  moved: false,
  acted: false,
  hint: "",
  banner: null,
  help: false,
  muted: false,
  staging: false,
};

function newBattle(seed) {
  resetUnitIds();
  const units = [...makeParty(), ...makeWarband()];
  return {
    seed,
    rng: makeRng(seed),
    units,
    round: 1,
    order: [],
    turnIdx: 0,
    activeId: null,
    phase: "play",
    winner: null,
    busy: false,
    moved: false,
    acted: false,
    movePoints: 0,
    undoPos: null,
    log: [],
    fx: makeEffects(seed),
    stats: { hits: 0, misses: 0, healed: 0 },
  };
}

function unitById(id) {
  return state.units.find((u) => u.id === id) || null;
}

function activeUnit() {
  return unitById(state.activeId);
}

function log(text, color) {
  state.log.push({ text, color: color || COLORS.ink });
  if (state.log.length > 40) state.log.shift();
}

function banner(text, seconds = 1.6) {
  ui.banner = { text, ttl: seconds, until: performance.now() / 1000 + seconds };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------- turns

function computeOrder() {
  return state.units
    .filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd || (a.team === b.team ? a.id - b.id : a.team === "player" ? -1 : 1))
    .map((u) => u.id);
}

function startRound(first = false) {
  state.order = computeOrder();
  state.turnIdx = 0;
  for (const u of state.units) {
    u.acted = false;
    u.buffs = u.buffs.filter((b) => state.round <= b.untilRound);
  }
  log("— Round " + state.round + " — initiative: " +
    state.order.map((id) => unitById(id).name).join(", "), COLORS.gold);
  if (!first) banner("Round " + state.round + (state.round >= 12 ? " — the Warlord enrages!" : ""));
  startActivation();
}

function startActivation() {
  if (state.phase !== "play") return;
  while (state.turnIdx < state.order.length) {
    const unit = unitById(state.order[state.turnIdx]);
    if (unit && unit.alive) break;
    state.turnIdx++;
  }
  if (state.turnIdx >= state.order.length) {
    state.round++;
    startRound();
    return;
  }
  const unit = unitById(state.order[state.turnIdx]);
  state.activeId = unit.id;
  state.moved = false;
  state.acted = false;
  state.undoPos = null;
  ui.targeting = null;
  ui.forecast = null;
  ui.inspectId = null;
  ui.cursor = { x: unit.x, y: unit.y };

  if (unit.cooldown > 0) unit.cooldown--;
  const slowPenalty = unit.slowed ? SLOW_MOVE_PENALTY : 0;
  state.movePoints = Math.max(1, unit.move - slowPenalty) * 2;
  if (unit.slowed) {
    log(unit.name + " is slowed by the thorn hex: Move " +
      (unit.move - slowPenalty) + " this activation.", "#c9aef5");
    unit.slowed = false;
  }
  const ground = terrainAt(unit.x, unit.y);
  if (ground.heal > 0 && unit.hp < unit.maxHp) {
    const healed = Math.min(ground.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    addFloater(state.fx, unit.x, unit.y, "+" + healed + " " + ground.name, COLORS.good);
    healSparkles(state.fx, unit.x, unit.y);
    log(unit.name + " rests at the " + ground.name.toLowerCase() + ": +" + healed + " HP.", COLORS.good);
  }

  refreshOverlays();
  if (unit.team === "enemy" && !ui.staging) {
    runEnemyActivation(unit);
  } else if (unit.team === "player") {
    banner(unit.name + " the " + classOf(unit).label + " — your move", 1.25);
    sfx.turn();
  }
}

function endActivation() {
  const unit = activeUnit();
  if (unit) unit.acted = true;
  ui.targeting = null;
  ui.forecast = null;
  state.turnIdx++;
  if (checkBattleEnd()) return;
  startActivation();
}

function checkBattleEnd() {
  const partyAlive = state.units.some((u) => u.alive && u.team === "player");
  const foesAlive = state.units.some((u) => u.alive && u.team === "enemy");
  if (partyAlive && foesAlive) return false;
  state.phase = "over";
  state.winner = partyAlive ? "player" : "enemy";
  ui.targeting = null;
  ui.forecast = null;
  log(partyAlive ? "Victory! The warband is broken." : "Defeat. The company has fallen.",
    partyAlive ? COLORS.gold : COLORS.bad);
  if (partyAlive) sfx.victory(); else sfx.defeat();
  refreshOverlays();
  return true;
}

// ------------------------------------------------------------- overlays

function refreshOverlays() {
  const unit = activeUnit();
  ui.activeUnit = unit;
  ui.moved = state.moved;
  ui.acted = state.acted;
  const inspected = ui.inspectId ? unitById(ui.inspectId) : null;
  ui.cardUnit = inspected && inspected.alive ? inspected : unit;
  ui.canAct = state.phase === "play" && !!unit && unit.team === "player" &&
    !state.busy && !ui.forecast && !ui.help;
  ui.moveTiles = null;
  ui.rangeTiles = null;
  ui.targetTiles = null;
  ui.novaPreview = null;
  ui.pathPreview = null;

  if (state.phase !== "play" || !unit || unit.team !== "player" || state.busy) {
    ui.hint = state.phase === "over"
      ? "Battle over — press R to play again."
      : unit && unit.team === "enemy"
        ? "Enemy activation: " + unit.name + " the " + classOf(unit).label + " is acting…"
        : "";
    return;
  }

  if (!state.moved) {
    ui.moveTiles = reachableTiles(state.units, unit, state.movePoints);
  }
  if (!state.acted) {
    const range = weaponRange(unit, unit.x, unit.y);
    ui.rangeTiles = tilesInRange(unit.x, unit.y, range.min, range.max);
  }

  if (ui.targeting === "attack") {
    ui.targetKind = "attack";
    ui.targetTiles = state.units
      .filter((u) => u.alive && u.team === "enemy" && inWeaponRange(unit, unit.x, unit.y, u))
      .map((u) => ({ x: u.x, y: u.y }));
    ui.hint = ui.targetTiles.length
      ? "Choose a foe in the red ring to preview damage. Esc to cancel."
      : "No foe in weapon range — move closer first, or Wait. Esc to cancel.";
  } else if (ui.targeting === "ability") {
    const ability = classOf(unit).ability.id;
    if (ability === "piercing") {
      ui.targetKind = "attack";
      ui.rangeTiles = tilesInRange(unit.x, unit.y, 2, 4);
      ui.targetTiles = state.units
        .filter((u) => u.alive && u.team === "enemy" &&
          manhattan(unit.x, unit.y, u.x, u.y) >= 2 && manhattan(unit.x, unit.y, u.x, u.y) <= 4)
        .map((u) => ({ x: u.x, y: u.y }));
      ui.hint = "Piercing Shot: pick a foe at range 2-4. Terrain cover is ignored.";
    } else if (ability === "nova") {
      ui.targetKind = "nova";
      ui.rangeTiles = null;
      ui.targetTiles = tilesInRange(unit.x, unit.y, 2, 2);
      ui.hint = "Ember Nova: pick a blast centre at range 2. The cross takes 8 damage.";
      if (ui.hover && manhattan(unit.x, unit.y, ui.hover.x, ui.hover.y) === 2) {
        ui.novaPreview = novaTiles(ui.hover.x, ui.hover.y);
      }
    } else if (ability === "mend") {
      ui.targetKind = "heal";
      ui.rangeTiles = tilesInRange(unit.x, unit.y, 0, 2);
      ui.targetTiles = state.units
        .filter((u) => u.alive && u.team === "player" &&
          manhattan(unit.x, unit.y, u.x, u.y) <= 2)
        .map((u) => ({ x: u.x, y: u.y }));
      ui.hint = "Mend: pick an ally in range 2 to heal 12 HP and cleanse slow.";
    }
  } else if (ui.forecast) {
    ui.hint = "Review the forecast, then Confirm (Enter) or Cancel (Esc).";
  } else if (!state.moved && !state.acted) {
    ui.hint = unit.name + ": click a blue tile to move, a foe in the red ring to attack, " +
      "or use " + classOf(unit).ability.name + " (2).";
  } else if (!state.acted) {
    ui.hint = unit.name + " has moved. Attack (1), " + classOf(unit).ability.name +
      " (2), Undo Move, or Wait (E).";
  } else {
    ui.hint = unit.name + " has acted. " +
      (unit.classId === "scout" && unit.cooldown === 0
        ? "Slip Away (2) to move again, or End (E)."
        : "Press E to end the activation.");
  }

  if (ui.hover && ui.moveTiles && ui.moveTiles.has(tileKey(ui.hover.x, ui.hover.y))) {
    ui.pathPreview = pathTo(ui.moveTiles, ui.hover.x, ui.hover.y);
  }
}

// -------------------------------------------------------------- actions

async function animateMove(unit, path) {
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.drawX = from.x + ((to.x - from.x) * s) / steps;
      unit.drawY = from.y + ((to.y - from.y) * s) / steps;
      await wait(16);
    }
    sfx.step();
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.drawX = unit.x;
  unit.drawY = unit.y;
}

async function playerMoveTo(x, y) {
  const unit = activeUnit();
  const reachable = reachableTiles(state.units, unit, state.movePoints);
  const path = pathTo(reachable, x, y);
  if (!path.length) return;
  state.undoPos = { x: unit.x, y: unit.y };
  state.busy = true;
  refreshOverlays();
  await animateMove(unit, path);
  state.moved = true;
  state.busy = false;
  log(unit.name + " moves to " + terrainAt(x, y).name.toLowerCase() + " (" +
    (x + 1) + "," + (y + 1) + ").", COLORS.dim);
  refreshOverlays();
}

function openAttackForecast(attacker, defender, opts = {}, kind = "attack") {
  ui.forecast = {
    kind,
    attackerId: attacker.id,
    defenderId: defender.id,
    opts,
    data: forecastWithCounter(state, attacker, defender, opts),
  };
  ui.targeting = null;
  sfx.select();
  refreshOverlays();
}

async function strikeVisual(attacker, defender, kind) {
  if (attacker.ranged || kind === "piercing") {
    addProjectile(state.fx, attacker, defender,
      attacker.classId === "mage" || attacker.classId === "hexer" ? "#c79bf0" : "#ffe2a8",
      attacker.classId === "mage" || attacker.classId === "hexer" ? "bolt" : "arrow");
    sfx.shoot();
    await wait(300);
  } else {
    const dx = Math.sign(defender.x - attacker.x) * TILE * 0.34;
    const dy = Math.sign(defender.y - attacker.y) * TILE * 0.34;
    attacker.lungeX = dx;
    attacker.lungeY = dy;
    sfx.swing();
    await wait(150);
    attacker.lungeX = 0;
    attacker.lungeY = 0;
  }
}

async function resolveBlow(attacker, defender, opts = {}, kind = "attack") {
  await strikeVisual(attacker, defender, kind);
  const result = rollAttack(state, attacker, defender, opts);
  const atkName = attacker.name;
  const defName = defender.name;
  if (result.hit) {
    defender.flash = 0.4;
    burst(state.fx, defender.x, defender.y,
      defender.team === "player" ? "#8fc6ff" : "#ff9a8a", 18, 150);
    addFloater(state.fx, defender.x, defender.y, "-" + result.damage,
      result.forecast.flanked ? "#ffd95e" : "#ffffff", result.damage >= 12);
    if (result.forecast.flanked) {
      addFloater(state.fx, attacker.x, attacker.y, "FLANK!", "#ffd95e");
    }
    sfx.hit();
    if (defender.classId === "warlord") shakeScreen(state.fx, 7);
    log(atkName + " hits " + defName + " for " + result.damage + " (" +
      result.forecast.hit + "%" + (result.forecast.flanked ? ", flank" : "") + "). " +
      defName + " HP " + defender.hp + "/" + defender.maxHp + ".",
      attacker.team === "player" ? "#bfe3ff" : "#ffc4ba");
    if (attacker.team === "player") state.stats.hits++;
    if (opts.slow && defender.alive) {
      defender.slowed = true;
      addFloater(state.fx, defender.x, defender.y, "SLOWED", "#c9aef5");
      sfx.hex();
      log(defName + " is slowed by the thorn hex (-2 Move).", "#c9aef5");
    }
  } else {
    addFloater(state.fx, defender.x, defender.y,
      "MISS — " + result.missReason + "!", "#ffe28a", true);
    sfx.miss();
    log(atkName + " misses " + defName + " (" + result.forecast.hit +
      "%): " + result.missReason + ".",
      attacker.team === "player" ? "#ffe2a8" : "#bfe3ff");
    if (attacker.team === "player") state.stats.misses++;
  }
  if (!defender.alive) {
    burst(state.fx, defender.x, defender.y, "#ffffff", 30, 190);
    addFloater(state.fx, defender.x, defender.y, defName + " FALLS", "#ffd95e", true);
    sfx.death();
    shakeScreen(state.fx, 5);
    log(defName + " the " + classOf(defender).label + " has fallen!", COLORS.gold);
  }
  await wait(430);
  return result;
}

async function executeAttack(attacker, defender, opts = {}, kind = "attack") {
  state.busy = true;
  ui.forecast = null;
  refreshOverlays();
  const result = await resolveBlow(attacker, defender, opts, kind);
  // Counterattack if the defender stands and the attacker is in reach.
  if (defender.alive && attacker.alive && !opts.noCounter) {
    const range = weaponRange(defender, defender.x, defender.y);
    const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
    if (dist >= range.min && dist <= range.max) {
      log(defender.name + " counterattacks!", COLORS.warn);
      await resolveBlow(defender, attacker, { counter: true });
    }
  }
  state.busy = false;
  return result;
}

async function finishPlayerAction() {
  state.acted = true;
  refreshOverlays();
  if (checkBattleEnd()) return;
  const unit = activeUnit();
  if (unit.classId === "scout" && unit.cooldown === 0 && !state.moved) {
    // Scout attacked from the spot: Slip Away can still reposition.
    return;
  }
  if (unit.classId === "scout" && unit.cooldown === 0 && state.moved) {
    return; // let the player choose Slip Away or End
  }
  await wait(260);
  if (state.phase === "play" && activeUnit() === unit) endActivation();
}

async function confirmForecast() {
  const fc = ui.forecast;
  if (!fc || state.busy) return;
  const attacker = unitById(fc.attackerId);
  const defender = unitById(fc.defenderId);
  ui.forecast = null;

  if (fc.kind === "heal") {
    state.busy = true;
    refreshOverlays();
    const healed = Math.min(fc.heal, defender.maxHp - defender.hp);
    defender.hp += healed;
    defender.slowed = false;
    healSparkles(state.fx, defender.x, defender.y);
    addFloater(state.fx, defender.x, defender.y, "+" + healed + " HP", COLORS.good, true);
    sfx.heal();
    state.stats.healed += healed;
    attacker.cooldown = classOf(attacker).ability.cooldown;
    log(attacker.name + " mends " + defender.name + " for " + healed + " HP.", COLORS.good);
    await wait(520);
    state.busy = false;
    await finishPlayerAction();
    return;
  }

  if (fc.kind === "nova") {
    state.busy = true;
    refreshOverlays();
    sfx.nova();
    shakeScreen(state.fx, 6);
    for (const t of novaTiles(fc.tile.x, fc.tile.y)) {
      if (t.x < 0 || t.y < 0 || t.x > 11 || t.y > 8) continue;
      burst(state.fx, t.x, t.y, "#ffb347", 22, 170);
      emberDrift(state.fx, t.x, t.y);
    }
    await wait(320);
    for (const target of fc.targets) {
      if (!target.alive) continue;
      target.hp = Math.max(0, target.hp - NOVA_DAMAGE);
      target.flash = 0.4;
      addFloater(state.fx, target.x, target.y, "-" + NOVA_DAMAGE, "#ffb347", true);
      log("Ember Nova burns " + target.name + " for " + NOVA_DAMAGE + ". HP " +
        target.hp + "/" + target.maxHp + ".", "#ffd2a8");
      if (target.hp === 0) {
        target.alive = false;
        addFloater(state.fx, target.x, target.y, target.name + " FALLS", "#ffd95e", true);
        log(target.name + " the " + classOf(target).label + " has fallen!", COLORS.gold);
        sfx.death();
      }
    }
    if (fc.targets.length) state.stats.hits++;
    attacker.cooldown = classOf(attacker).ability.cooldown;
    await wait(520);
    state.busy = false;
    await finishPlayerAction();
    return;
  }

  if (fc.kind === "piercing") {
    attacker.cooldown = classOf(attacker).ability.cooldown;
  }
  await executeAttack(attacker, defender, fc.opts, fc.kind);
  await finishPlayerAction();
}

async function useInstantAbility(unit) {
  const ability = classOf(unit).ability;
  if (ability.id === "shieldwall") {
    state.busy = true;
    refreshOverlays();
    const allies = state.units.filter((u) =>
      u.alive && u.team === "player" && u.id !== unit.id &&
      manhattan(unit.x, unit.y, u.x, u.y) === 1);
    for (const ally of allies) {
      ally.buffs = ally.buffs.filter((b) => b.kind !== "shield");
      ally.buffs.push({ kind: "shield", amt: 3, untilRound: state.round + 1 });
      addFloater(state.fx, ally.x, ally.y, "+3 DEF", "#8fc6ff");
      burst(state.fx, ally.x, ally.y, "#8fc6ff", 10, 90);
    }
    addFloater(state.fx, unit.x, unit.y, "SHIELD WALL", "#8fc6ff", true);
    sfx.shield();
    unit.cooldown = ability.cooldown;
    log(unit.name + " raises Shield Wall: " +
      (allies.length ? allies.map((a) => a.name).join(", ") + " gain +3 Def." :
        "no adjacent allies to cover."), "#bfe3ff");
    await wait(520);
    state.busy = false;
    await finishPlayerAction();
  } else if (ability.id === "slipaway") {
    unit.cooldown = ability.cooldown;
    state.moved = false;
    state.movePoints = 4 * 2;
    state.undoPos = null;
    addFloater(state.fx, unit.x, unit.y, "SLIP AWAY", "#ffd2a8", true);
    sfx.select();
    log(unit.name + " slips away: +4 Move this activation.", "#ffd2a8");
    refreshOverlays();
    if (state.acted) {
      ui.hint = unit.name + " slipped away — click a blue tile to reposition, then End (E).";
    }
  }
}

function enterAbilityTargeting(unit) {
  const ability = classOf(unit).ability;
  if (ability.id === "shieldwall" || ability.id === "slipaway") {
    useInstantAbility(unit);
    return;
  }
  ui.targeting = ui.targeting === "ability" ? null : "ability";
  sfx.select();
  refreshOverlays();
}

// -------------------------------------------------------- enemy turns

async function runEnemyActivation(unit) {
  state.busy = true;
  refreshOverlays();
  banner("Enemy activation — " + unit.name + " the " + classOf(unit).label, 1.15);
  await wait(620);
  if (state.phase !== "play" || !unit.alive) { state.busy = false; return; }

  const plan = planActivation(state, unit, state.movePoints);
  if (plan.path.length > 1) {
    await animateMove(unit, plan.path);
    log(unit.name + " advances to " + terrainAt(unit.x, unit.y).name.toLowerCase() +
      " (" + (unit.x + 1) + "," + (unit.y + 1) + ").", COLORS.dim);
  }
  await wait(240);

  if (plan.action.type === "attack") {
    const target = unitById(plan.action.targetId);
    if (target && target.alive) {
      const opts = unit.classId === "hexer" && unit.cooldown === 0 ? { slow: true } : {};
      if (opts.slow) unit.cooldown = classOf(unit).ability.cooldown;
      state.busy = false;
      await executeAttack(unit, target, opts);
    }
  } else if (plan.action.type === "heal") {
    const ally = unitById(plan.action.targetId);
    if (ally && ally.alive) {
      const healed = Math.min(DARK_MEND_HEAL, ally.maxHp - ally.hp);
      ally.hp += healed;
      healSparkles(state.fx, ally.x, ally.y);
      addFloater(state.fx, ally.x, ally.y, "+" + healed + " HP", "#ffb0a6", true);
      sfx.heal();
      unit.cooldown = classOf(unit).ability.cooldown;
      log(unit.name + " dark-mends " + ally.name + " for " + healed + " HP.", "#ffc4ba");
      await wait(520);
    }
  } else {
    log(unit.name + " holds position and watches.", COLORS.dim);
    await wait(320);
  }

  state.busy = false;
  if (checkBattleEnd()) return;
  endActivation();
}

// ---------------------------------------------------------------- input

const api = {
  onHover(tile) {
    ui.hover = tile;
    ui.hoverTile = tile;
    if (tile) ui.cursor = tile;
    if (!state.busy) refreshOverlays();
  },
  onCursor(x, y) {
    ui.cursor = { x, y };
    ui.hover = { x, y };
    ui.hoverTile = { x, y };
    sfx.select();
    refreshOverlays();
  },
  onTile(x, y) {
    if (ui.help) return;
    if (state.phase !== "play" || state.busy) return;
    const unit = activeUnit();
    if (!unit || unit.team !== "player") return;
    ui.cursor = { x, y };
    ui.hoverTile = { x, y };
    const clicked = unitAt(state.units, x, y);

    if (ui.forecast) return; // confirm/cancel first

    if (ui.targeting === "ability") {
      const ability = classOf(unit).ability.id;
      if (ability === "piercing" && clicked && clicked.team === "enemy") {
        const d = manhattan(unit.x, unit.y, x, y);
        if (d >= 2 && d <= 4) {
          openAttackForecast(unit, clicked,
            { ignoreTerrain: true, bonusDmg: 2, bonusLabel: "Piercing Shot" }, "piercing");
          return;
        }
      }
      if (ability === "nova" && manhattan(unit.x, unit.y, x, y) === 2) {
        const tiles = novaTiles(x, y);
        const targets = state.units.filter((u) =>
          u.alive && u.team === "enemy" && tiles.some((t) => t.x === u.x && t.y === u.y));
        ui.forecast = {
          kind: "nova", attackerId: unit.id, defenderId: unit.id,
          tile: { x, y }, targets,
        };
        ui.targeting = null;
        ui.novaPreview = tiles;
        sfx.select();
        refreshOverlays();
        ui.novaPreview = tiles;
        return;
      }
      if (ability === "mend" && clicked && clicked.team === "player" &&
          manhattan(unit.x, unit.y, x, y) <= 2) {
        ui.forecast = {
          kind: "heal", attackerId: unit.id, defenderId: clicked.id, heal: MEND_HEAL,
        };
        ui.targeting = null;
        sfx.select();
        refreshOverlays();
        return;
      }
      ui.targeting = null;
      refreshOverlays();
      return;
    }

    if (clicked && clicked.team === "enemy" && !state.acted) {
      if (inWeaponRange(unit, unit.x, unit.y, clicked)) {
        openAttackForecast(unit, clicked);
      } else {
        ui.inspectId = clicked.id;
        log(clicked.name + " is out of " + unit.name + "'s range. Move closer or use an ability.",
          COLORS.warn);
        refreshOverlays();
      }
      return;
    }
    if (clicked && clicked.team === "player" && clicked.id !== unit.id) {
      if (unit.classId === "cleric" && !state.acted && unit.cooldown === 0 &&
          manhattan(unit.x, unit.y, x, y) <= 2 && clicked.hp < clicked.maxHp) {
        ui.forecast = {
          kind: "heal", attackerId: unit.id, defenderId: clicked.id, heal: MEND_HEAL,
        };
        refreshOverlays();
        return;
      }
      ui.inspectId = clicked.id;
      sfx.select();
      refreshOverlays();
      return;
    }
    if (!state.moved && !clicked) {
      const reachable = reachableTiles(state.units, unit, state.movePoints);
      if (reachable.has(tileKey(x, y))) {
        playerMoveTo(x, y);
        return;
      }
    }
    ui.inspectId = clicked ? clicked.id : null;
    refreshOverlays();
  },
  onButton(id) {
    const unit = activeUnit();
    if (id === "help" || id === "closehelp") {
      ui.help = !ui.help;
      sfx.select();
      refreshOverlays();
    } else if (id === "mute") {
      ui.muted = sfx.toggleMute();
    } else if (id === "restart" || id === "again") {
      restart();
    } else if (id === "confirm") {
      confirmForecast();
    } else if (id === "cancel") {
      ui.forecast = null;
      ui.novaPreview = null;
      refreshOverlays();
    } else if (!unit || unit.team !== "player" || state.busy) {
      return;
    } else if (id === "end") {
      if (!ui.forecast) endActivation();
    } else if (id === "attack" && !state.acted) {
      ui.targeting = ui.targeting === "attack" ? null : "attack";
      sfx.select();
      refreshOverlays();
    } else if (id === "ability" && unit.cooldown === 0 &&
               (!state.acted || classOf(unit).ability.id === "slipaway")) {
      enterAbilityTargeting(unit);
    } else if (id === "undo" && state.moved && !state.acted && state.undoPos) {
      unit.x = state.undoPos.x;
      unit.y = state.undoPos.y;
      unit.drawX = unit.x;
      unit.drawY = unit.y;
      state.moved = false;
      state.undoPos = null;
      log(unit.name + " steps back. Choose another move.", COLORS.dim);
      refreshOverlays();
    }
  },
  onCommand(command) {
    const unit = activeUnit();
    if (command === "help") api.onButton("help");
    else if (command === "mute") api.onButton("mute");
    else if (command === "restart") restart();
    else if (command === "confirm") {
      if (ui.forecast) confirmForecast();
      else if (ui.cursor) api.onTile(ui.cursor.x, ui.cursor.y);
    } else if (command === "cancel") {
      if (ui.help) { ui.help = false; refreshOverlays(); }
      else if (ui.forecast) { ui.forecast = null; ui.novaPreview = null; refreshOverlays(); }
      else if (ui.targeting) { ui.targeting = null; refreshOverlays(); }
      else { ui.inspectId = null; refreshOverlays(); }
    } else if (command === "inspect") {
      const party = state.units.filter((u) => u.alive && u.team === "player");
      const idx = party.findIndex((u) => u.id === ui.inspectId);
      const next = party[(idx + 1) % party.length];
      if (next) {
        ui.inspectId = next.id;
        ui.cursor = { x: next.x, y: next.y };
        sfx.select();
        refreshOverlays();
      }
    } else if (!unit || unit.team !== "player" || state.busy || state.phase !== "play") {
      return;
    } else if (command === "end") api.onButton("end");
    else if (command === "attack") api.onButton("attack");
    else if (command === "ability") api.onButton("ability");
  },
};

function restart() {
  state = newBattle(query.seed);
  ui.help = false;
  ui.forecast = null;
  ui.targeting = null;
  ui.inspectId = null;
  log("The company crosses at Thornford. Defeat the Thornbanner warband!", COLORS.gold);
  banner("Round 1 — defeat the warband!", 1.6);
  startRound(true);
}

// Helpers handed to shots.js so screenshots stage real game states
// through the game's own functions.
const stageApi = {
  refreshOverlays,
  log,
  banner,
  unitById,
  openAttackForecast,
  endActivation,
  checkBattleEnd,
  setActive(unit) {
    const idx = state.order.indexOf(unit.id);
    if (idx >= 0) state.turnIdx = idx;
    state.activeId = unit.id;
    state.moved = false;
    state.acted = false;
    state.movePoints = unit.move * 2;
    ui.cursor = { x: unit.x, y: unit.y };
    refreshOverlays();
  },
  teleport(unit, x, y) {
    unit.x = x;
    unit.y = y;
    unit.drawX = x;
    unit.drawY = y;
  },
};

function frame(nowMs) {
  const time = nowMs / 1000;
  const dt = Math.min(0.05, frame.last ? time - frame.last : 0.016);
  frame.last = time;
  updateEffects(state.fx, dt);
  for (const u of state.units) u.flash = Math.max(0, u.flash - dt);

  ui.buttons = [];
  ctx.save();
  if (state.fx.shake > 0) {
    ctx.translate(
      Math.sin(time * 71) * state.fx.shake,
      Math.cos(time * 83) * state.fx.shake * 0.7
    );
  }
  drawBoard(ctx, state, ui, time);
  drawEffects(ctx, state.fx);
  ctx.restore();

  drawTopBar(ctx, state, ui);
  drawTurnOrder(ctx, state, ui);
  drawUnitCard(ctx, state, ui);
  drawForecastOrLog(ctx, state, ui);
  drawActionBar(ctx, state, ui);
  drawLegend(ctx);
  drawBanner(ctx, ui, time);
  drawHelp(ctx, ui);
  drawEndScreen(ctx, state, ui);
  requestAnimationFrame(frame);
}

state = newBattle(query.seed);
attachInput(canvas, ui, api);
log("The company crosses at Thornford. Defeat the Thornbanner warband!", COLORS.gold);
log("Blue tiles = move. Red ring = weapon range. Flank for +15 hit.", COLORS.dim);
startRound(true);
if (query.shot >= 1 && query.shot <= 4) {
  ui.staging = true;
  stageShot(state, ui, stageApi, query.shot);
}
canvas.focus();
requestAnimationFrame(frame);

// Harmless test hook: lets automated play-tests read state and drive
// the same intents a player would. It changes nothing by itself.
window.__thornbanner = {
  get state() { return state; },
  ui,
  api,
  stageApi,
  restart,
};
