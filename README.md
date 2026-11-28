# Behind the Lines — Tech Demo

A top-down 2.5D WWII run-and-gun for mobile browsers. 90s Medal of Honor energy with twin-stick touch controls, and no RTS or tactics layer.

**Mission 1: The Comet Line.** Free three downed B-17 airmen in a Normandy village and get them to the river boat. At least two have to make it out.

## Icon
`icons/` holds the home-screen icon in 180, 192 and 512 px, cropped from your art. The frame is removed because iOS rounds the corners itself. The other icon is kept as `icon-alt-512.png`. On iPhone, open the page in Safari, tap Share, then Add to Home Screen.

## Missions (in Comet Line order)
1. **The Comet Line:** Saint-Aubin, occupied France, October 1943. Free three downed B-17 airmen and get them to the river boat.
2. **Night Train to Bayonne:** the Paris–Bayonne night express, November 1943. You're in plain clothes, and so are the airmen. Keep your cover through the carriages, get past the Feldgendarm's paper checks, and bring them to the helpers in the baggage car behind the engine.
3. **Over the Pyrenees:** Bidasoa river, December 1943, at night in the snow. Take the airmen into Spain. You can wade the ford under a searchlight or rush the MG-guarded bridge, then get past the border post.

### Plain clothes (the train)
- **COVER meter:** it drains while a guard is watching you run, aim, dive or stand on the running boards. It refills slowly when nobody's looking.
- **What blows your cover outright:** a loud gunshot, being seen shooting a suppressed gun, being seen doing a takedown, a guard finding a body, or the dog smelling you. After that it's a normal firefight.
- **Paper checks:** when the Feldgendarm reaches you, tap the floating **SHOW PAPERS** button within a few seconds. When he checks an airman, you have to be within a few steps to answer for him, because the airmen speak no French.
- **Running boards:** the boards outside the cars let you skip carriages, but they're slow. When the whistle sounds and they flash red, a tunnel is coming. Get inside, or the tunnel wall hits you and knocks off any airman out there with you.
- **Suggested loadout:** the Sten and the Welrod work well here.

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
| `js/mission1.js`, `js/mission_train.js`, `js/mission2.js` | Maps as ASCII art (one character = one tile), plus mission text, theme, fires and extraction type. Edit them directly. |
| `js/level.js` | Tile rules, collision, line of sight, and a flow field (BFS from the player) shared by enemies and airmen |
| `js/game.js` | Simulation: player, enemy AI (idle → suspicious → alert, flanking, grenade flushing), airmen, bullets, grenades, pickups, FX |
| `js/render.js` | Themes (Normandy day, Pyrenees snowy night) and the 2.5D renderer: pre-painted ground texture with permanent decals, and perspective-extruded houses, hedges and trees |
| `js/input.js` | Floating twin sticks plus buttons, using pointer events |
| `js/audio.js` | All sound effects, synthesized |
| `icons/` | Home-screen icons |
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
