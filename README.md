# Behind the Lines — Tech Demo

A top-down 2.5D WWII run-and-gun for mobile browsers. 90s Medal of Honor energy with twin-stick touch controls, and no RTS or tactics layer.

Five missions along the Comet Line escape route, playable solo or in co-op with a friend who joins from a text invite.

## Icon
`icons/` holds the home-screen icon in 180, 192 and 512 px, cropped from your art. The frame is removed because iOS rounds the corners itself. The other icon is kept as `icon-alt-512.png`. On iPhone, open the page in Safari, tap Share, then Add to Home Screen.

## Missions (in Comet Line order)
1. **The Comet Line:** Saint-Aubin, occupied France, October 1943. Free three downed B-17 airmen and get them to the river boat.
2. **The Forger's Stamps (no escort):** Paris, November 1943. Nobody to rescue: crack the office safe in a Kommandantur annex, take the stamps the forger needs for the airmen's papers, and get them to a courier on the canal quay. Bonus: the blank ID cards in the records room, never raising the alarm, and two silent takedowns.
3. **Night Train to Bayonne:** the Paris–Bayonne night express, November 1943. You're in plain clothes, and so are the airmen. Keep your cover through the carriages, get past the Feldgendarm's paper checks, and bring them to the helpers in the baggage car behind the engine.
4. **Over the Pyrenees:** Bidasoa river, December 1943, at night in the snow. Take the airmen into Spain. You can wade the ford under a searchlight or rush the MG-guarded bridge, then get past the border post.
5. **The Listening Van (no escort, on a clock):** Saint-Gilles, Brussels, January 1944. The line's radio operator goes on air tonight, and a German direction-finding van is parked in the square listening for him. You have five minutes to pull the valves from its receiver, then get out to the tram depot. A searchlight covers the square, and the café command post has a field radio.

## Co-op (text invites)
1. In a mission, pause and tap **INVITE A FRIEND — CO-OP**. A 5-letter code appears.
2. Tap **SEND INVITE BY TEXT**. The iPhone share sheet opens; pick Messages. The link looks like `…/index.html?join=K7PQM`.
3. Your friend taps the link, types a name and taps **JOIN**. They drop in beside you in the mission you're already playing.
- Your phone runs the game; your friend's phone sends its stick input and draws what yours sends back (about 14 kB/s).
- A downed player comes back beside a team-mate after 6 seconds. The mission only fails if everyone is down at once.
- Team-mates get a coloured helmet band, a name tag with a health bar, and an arrow at the screen edge when they're off-screen.
- The game keeps running while either of you has the pause menu open. **RETRY / NEXT MISSION** on the host brings everyone along.
- Connections go through PeerJS (WebRTC, loaded from unpkg on first invite) using the free PeerJS cloud broker. For testing on one computer, add `?net=local` to both tabs' addresses.
- Versus mode is planned but not built yet.

## Radios and gadgets
- **Field radios (📻 on a table):** stand next to one and tap **TAMPER** (about a second). That jams it and sends fake orders: up to 3 nearby idle guards walk off to a far post and leave the map. A guard who spots you on the way snaps out of it.
- **Reinforcements:** on missions with a radio, the first alarm calls in a truck-load (3 men) about 8 seconds later. If the radio was jammed or blown up first, nobody comes.
- **GADGET slot** (third row in the loadout, button left of SWAP). The box is an unlock, see above:
  - **Cardboard Box:** tap to climb in, tap again (OUT) to climb out. Keep still and guards and searchlights look straight past you. Walk around and guards slowly get suspicious ("Eine Kiste... die läuft?"). Get caught and you hear *that* "!" sting. Firing, diving, a grenade or a takedown pops you out. Dogs can still smell you.
  - **Smoke Canisters ×2:** tap to throw toward where you're aiming. The cloud blocks guard and searchlight sight for about 10 seconds.

### Escort modes
Each mission sets its rule with `escort` in its mission file:
- **`'choice'`** (missions 1 and 4): an ESCORT toggle appears on the briefing map, and your choice is remembered.
  - **Follow me:** freed airmen follow you, as before.
  - **Wait for signal:** freed airmen hide where they are. Clear the route and reach the exit, then tap the floating **SIGNAL** button. They run to the exit on their own along the shortest path, and anything you didn't clear can still shoot them.
- **`'follow'`** (the train): Follow me is required because the airmen must stay with you through the paper checks. The briefing says so.
- **No escort:** heist missions (`mode: 'heist'`).

### Heist objectives
Stand by the safe or cabinet and tap the floating button (CRACK SAFE / TAKE CARDS). Stay close until the ring fills; moving away or firing interrupts it. The objectives are `Y` (main) and `J` (bonus) on the map.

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
- **CROUCH** (button left of NADE, or **double-tap in the same spot** on either side; Z or Ctrl on desktop): toggles crouching.
  - You move at about half speed and can't be heard coming up behind a guard.
  - Idle guards only spot you at shorter range and get suspicious more slowly.
  - Behind low cover (sandbags, crates, low walls) you're hidden from guards past about two tiles until you shoot. For 0.7 s after each shot they can see you.
  - Low cover stops 92% of enemy bullets aimed at you, instead of 60%.
  - Steady aim builds faster and spread is a bit tighter.
  - Diving, the box or dragging a body stands you up.
