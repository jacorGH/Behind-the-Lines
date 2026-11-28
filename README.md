# Behind the Lines — Tech Demo

A top-down 2.5D WWII run-and-gun for mobile browsers. 90s Medal of Honor energy with twin-stick touch controls, and no RTS or tactics layer.

**Mission 1: The Comet Line.** Free three downed B-17 airmen in a Normandy village and get them to the river boat. At least two have to make it out.

## Missions
1. **The Comet Line:** Saint-Aubin, occupied France, October 1943. Free three downed B-17 airmen and get them to the river boat.
2. **Over the Pyrenees:** Bidasoa river, December 1943, at night in the snow. Take the same airmen into Spain. You can wade the ford under a searchlight or rush the MG-guarded bridge, then get past the border post.

## Briefings
Each mission opens on a sepia war-office map. The Comet Line route runs from Brussels to Bilbao, and this mission's leg is drawn in red. Next to the map is a typewritten MI9 dossier with key clacks and a carriage bell; tap it to skip the typing. Missions end with a typed after-action report showing stats, bonus objectives and a medal stamp. Briefing text, route, map marker and bonus objectives all live in each `missionN.js`.

## Play
Push to GitHub and turn on Pages (root folder). There's no build step and nothing to download.

- **Left thumb:** move. A gentle push creeps; guards hear you running up behind them.
- **Right thumb:** inside the dashed inner ring you *aim* without firing, which steadies the shot. Push past the ring to *fire*.
  - **M1 Garand:** semi-auto, one shot per pull. Hold the aim until the line turns gold (STEADY), then give a light forward flick. The shot does 2.4× damage and reaches further. Rotating while held never fires. To fire fast, push out, ease back a little, push out again.
- **NADE:** hold to pull the pin and start cooking (3 s fuse), drag your thumb to place the throw, let go to throw. The arc and blast radius are previewed. Hold it too long and it goes off in your hand. A quick tap auto-targets.
- **TAKEDOWN:** a button floats over the guard's head when you're behind an unaware guard. It's a silent kill, but a guard who finds the body raises the alarm.
- **DIVE / SWAP / RELOAD** work as before.
- **Searchlights** alert everything nearby if they catch you or your airmen. Three hits on the tower knocks the light out.
- Desktop: WASD, mouse (left fire, right steady), hold G to cook, F takedown, Space dive, Q swap, R reload

## Files
| File | What it does |
|---|---|
| `js/mission1.js`, `js/mission2.js` | Maps as ASCII art (one character = one tile), plus mission text, theme, fires and extraction type. Edit them directly. |
| `js/level.js` | Tile rules, collision, line of sight, and a flow field (BFS from the player) shared by enemies and airmen |
| `js/game.js` | Simulation: player, enemy AI (idle → suspicious → alert, flanking, grenade flushing), airmen, bullets, grenades, pickups, FX |
| `js/render.js` | Themes (Normandy day, Pyrenees snowy night) and the 2.5D renderer: pre-painted ground texture with permanent decals, and perspective-extruded houses, hedges and trees |
| `js/input.js` | Floating twin sticks plus buttons, using pointer events |
| `js/audio.js` | All sound effects, synthesized |
| `js/briefing.js` | Campaign map and typewriter dossier / after-action report |
| `js/main.js` | Game loop, HUD, menus, bonus objective checks |

## Enemies
- **Rifleman (E):** slow, accurate Kar98k shots. Some carry a grenade to flush you out of cover.
- **Patrol (V):** a rifleman walking a beat. The easiest takedown.
- **Trooper (U):** MP40 bursts. Wanders and pushes in close.
- **MG42 nest (M):** stationary and turns slowly. Flank it or grenade it.
- **Officer (O):** blows a whistle that alerts the whole block.
- **Searchlight tower (S):** sweeps the nearest river crossing.
- **Fuel barrels (B):** shoot them and they chain-explode.
