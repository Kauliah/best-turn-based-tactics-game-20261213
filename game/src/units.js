// units.js — class definitions and the two rosters that meet at Thornford.
// Every class has a distinct silhouette, colour and job on the field.

export const CLASSES = {
  knight: {
    label: "Knight", glyph: "K", hp: 34, move: 4, minRange: 1, maxRange: 1,
    atk: 11, def: 5, spd: 6, ranged: false, color: "#7fb2e5", trim: "#e9b949",
    ability: {
      id: "shieldwall", name: "Shield Wall", cooldown: 3,
      desc: "Adjacent allies gain +3 Def until next round.",
    },
    blurb: "Armoured anchor. Holds the bridge.",
  },
  archer: {
    label: "Archer", glyph: "A", hp: 22, move: 5, minRange: 2, maxRange: 3,
    atk: 9, def: 2, spd: 9, ranged: true, color: "#8fd07a", trim: "#2f6b2f",
    ability: {
      id: "piercing", name: "Piercing Shot", cooldown: 3,
      desc: "Range 2-4 shot, +2 damage, ignores terrain cover.",
    },
    blurb: "Longbow. Deadly from a hill.",
  },
  mage: {
    label: "Mage", glyph: "M", hp: 20, move: 4, minRange: 2, maxRange: 2,
    atk: 11, def: 1, spd: 7, ranged: true, color: "#c79bf0", trim: "#5b2d8e",
    ability: {
      id: "nova", name: "Ember Nova", cooldown: 3,
      desc: "Blast a cross of tiles at range 2: 8 damage to foes.",
    },
    blurb: "Ember magic. Punishes tight formations.",
  },
  cleric: {
    label: "Cleric", glyph: "C", hp: 24, move: 4, minRange: 1, maxRange: 2,
    atk: 7, def: 3, spd: 8, ranged: true, color: "#f2e3b3", trim: "#c9a227",
    ability: {
      id: "mend", name: "Mend", cooldown: 2,
      desc: "Heal an ally in range 1-2 for 12 HP and cleanse slow.",
    },
    blurb: "Radiant healer. Keeps the company standing.",
  },
  scout: {
    label: "Scout", glyph: "S", hp: 24, move: 6, minRange: 1, maxRange: 1,
    atk: 9, def: 2, spd: 12, ranged: false, color: "#f0b26b", trim: "#8a4d16",
    ability: {
      id: "slipaway", name: "Slip Away", cooldown: 3,
      desc: "Gain 4 extra Move this activation, even after attacking.",
    },
    blurb: "Fastest blade. +4 damage on a flank (backstab).",
  },
  warlord: {
    label: "Warlord", glyph: "W", hp: 44, move: 4, minRange: 1, maxRange: 1,
    atk: 13, def: 5, spd: 7, ranged: false, color: "#e05a4e", trim: "#3a0d0b",
    ability: {
      id: "rally", name: "Thorn Rally", cooldown: 0,
      desc: "Passive: warband allies within 2 gain +2 Atk.",
    },
    blurb: "Boss of the warband. Enrages in round 12.",
  },
  brute: {
    label: "Brute", glyph: "B", hp: 38, move: 3, minRange: 1, maxRange: 1,
    atk: 12, def: 4, spd: 4, ranged: false, color: "#c96f4a", trim: "#4a2410",
    ability: {
      id: "none", name: "Heavy Swing", cooldown: 0,
      desc: "Slow, enormous, and very hard to move.",
    },
    blurb: "Bridge guard. Soaks arrows.",
  },
  skirmisher: {
    label: "Skirmisher", glyph: "k", hp: 24, move: 6, minRange: 1, maxRange: 1,
    atk: 9, def: 2, spd: 11, ranged: false, color: "#e08a5a", trim: "#5e2c12",
    ability: {
      id: "none", name: "Hit and Run", cooldown: 0,
      desc: "Darts in from the treeline.",
    },
    blurb: "Fast raider. Hunts your back line.",
  },
  hexer: {
    label: "Hexer", glyph: "H", hp: 20, move: 4, minRange: 2, maxRange: 2,
    atk: 8, def: 1, spd: 8, ranged: true, color: "#9b7ed9", trim: "#2c1450",
    ability: {
      id: "hex", name: "Thorn Hex", cooldown: 2,
      desc: "Her hits slow the target: -2 Move next activation.",
    },
    blurb: "Curses from range. Slows your charge.",
  },
  thornbow: {
    label: "Thornbow", glyph: "t", hp: 21, move: 5, minRange: 2, maxRange: 3,
    atk: 8, def: 2, spd: 9, ranged: true, color: "#b8574d", trim: "#471512",
    ability: {
      id: "none", name: "Barbed Arrows", cooldown: 0,
      desc: "Warband archer on the east hill.",
    },
    blurb: "Covers the crossing with arrows.",
  },
  acolyte: {
    label: "Acolyte", glyph: "a", hp: 20, move: 4, minRange: 1, maxRange: 2,
    atk: 6, def: 2, spd: 6, ranged: true, color: "#d9c9a8", trim: "#6e211c",
    ability: {
      id: "mend", name: "Dark Mend", cooldown: 2,
      desc: "Heals a warband ally for 10 HP.",
    },
    blurb: "Keeps the Warlord standing. Kill her first?",
  },
};

let nextId = 1;

export function makeUnit(team, classId, name, x, y) {
  const c = CLASSES[classId];
  return {
    id: nextId++,
    team,
    classId,
    name,
    x,
    y,
    hp: c.hp,
    maxHp: c.hp,
    move: c.move,
    minRange: c.minRange,
    maxRange: c.maxRange,
    atk: c.atk,
    def: c.def,
    spd: c.spd,
    ranged: c.ranged,
    cooldown: 0,
    slowed: false,
    buffs: [],
    acted: false,
    alive: true,
    flash: 0,
    lungeX: 0,
    lungeY: 0,
    drawX: x,
    drawY: y,
  };
}

export function makeParty() {
  return [
    makeUnit("player", "knight", "Bram", 2, 4),
    makeUnit("player", "archer", "Wren", 1, 3),
    makeUnit("player", "mage", "Sella", 1, 5),
    makeUnit("player", "cleric", "Odile", 0, 4),
    makeUnit("player", "scout", "Pip", 2, 6),
  ];
}

export function makeWarband() {
  return [
    makeUnit("enemy", "warlord", "Malachar", 11, 3),
    makeUnit("enemy", "brute", "Ghor", 9, 4),
    makeUnit("enemy", "skirmisher", "Rusk", 8, 2),
    makeUnit("enemy", "skirmisher", "Vetch", 8, 6),
    makeUnit("enemy", "hexer", "Vex", 10, 2),
    makeUnit("enemy", "thornbow", "Sorrel", 11, 6),
    makeUnit("enemy", "acolyte", "Mother Yew", 11, 4),
  ];
}

export function classOf(unit) {
  return CLASSES[unit.classId];
}

export function resetUnitIds() {
  nextId = 1;
}
