# Thornbanner Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Kauliah/best-turn-based-tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Kauliah/best-turn-based-tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser, built for the
[make.fun "best turn-based tactics game" bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

Your five-strong Banner Company must cross the river at Thornford and defeat
the seven-strong Thornbanner warband holding the east bank and the Thorn
Keep — before the Warlord enrages in round 12.

![Cover: Wren the Archer active, blue move tiles and red weapon range over the bridge](screenshots/1-cover.jpg)

## How to play

Units act in **initiative order** — fastest first, shown in the TURN ORDER
panel. On a unit's activation it may **move** (blue tiles, path previewed on
hover) and then take **one action**: attack, use its ability, heal, or wait.
Attacking first forfeits the move — unless you're Pip the Scout.

Click a foe in the red weapon-range ring to open the **damage forecast**:
hit chance, damage range, every terrain/flank modifier, and the
counterattack you're inviting. Confirm with Enter, cancel with Esc. Misses
tell you why ("MISS — forest cover!").

**Positioning wins battles:**

- **Flanking** — attack with an ally on the far side of the foe for +15 hit
  and +2 damage. Pip's backstab adds +4 more.
- **Terrain** — forests and ruins give cover, hills extend ranged weapons
  (+1 range, +1 Atk), roads are fast, the river is impassable except at the
  bridge, and the shrine and keep heal units that start there.
- **Abilities combine** — Bram's Shield Wall covers the front line while
  Sella's Ember Nova punishes a bunched-up warband, Wren's Piercing Shot
  ignores cover at range 4, Odile's Mend cleanses the Hexer's slow, and
  Pip slips away after the killing blow.
- **The warband thinks** — skirmishers hunt your back line, the Hexer slows
  your charge, Mother Yew heals the Warlord, and Malachar's Thorn Rally
  gives nearby allies +2 Atk. Kill the support, flank the boss, and finish
  before his round-12 enrage.

Win by defeating all 7 of the warband; lose if your company falls. The end
screen reports rounds fought, who is still standing, and your battle stats.

## Controls

| Input | Action |
| --- | --- |
| Mouse click | Move / target / inspect |
| Arrows or WASD | Move the cursor |
| Enter | Confirm (forecast or tile) |
| Esc | Cancel / deselect |
| 1 / 2 | Attack / ability |
| E | Wait / end activation |
| Tab | Inspect next ally |
| H | Help overlay |
| M | Mute |
| R | Restart |

## Run it

Static files, no build step, no network requests. Serve `game/` with any
static server, or:

```sh
node serve.ts        # then open http://localhost:8080/
```

Add `?seed=42` for a deterministic battle (all combat rolls are seeded),
or `?shot=1` … `?shot=4` to stage the screenshot scenes.

## Source layout

One job per file under `game/src/`:

- `config.js` — board geometry, palette, seeded RNG
- `terrain.js` — the Thornford map and what each ground does
- `units.js` — class definitions and both rosters
- `pathfinding.js` — Dijkstra movement over terrain costs
- `combat.js` — hit/damage math, flanking, forecasts, resolution
- `ai.js` — how the warband scores every tile and action
- `render.js` — terrain, overlays, and a silhouette per class
- `hud.js` — turn order, unit card, forecast, log, buttons, overlays
- `effects.js` — particles, floating text, projectiles, screen shake
- `audio.js` — WebAudio synth sound effects (no audio files)
- `input.js` — mouse and keyboard intents
- `shots.js` — screenshot staging through real game states
- `main.js` — game state and the initiative turn loop

`main.ts` hands the game in to make.fun: it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
kit's `buildDossier` from `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).
