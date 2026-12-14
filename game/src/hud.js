// hud.js — everything around the board: top bar, initiative turn order,
// unit card, damage forecast, battle log, action buttons, terrain legend
// and the help / victory / defeat overlays. Text is large and plain so
// the whole battle reads at a glance, even shrunk.

import { COLORS, PANEL_X, PANEL_W, ENRAGE_ROUND } from "./config.js";
import { terrainAt, LEGEND, TERRAIN } from "./terrain.js";
import { classOf } from "./units.js";
import { effectiveAtk, effectiveDef } from "./combat.js";
import { roundRect } from "./render.js";

const FONT = "'Segoe UI', Arial, sans-serif";

function panel(ctx, x, y, w, h, title) {
  ctx.save();
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = "800 15px " + FONT;
    ctx.textAlign = "left";
    ctx.fillText(title, x + 14, y + 22);
  }
  ctx.restore();
}

function button(ctx, ui, id, x, y, w, h, label, opts = {}) {
  const disabled = !!opts.disabled;
  ui.buttons.push({ id, x, y, w, h, disabled });
  ctx.save();
  ctx.fillStyle = disabled ? "#2a3644" : opts.primary ? "#8a6410" : "#2e4359";
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = disabled ? "#3a4a5c" : opts.primary ? COLORS.gold : "#5b7d9e";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = disabled ? "#71879c" : "#ffffff";
  ctx.font = "800 " + (opts.fontSize || 16) + "px " + FONT;
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + h / 2 + 6);
  ctx.restore();
}