- **Garand trigger:** pull by flicking forward from where your thumb is resting, or by pushing past the outer ring. Putting your thumb down and sliding into the steady zone never fires. After a shot, ease back a little or just hold still a moment, and the next flick fires again.
- **DRAG BODY:** stand over a body and tap it to drag it (you move slowly and can't shoot). Tap again to drop it. If you're beside a hedge, tree, crate, rock or bench, the button turns green and says **HIDE BODY**, and that body can never be found. Firing, diving or a grenade drops it where you stand.
- **CONTROLS (title screen and pause menu):**
  - **Button size and opacity:** S/M/L sizes; low, medium or high opacity.
  - **Left-handed:** move on the right, aim on the left, buttons on the left.
  - **Button layout:** tap **MOVE** and drag any action button anywhere, then tap **DONE**. **RESET** puts them back.
  - **DIVE and CROUCH act when you lift your thumb.** If your thumb lands on one and slides off, that touch becomes the stick instead, so a thumb heading for the aim stick can't roll you by accident.
  - **Double-tap to crouch** (on by default): two quick taps in the same spot.
  - **Other gestures (opt-in):** a fast, long, straight swipe on the move side dives that way (short nudges and slow drags never dive). Tap the ammo count to reload and the weapon name to swap. **Hide replaced buttons** removes DIVE / SWAP / RELOAD when a gesture covers them.
- **Gadgets:** Smoke is the starting gadget. The **Cardboard Box** has to be found first: it's hidden in a storeroom in the Paris mission. Pick it up and it's yours for every mission after.
- **Waypoint (pause menu):** *Near the goal* (default) shows a faint yellow marker only within about 25 m of the objective. *Always on* keeps an edge pointer with the distance. *Off* hides it.
- **DIVE / SWAP / RELOAD** work as before.
- **Searchlights** alert everything nearby if they catch you or your airmen. Three hits on the tower knocks the light out.
- Desktop: WASD, mouse (left fire, right steady), hold G to cook, F takedown, Space dive, Q swap, R reload, B gadget, T tamper, C crack/take, V signal, X take weapon, H drag/hide body

## Files
| File | What it does |
|---|---|
| `js/mission1.js`, `js/mission_heist.js`, `js/mission_train.js`, `js/mission2.js`, `js/mission_van.js` | Maps as ASCII art (one character = one tile), plus mission text, theme, fires and extraction type. Edit them directly. |
| `js/level.js` | Tile rules, collision, line of sight, and a flow field (BFS from the player) shared by enemies and airmen |
| `js/game.js` | Simulation: player, enemy AI (idle → suspicious → alert, flanking, grenade flushing), airmen, bullets, grenades, pickups, FX |
| `js/render.js` | Themes (Normandy day, Pyrenees snowy night) and the 2.5D renderer: pre-painted ground texture with permanent decals, and perspective-extruded houses, hedges and trees |
| `js/input.js` | Floating twin sticks plus buttons, using pointer events |
| `js/audio.js` | All sound effects, synthesized |
| `icons/` | Home-screen icons |
| `js/briefing.js` | Campaign map and typewriter dossier / after-action report |
| `js/main.js` | Game loop, HUD, menus, bonus objective checks, co-op hosting and joining |
| `js/net.js` | Co-op transport: PeerJS for phones, BroadcastChannel for `?net=local` |
| `js/netsync.js` | Co-op sync: host snapshots (deltas, 20 Hz) and events, guest "puppet" view with smoothing and local movement |

## Enemies
- **Rifleman (E):** slow, accurate Kar98k shots. Some carry a grenade to flush you out of cover.
- **Patrol (V):** a rifleman walking a beat. The easiest takedown.
- **Trooper (U):** MP40 bursts. Wanders and pushes in close.
- **MG42 nest (M):** stationary and turns slowly. Flank it or grenade it.
- **Officer (O):** blows a whistle that alerts the whole block.
- **Searchlight tower (S):** sweeps the nearest river crossing.
- **Fuel barrels (B):** shoot them and they chain-explode.
- **Field radio (%):** see Radios and gadgets. In a mission file, `radios: [{ lure: [x, y], name, de }]` sets where fake orders send guards, and `reinforce: [x, y]` sets where the truck-load arrives.
- **Direction-finding van (n):** a parked vehicle, drawn as one piece.

## Mission file options added this round
`timeLimit` (seconds until `timeFail`), `objText` (`get` / `go` / `done` / `fail` lines for no-escort missions), `winWhy`, `lampAim` (point each searchlight at a spot).
