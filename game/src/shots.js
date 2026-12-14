// shots.js — screenshot staging (?shot=1..4&seed=7).
// Each shot sets up a real mid-battle state through the game's own
// functions — teleports, initiative, forecasts, targeting, the end
// screen — so screenshots are honest renders of actual play states.

import { COLORS } from "./config.js";
import { novaTiles } from "./combat.js";

function byName(state, name) {
  return state.units.find((u) => u.name === name);
}

function place(state, api, name, x, y, hp) {
  const unit = byName(state, name);
  api.teleport(unit, x, y);
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

function markActedBefore(state, active) {
  const idx = state.order.indexOf(active.id);
  state.order.forEach((id, i) => {
    const unit = state.units.find((u) => u.id === id);
    if (unit) unit.acted = i < idx;
  });
}

// A shared mid-battle layout on the bridge and east bank, round 3.
function midBattle(state, api) {
  state.round = 3;
  place(state, api, "Bram", 7, 4, 29);
  place(state, api, "Wren", 6, 3, 22);
  place(state, api, "Sella", 4, 5, 17);
  place(state, api, "Odile", 4, 3, 24);
  place(state, api, "Pip", 8, 4, 19);
  place(state, api, "Malachar", 11, 3, 38);
  place(state, api, "Ghor", 9, 4, 31);
  place(state, api, "Rusk", 8, 3, 15);
  place(state, api, "Vetch", 8, 5, 24);
  place(state, api, "Vex", 10, 2, 20);
  place(state, api, "Sorrel", 11, 6, 21);
  place(state, api, "Mother Yew", 11, 5, 20);
  state.log = [];
  api.log("— Round 3 — Pip darts across the bridge.", COLORS.gold);
  api.log("Pip hits Rusk for 9 (85%). Rusk HP 15/24.", "#bfe3ff");
  api.log("Rusk hits Pip for 5 (85%). Pip HP 19/24.", "#ffc4ba");
  api.log("Vetch advances to plains (9,6).", COLORS.dim);
}

export function stageShot(state, ui, api, shot) {
  if (shot === 1) {
    // Cover: Wren the Archer active — blue move tiles, red weapon ring,
    // path preview, full turn order, warband holding the east bank.
    midBattle(state, api);
    const wren = byName(state, "Wren");
    markActedBefore(state, wren);
    ui.hover = { x: 6, y: 5 };
    ui.hoverTile = { x: 6, y: 5 };
    api.setActive(wren);
    ui.banner = null;
  } else if (shot === 2) {
    // Damage forecast: Bram flanks Malachar in the ruins with Pip,
    // terrain cover and the counterattack all priced in.
    midBattle(state, api);
    state.round = 4;
    place(state, api, "Malachar", 9, 2, 26);
    place(state, api, "Bram", 8, 2, 24);
    place(state, api, "Pip", 10, 2, 19);
    place(state, api, "Vex", 10, 1, 14);
    place(state, api, "Wren", 6, 3, 18);
    const bram = byName(state, "Bram");
    bram.buffs.push({ kind: "shield", amt: 3, untilRound: state.round + 1 });
    markActedBefore(state, bram);
    api.setActive(bram);
    state.moved = true;
    ui.hover = { x: 9, y: 2 };
    ui.hoverTile = { x: 9, y: 2 };
    api.log("Pip slips behind Malachar — flank ready!", COLORS.gold);
    api.openAttackForecast(bram, byName(state, "Malachar"));
    ui.banner = null;
  } else if (shot === 3) {
    // Ember Nova targeting: Sella on the bridge, blast cross catching
    // four of the warband bunched at the east end.
    midBattle(state, api);
    place(state, api, "Sella", 7, 4, 17);
    place(state, api, "Bram", 6, 4, 29);
    place(state, api, "Ghor", 9, 4, 24);
    place(state, api, "Rusk", 9, 3, 15);
    place(state, api, "Vetch", 9, 5, 18);
    place(state, api, "Malachar", 10, 4, 34);
    place(state, api, "Pip", 8, 6, 19);
    const sella = byName(state, "Sella");
    markActedBefore(state, sella);
    api.setActive(sella);
    state.moved = true;
    ui.targeting = "ability";
    ui.hover = { x: 9, y: 4 };
    ui.hoverTile = { x: 9, y: 4 };
    api.log("The warband bunches at the bridge end…", COLORS.warn);
    api.refreshOverlays();
    ui.novaPreview = novaTiles(9, 4);
    ui.banner = null;
  } else if (shot === 4) {
    // Victory screen over the taken keep.
    midBattle(state, api);
    state.round = 6;
    place(state, api, "Bram", 10, 3, 18);
    place(state, api, "Wren", 8, 3, 14);
    place(state, api, "Sella", 8, 5, 11);
    place(state, api, "Odile", 9, 4, 20);
    const pip = place(state, api, "Pip", 9, 2, 0);
    pip.alive = false;
    for (const unit of state.units) {
      if (unit.team === "enemy") {
        unit.hp = 0;
        unit.alive = false;
      }
    }
    state.stats = { hits: 21, misses: 4, healed: 31 };
    state.log = [];
    api.log("Wren's Piercing Shot hits Malachar for 11 (98%).", "#bfe3ff");
    api.log("Malachar the Warlord has fallen!", COLORS.gold);
    api.checkBattleEnd();
    ui.banner = null;
    api.refreshOverlays();
  }
}