export function drawTopBar(ctx, state, ui) {
  ctx.save();
  ctx.fillStyle = "#141e29";
  ctx.fillRect(0, 0, 1280, 56);
  ctx.strokeStyle = "#33475e";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(1280, 56);
  ctx.stroke();

  // Thorn banner mark
  ctx.fillStyle = COLORS.enemy;
  ctx.beginPath();
  ctx.moveTo(20, 10);
  ctx.lineTo(20, 46);
  ctx.lineTo(52, 38);
  ctx.lineTo(44, 28);
  ctx.lineTo(52, 18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#e8dcc0";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(20, 8);
  ctx.lineTo(20, 48);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 25px " + FONT;
  ctx.fillText("THORNBANNER TACTICS", 62, 30);
  ctx.fillStyle = COLORS.dim;
  ctx.font = "600 14.5px " + FONT;
  const enrage = state.round >= ENRAGE_ROUND ? "  •  WARLORD ENRAGED +3 Atk" : "";
  ctx.fillText(
    "Objective: defeat the Thornbanner warband  •  Round " + state.round + enrage,
    62, 50
  );

  const foesLeft = state.units.filter((u) => u.alive && u.team === "enemy").length;
  const partyLeft = state.units.filter((u) => u.alive && u.team === "player").length;
  ctx.font = "800 16px " + FONT;
  ctx.fillStyle = COLORS.player;
  ctx.fillText("Company " + partyLeft + "/5", 700, 35);
  ctx.fillStyle = COLORS.enemy;
  ctx.fillText("Warband " + foesLeft + "/7", 830, 35);

  button(ctx, ui, "end", 952, 9, 118, 38, "Wait / End (E)", {
    disabled: !ui.canAct, fontSize: 14.5,
  });
  button(ctx, ui, "help", 1080, 9, 84, 38, "Help (H)", { fontSize: 14.5 });
  button(ctx, ui, "mute", 1174, 9, 88, 38, ui.muted ? "Sound Off" : "Sound On", {
    fontSize: 14.5,
  });
  ctx.restore();
}

export function drawTurnOrder(ctx, state, ui) {
  const x = PANEL_X;
  const y = 66;
  const h = 330;
  panel(ctx, x, y, PANEL_W, h, "TURN ORDER  —  fastest acts first");
  ctx.save();
  ctx.fillStyle = COLORS.dim;
  ctx.font = "600 13px " + FONT;
  ctx.textAlign = "right";
  ctx.fillText("Speed decides", x + PANEL_W - 14, y + 22);

  const rowH = 24.5;
  let rowY = y + 34;
  for (const id of state.order) {
    const unit = state.units.find((u) => u.id === id);
    if (!unit) continue;
    const isActive = state.activeId === unit.id && state.phase === "play";
    const dead = !unit.alive;
    if (isActive) {
      ctx.fillStyle = "rgba(233,185,73,0.22)";
      roundRect(ctx, x + 8, rowY - 2, PANEL_W - 16, rowH, 6);
      ctx.fill();
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.globalAlpha = dead ? 0.38 : unit.acted && !isActive ? 0.55 : 1;

    // Class chip
    const c = classOf(unit);
    ctx.fillStyle = unit.team === "player" ? COLORS.playerDark : COLORS.enemyDark;
    roundRect(ctx, x + 14, rowY + 1, 24, 20, 5);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 13px " + FONT;
    ctx.textAlign = "center";
    ctx.fillText(c.glyph, x + 26, rowY + 16);

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = (isActive ? "900 " : "700 ") + "15.5px " + FONT;
    const nameText = unit.name + " · " + c.label;
    ctx.fillText(dead ? nameText + "  (fallen)" : nameText, x + 46, rowY + 16);

    ctx.fillStyle = COLORS.dim;
    ctx.font = "700 13px " + FONT;
    ctx.fillText("Spd " + unit.spd, x + 300, rowY + 16);

    // Mini HP bar
    const barX = x + 352;
    const barW = 78;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    roundRect(ctx, barX, rowY + 4, barW, 12, 3);
    ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = unit.team === "player" ? "#57d98a" : "#ff7a6e";
    if (frac > 0) {
      roundRect(ctx, barX, rowY + 4, barW * frac, 12, 3);
      ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 11px " + FONT;
    ctx.textAlign = "center";
    ctx.fillText(unit.hp + "/" + unit.maxHp, barX + barW / 2, rowY + 14.5);

    if (isActive) {
      ctx.fillStyle = COLORS.gold;
      ctx.font = "900 14px " + FONT;
      ctx.textAlign = "left";
      ctx.fillText("▶", x + PANEL_W - 30, rowY + 16);
    } else if (unit.acted && !dead) {
      ctx.fillStyle = COLORS.faint;
      ctx.font = "800 13px " + FONT;
      ctx.fillText("✓", x + PANEL_W - 28, rowY + 16);
    }
    ctx.globalAlpha = 1;
    rowY += rowH;
  }
  ctx.restore();
}

export function drawUnitCard(ctx, state, ui) {
  const x = PANEL_X;
  const y = 404;
  const h = 146;
  const unit = ui.cardUnit;
  panel(ctx, x, y, PANEL_W, h, unit && unit.id !== state.activeId ? "INSPECTING" : "ACTIVE UNIT");
  if (!unit) return;
  const c = classOf(unit);
  ctx.save();

  ctx.fillStyle = unit.team === "player" ? COLORS.playerDark : COLORS.enemyDark;
  roundRect(ctx, x + 14, y + 34, 52, 52, 9);
  ctx.fill();
  ctx.strokeStyle = c.color;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px " + FONT;
  ctx.textAlign = "center";
  ctx.fillText(c.glyph, x + 40, y + 71);

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 23px " + FONT;
  ctx.fillText(unit.name + " the " + c.label, x + 78, y + 56);
  ctx.fillStyle = unit.team === "player" ? "#8fc6ff" : "#ffb0a6";
  ctx.font = "700 14.5px " + FONT;
  const status = [
    unit.slowed ? "SLOWED -2 Move" : "",
    unit.buffs.some((b) => b.kind === "shield" && state.round <= b.untilRound)
      ? "SHIELD WALL +3 Def" : "",
  ].filter(Boolean).join("  •  ");
  ctx.fillText(
    (unit.team === "player" ? "Banner Company" : "Thornbanner Warband") +
      (status ? "  •  " + status : ""),
    x + 78, y + 78
  );

  const rangeText = unit.minRange === unit.maxRange
    ? String(unit.maxRange)
    : unit.minRange + "-" + unit.maxRange;
  const stats = [
    ["HP", unit.hp + "/" + unit.maxHp],
    ["Move", String(unit.move)],
    ["Range", rangeText],
    ["Atk", String(effectiveAtk(state.units, unit, state.round))],
    ["Def", String(effectiveDef(unit, state.round))],
    ["Spd", String(unit.spd)],
  ];
  let sx = x + 14;
  for (const [label, value] of stats) {
    ctx.fillStyle = COLORS.panelSoft;
    roundRect(ctx, sx, y + 94, 70, 42, 7);
    ctx.fill();
    ctx.fillStyle = COLORS.dim;
    ctx.font = "800 12px " + FONT;
    ctx.textAlign = "center";
    ctx.fillText(label, sx + 35, y + 110);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 19px " + FONT;
    ctx.fillText(value, sx + 35, y + 131);
    sx += 76;
  }
  ctx.restore();
}

export function drawForecastOrLog(ctx, state, ui) {
  const x = PANEL_X;
  const y = 558;
  const h = 234;
  if (ui.forecast) drawForecast(ctx, state, ui, x, y, h);
  else drawLog(ctx, state, ui, x, y, h);
}

function drawForecast(ctx, state, ui, x, y, h) {
  const fc = ui.forecast;
  panel(ctx, x, y, PANEL_W, h, "DAMAGE FORECAST — confirm the attack?");
  ctx.save();
  const atk = state.units.find((u) => u.id === fc.attackerId);
  const def = state.units.find((u) => u.id === fc.defenderId);

  ctx.textAlign = "left";
  if (fc.kind === "heal") {
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 21px " + FONT;
    ctx.fillText(atk.name + " mends " + def.name, x + 16, y + 58);
    ctx.fillStyle = COLORS.good;
    ctx.font = "900 30px " + FONT;
    ctx.fillText("+" + fc.heal + " HP", x + 16, y + 98);
    ctx.fillStyle = COLORS.dim;
    ctx.font = "600 15.5px " + FONT;
    ctx.fillText(def.name + ": " + def.hp + " → " +
      Math.min(def.maxHp, def.hp + fc.heal) + " HP, slow cleansed.", x + 16, y + 128);
  } else if (fc.kind === "nova") {
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 21px " + FONT;
    ctx.fillText(atk.name + " unleashes Ember Nova", x + 16, y + 58);
    ctx.fillStyle = "#ffb347";
    ctx.font = "900 30px " + FONT;
    ctx.fillText("8 damage, cross blast", x + 16, y + 98);
    ctx.fillStyle = COLORS.dim;
    ctx.font = "600 15.5px " + FONT;
    const names = fc.targets.length
      ? fc.targets.map((t) => t.name + " (" + t.hp + " HP)").join(", ")
      : "No foes in the blast — pick another tile.";
    wrapText(ctx, "Catches: " + names, x + 16, y + 128, PANEL_W - 32, 20);
  } else {
    const main = fc.data.main;
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 21px " + FONT;
    ctx.fillText(
      atk.name + " (" + classOf(atk).label + ")  →  " + def.name + " (" + classOf(def).label + ")",
      x + 16, y + 56
    );
    ctx.fillStyle = main.hit >= 80 ? COLORS.good : main.hit >= 55 ? COLORS.warn : COLORS.bad;
    ctx.font = "900 34px " + FONT;
    ctx.fillText(main.hit + "% hit", x + 16, y + 94);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(main.dmgMin + "-" + main.dmgMax + " dmg", x + 196, y + 94);
    ctx.fillStyle = main.lethal ? COLORS.bad : COLORS.dim;
    ctx.font = "800 15px " + FONT;
    ctx.textAlign = "right";
    ctx.fillText(
      def.name + " HP " + def.hp + "/" + def.maxHp + (main.lethal ? " • CAN KILL" : ""),
      x + PANEL_W - 16, y + 114
    );
    ctx.textAlign = "left";

    let lineY = y + 114;
    ctx.font = "600 15px " + FONT;
    if (main.mods.length === 0) {
      ctx.fillStyle = COLORS.dim;
      ctx.fillText("No modifiers — clean shot.", x + 16, lineY);
      lineY += 18;
    }
    for (const mod of main.mods.slice(0, 3)) {
      ctx.fillStyle = COLORS.warn;
      ctx.fillText("• " + mod.label + ": " + mod.value, x + 16, lineY);
      lineY += 18;
    }
    if (fc.data.counter) {
      const c = fc.data.counter;
      ctx.fillStyle = COLORS.bad;
      ctx.font = "800 15.5px " + FONT;
      ctx.fillText(
        "Counterattack: " + def.name + " strikes back, " + c.hit + "% for " +
          c.dmgMin + "-" + c.dmgMax + " dmg",
        x + 16, lineY + 2
      );
    } else {
      ctx.fillStyle = COLORS.good;
      ctx.font = "800 15.5px " + FONT;
      ctx.fillText("No counterattack — out of their range.", x + 16, lineY + 2);
    }
  }

  button(ctx, ui, "confirm", x + 16, y + h - 56, 210, 44, "Confirm  (Enter)", {
    primary: true, fontSize: 17,
  });
  button(ctx, ui, "cancel", x + 242, y + h - 56, 210, 44, "Cancel  (Esc)", {
    fontSize: 17,
  });
  ctx.restore();
}

function drawLog(ctx, state, ui, x, y, h) {
  panel(ctx, x, y, PANEL_W, h, "BATTLE LOG");
  ctx.save();
  ctx.textAlign = "left";

  // Terrain tooltip for the hovered / cursor tile
  if (ui.hoverTile) {
    const ground = terrainAt(ui.hoverTile.x, ui.hoverTile.y);
    ctx.fillStyle = COLORS.panelSoft;
    roundRect(ctx, x + 12, y + 32, PANEL_W - 24, 44, 7);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 16px " + FONT;
    ctx.fillText(
      ground.name + "  (" + (ui.hoverTile.x + 1) + "," + (ui.hoverTile.y + 1) + ")",
      x + 24, y + 52
    );
    ctx.fillStyle = COLORS.dim;
    ctx.font = "600 14px " + FONT;
    ctx.fillText(ground.blurb, x + 24, y + 70);
  }

  const lines = state.log.slice(-6);
  let lineY = y + (ui.hoverTile ? 104 : 58);
  ctx.font = "600 15px " + FONT;
  for (const entry of lines) {
    ctx.fillStyle = entry.color || COLORS.ink;
    wrapText(ctx, entry.text, x + 16, lineY, PANEL_W - 32, 19);
    lineY += entry.text.length > 52 ? 40 : 23;
    if (lineY > y + h - 14) break;
  }
  ctx.restore();
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let cy = y;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

export function drawActionBar(ctx, state, ui) {
  const y = 648;
  ctx.save();
  const unit = ui.activeUnit;
  const ability = unit ? classOf(unit).ability : null;
  const cd = unit ? unit.cooldown : 0;
  button(ctx, ui, "attack", 18, y, 168, 46,
    ui.targeting === "attack" ? "Pick a foe…" : "Attack (1)",
    { disabled: !ui.canAct || ui.acted, primary: ui.targeting === "attack" });
  const slipReady = ability && ability.id === "slipaway";
  button(ctx, ui, "ability", 196, y, 252, 46,
    ability ? ability.name + (cd > 0 ? "  (cd " + cd + ")" : "  (2)") : "Ability (2)",
    {
      disabled: !ui.canAct || cd > 0 || (ui.acted && !slipReady),
      primary: ui.targeting === "ability",
    });
  button(ctx, ui, "undo", 458, y, 150, 46, "Undo Move",
    { disabled: !ui.canAct || !ui.moved || ui.acted });
  button(ctx, ui, "restart", 618, y, 156, 46, "Restart (R)", {});

  ctx.fillStyle = COLORS.dim;
  ctx.font = "600 14.5px " + FONT;
  ctx.textAlign = "left";
  let hint = ui.hint || "";
  ctx.fillText(hint, 18, y + 72);
  ctx.restore();
}

export function drawLegend(ctx) {
  const y = 728;
  ctx.save();
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, 18, y, 756, 60, 9);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const swatches = {
    ".": "#7fae56", "=": "#c9b083", F: "#2c5a33", H: "#a8a06a",
    R: "#8d8a7d", "~": "#3d7ea6", S: "#57d98a", T: "#7a6a72",
  };
  let lx = 30;
  let ly = y + 24;
  ctx.font = "600 13.5px " + FONT;
  ctx.textAlign = "left";
  LEGEND.forEach((item, i) => {
    if (i === 4) { lx = 30; ly = y + 48; }
    ctx.fillStyle = swatches[item.ch];
    roundRect(ctx, lx, ly - 12, 16, 16, 3);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(item.label, lx + 21, ly + 1);
    lx += 21 + ctx.measureText(item.label).width + 22;
    void TERRAIN;
  });

  // Overlay key on the right of the strip
  ctx.fillStyle = COLORS.moveTile;
  roundRect(ctx, 588, y + 12, 18, 18, 3);
  ctx.fill();
  ctx.strokeStyle = COLORS.moveEdge;
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.fillText("blue = move", 612, y + 26);
  ctx.fillStyle = COLORS.rangeTile;
  roundRect(ctx, 588, y + 36, 18, 18, 3);
  ctx.fill();
  ctx.strokeStyle = COLORS.rangeEdge;
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.fillText("red = weapon range", 612, y + 50);
  ctx.restore();
}

export function drawBanner(ctx, ui, time) {
  if (!ui.banner || time > ui.banner.until) return;
  const remain = ui.banner.until - time;
  const alpha = Math.min(1, remain / 0.35, (ui.banner.ttl - remain) / 0.2 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = "900 30px " + FONT;
  const w = ctx.measureText(ui.banner.text).width + 56;
  const x = 18 + (756 - w) / 2;
  ctx.fillStyle = "rgba(14,22,32,0.9)";
  roundRect(ctx, x, 84, w, 52, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(ui.banner.text, x + w / 2, 119);
  ctx.restore();
}

export function drawHelp(ctx, ui) {
  if (!ui.help) return;
  ctx.save();
  ctx.fillStyle = "rgba(8,12,18,0.78)";
  ctx.fillRect(0, 0, 1280, 800);
  const x = 240;
  const y = 70;
  const w = 800;
  const h = 660;
  ctx.fillStyle = "#1b2836";
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px " + FONT;
  ctx.fillText("How to play Thornbanner Tactics", x + 36, y + 52);
  ctx.fillStyle = COLORS.dim;
  ctx.font = "600 16.5px " + FONT;
  const lines = [
    "Defeat all 7 of the Thornbanner warband. If your 5 fall, you lose.",
    "Units act in Speed order (TURN ORDER, right). On a unit's activation:",
    "move along the blue tiles, then take ONE action — attack, ability,",
    "heal or wait. Attacking first forfeits the move (Scout can Slip Away).",
    "",
    "Click a red-ringed foe to see the DAMAGE FORECAST: hit chance,",
    "damage range, terrain and flank modifiers, and any counterattack.",
    "Confirm with the button or Enter; cancel with Esc.",
    "",
    "Flanking: attack with an ally on the far side of the foe for",
    "+15 hit and +2 damage. Pip the Scout deals +4 more (backstab).",
    "Forest and ruins give cover; hills extend ranged weapons; the",
    "shrine and keep heal units that start their activation on them.",
    "The Warlord's rally gives nearby warband +2 Atk — and in round 12",
    "he enrages for +3 Atk. Finish it before then!",
    "",
    "Controls: mouse click select / move / target · arrows or WASD move",
    "the cursor · Enter confirm · Esc cancel · 1 attack · 2 ability ·",
    "E wait/end · Tab inspect next ally · H help · M mute · R restart.",
    "",
    "Company: Bram (Knight, Shield Wall), Wren (Archer, Piercing Shot),",
    "Sella (Mage, Ember Nova), Odile (Cleric, Mend), Pip (Scout, Slip Away).",
  ];
  let ly = y + 92;
  for (const line of lines) {
    ctx.fillText(line, x + 36, ly);
    ly += 24.5;
  }
  button(ctx, ui, "closehelp", x + w / 2 - 110, y + h - 66, 220, 46, "Back to battle (H)", {
    primary: true,
  });
  ctx.restore();
}

export function drawEndScreen(ctx, state, ui) {
  if (state.phase !== "over") return;
  ctx.save();
  ctx.fillStyle = "rgba(8,12,18,0.66)";
  ctx.fillRect(0, 0, 1280, 800);
  const won = state.winner === "player";
  const x = 340;
  const y = 210;
  const w = 600;
  const h = 360;
  ctx.fillStyle = "#1b2836";
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = won ? COLORS.gold : COLORS.enemy;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = won ? COLORS.gold : "#ffb0a6";
  ctx.font = "900 54px " + FONT;
  ctx.fillText(won ? "VICTORY!" : "DEFEAT", x + w / 2, y + 88);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 20px " + FONT;
  ctx.fillText(
    won
      ? "The Thornbanner warband is broken at Thornford."
      : "The company has fallen. The banner still stands…",
    x + w / 2, y + 130
  );

  const standing = state.units.filter((u) => u.alive && u.team === "player");
  const foesLeft = state.units.filter((u) => u.alive && u.team === "enemy").length;
  ctx.fillStyle = COLORS.dim;
  ctx.font = "600 18px " + FONT;
  ctx.fillText("Rounds fought: " + state.round, x + w / 2, y + 182);
  ctx.fillText(
    "Company standing: " + standing.length + "/5" +
      (standing.length ? "  (" + standing.map((u) => u.name).join(", ") + ")" : ""),
    x + w / 2, y + 214
  );
  ctx.fillText("Warband remaining: " + foesLeft + "/7", x + w / 2, y + 246);
  ctx.fillText(
    "Blows landed: " + state.stats.hits + "  •  Misses: " + state.stats.misses +
      "  •  Healed: " + state.stats.healed + " HP",
    x + w / 2, y + 278
  );

  button(ctx, ui, "again", x + w / 2 - 130, y + h - 74, 260, 50,
    won ? "Play Again (R)" : "Try Again (R)", { primary: true, fontSize: 19 });
  ctx.restore();
}
