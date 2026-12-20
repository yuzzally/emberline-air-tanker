# Emberline Air Tanker

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/yuzzally/emberline-air-tanker/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/yuzzally/emberline-air-tanker/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

Entry for the [make.fun best flight game bounty](https://make.fun/c/best-flight-game-20261220-1200)
(referral code `fsk7668w`).

Six fire fronts are chewing up Emberline valley at sunset. You fly Tanker 7, a
twin-prop air tanker: skim Mirror Lake to scoop a load of water, drop it on
each fire front, thread seven canyon gates, mind the smoke columns that cook
your hull, then land at Ember Base RWY 36 for a graded debrief.

## What is in the game

- Chase view over a painted sunset canyon: pine forest, river, scoop lake,
  lookout towers, rock spires, smoke columns and flame fronts, all drawn
  in code on canvas, no image assets.
- Honest arcade flight: bank turns, pitch trades speed for altitude, a full
  tank makes you heavy, stall under about 68 kt, overspeed hull strain,
  crosswind gusts, thermal updrafts inside smoke columns.
- Mission loop with a visible checklist: 6 named fire fronts with health
  bars, water drops scored by accuracy and altitude, lake scoops, 7 canyon
  gates, fuel and hull management, graded S-D landing.
- Lit instrument panel: altitude, speed and heading gauges, artificial
  horizon, water/fuel/hull bars, minimap, objective marker with bearing.
- Synthesised WebAudio: twin props, wind, drop whoosh, radio blips.
- Keyboard and mouse, title screen, debrief and crash states, restart.

## Controls

- Arrows or A/D: bank and pitch. W/S: throttle. Mouse steers too.
- Space or click: drop the water tank.
- Fly low over Mirror Lake (under 95 ft) to scoop.
- R: fly again. M: mute.

## Run it

Serve `game/` with any static server and open `index.html`, or run the entry
program with Node 22: `MAKEFUN_OUTPUT_DIR=out node main.ts` writes the game,
screenshots and `dossier.json` to `out/`.

MIT licensed. Original code, art and sound.
