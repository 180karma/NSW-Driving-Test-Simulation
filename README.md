# NSW driving test simulator: playable slice

A first-person 3D driving prototype for practising the NSW practical driving test. It runs in the browser with [Babylon.js](https://www.babylonjs.com/) and has no build step.

The route is short. You move off from the kerb, stop at a stop sign and turn left, then take the third exit at a roundabout with traffic on it. A simulated examiner scores the drive in zones, the way a TfNSW testing officer does.

## Run it

Open `index.html` in a desktop browser. Babylon.js loads from jsDelivr, so you need a connection. You need a keyboard for the pedals and steering, and a mouse is recommended for looking and signalling.

If your browser blocks local files, serve the folder:

```sh
npx serve .
# or
python3 -m http.server
```

## Controls

| Key | Action |
| --- | --- |
| W / S | Accelerate / brake (tap to brake gently, hold to brake firmly) |
| Shift + S | Emergency stop (full brake) |
| Shift + W | Full throttle (W alone pulls away gently, about 12 s to 50 km/h) |
| A / D | Steer |
| G | Switch between drive and reverse (when stopped) |
| Q / E | Left / right indicator |
| Space | Handbrake |
| 1 to 5 | Left shoulder, left mirror, rear-view mirror, right mirror, right shoulder (hold) |
| Enter | Close a hint card |
| R | Restart (press twice on the Road Trip) |
| N | Skip to the next zone (Road Trip, practice mode) |
| V | Examiner voice on/off |

**With the mouse:**

- **Look:** click the rear-view or right mirror where you see it, or the labelled areas at the edges of the screen for the left mirror and the shoulder checks. One click is a one-second glance, which counts as a check. Hold the button to keep looking.
- **Indicate:** use the lever on the steering column. Press the button above the lever and swipe down over it for right. Swipe up from below for off, and up again for left. Each swipe moves the lever one position, and the lever stays where you leave it, so remember to cancel.

In practice mode the areas to check, and the way to move the lever, are highlighted in amber.

## Modes

- **Practice:** a hint card pauses the drive before each manoeuvre. After you close it, its steps stay in a small bar at the top. A step lights up while you press its key and gets a tick once it is done. Fail items are logged and the drive continues.
- **Test:** no hints. As on the real test, the drive ends early only for an unsafe fail item: failing to give way or a collision. Other fail items are recorded and the drive goes on.

## How the drive is scored

The route is split into 7 zones, like the 25 zones of the real test:

1. Moving off
2. Approach to the stop sign
3. Stop sign and left turn
4. Road to the roundabout
5. Roundabout approach and entry
6. Around the roundabout and exit
7. Road ahead

Each zone marks the real test's assessment areas: **S** speed management, **P** road position, **D** decision making, **H** hazard present, **R** responding to hazards, and **C** vehicle control. H and R only count in a zone where a hazard is present: here, cross traffic at the stop sign or a car on the roundabout. The score is the marks shown divided by the marks possible.

**A pass needs 90% or more and no fail items.** The results card shows the zone table, each lost mark with its reason, and every signal and observation check.

What loses a zone mark:

| Area | Lost when |
| --- | --- |
| S | Over 50 km/h for more than 1 s (below the fail-item margin); more than 20 km/h under the limit for 6 s on a clear straight; entering the roundabout above 30 km/h |
| P | More than 1.3 m off the lane centre for 1.5 s on a straight; stopping more than 1 m short of the stop line; turning into the wrong side; driving over the roundabout apron |
| D | Accepting a gap of under 3 s at the stop sign or roundabout |
| R | Not responding to a hazard (a gap of under 2 s) |
| C | Revs over 4,000 rpm; braking harder than 6 m/s² for more than 0.3 s; touching the kerb |

Fail items (numbers from the TfNSW Guide to the Driving Test):

| Item | Fail item | Ends the test |
| --- | --- | --- |
| 1 | Not stopping at the stop sign | No |
| 2 | Failing to give way (a gap under 2 s) | Yes |
| 3 | A collision | Yes |
| 3 | Mounting the kerb | No |
| 4 | Driving the wrong way around the roundabout | No |
| 5 | Speeding: 3 km/h or more over the limit for over 2 s | No |
| 12 | Three signal errors | No |
| 19 | Three observation errors | No |

Signal checks: indicating for 5 s before moving off, 3 s before the left turn and before entering the roundabout, indicating left before the exit, and cancelling it afterwards. Observation checks: mirror and head check before moving off, looking both ways at the stop sign, and mirror checks before each turn and exit. One or two missed checks only show on the card. The third of either kind is a fail item.

**Guessed thresholds** (not in the TfNSW guide; to confirm):

- Turn signals need 3 s. (Moving off needs 5 s, which is official.)
- A gap of under 3 s loses the D mark; under 2 s is a failure to give way.
- Revs over 4,000 rpm and braking over 6 m/s² lose the C mark.
- More than 20 km/h under the limit for 6 s on a clear road loses the S mark.
- The 2 s hold on the speeding fail item. (The 3 km/h margin was decided by the project owner.)
- The H mark counts as shown whenever a hazard is present. Whether it should score at all is still open.
- Mirror checks count if done in the last 10 s, or 6 s before an exit.

## Road Trip

Pick **Road Trip** on the start card for a drive about ten times longer than the standard test: 8.8 km, 25 zones, about 13 minutes. A clean standard drive takes about 1 minute.

The route runs through a town, onto a highway and into a village. In order: moving off, a pedestrian crossing, a bus pulling out, traffic lights, a school zone, a children's crossing, a roundabout, a car pulling out, a Give Way T-intersection, an 80 road, a cyclist, a sharp bend, a stopped police car, a 100 highway at the learner limit of 90, kangaroos, an overtaking lane, a truck, roadworks, a level crossing, a one-lane bridge, a child chasing a ball, a right turn at lights, a main street with a reversing car, a left turn, and pulling over.

It uses the same scoring as the standard test. **Road rules and tips** on the start card lists the NSW rules the drive covers, with a link to the official source for each (checked 31 December 2026).

If you take a wrong turn, the car goes back to before the junction. Three wrong turns are fail item 14.

**Steering help:** at speed on the Road Trip, the car follows the road's curve by itself and you steer around that. Keyboard steering is too coarse for highway bends without it.

**Guessed thresholds on this drive** (to confirm):

- Following closer than 3 s for 2 s loses the D mark; closer than 2 s for 2 s is fail item 18.
- Give Way T-intersection: 5 s gap needed, under 2.5 s fails. Right turn at lights: 4 s needed, under 2 s fails.
- A yellow light fails only if there was room to stop comfortably.
- Passing the cyclist with less than 1.45 m fails item 4. The rule is 1 m at up to 60 km/h and 1.5 m above that.
- Parking more than 0.5 m from the kerb at the end fails item 17.

## Code layout

| File | What it does |
| --- | --- |
| `js/setup.js` | Engine, scene, sun and shadows, sky, layout constants, mesh helpers |
| `js/textures.js` | Procedural PBR maps (base colour, normal and height, occlusion/roughness/metal) for every surface, plus shader add-ons for road cracks, worn paint and wind |
| `js/kit.js` | World-building kit: merged roads, kerbs and markings in 200 m cells; instanced props with levels of detail |
| `js/props.js` | Procedural trees, houses, shops, street furniture and grass blades |
| `js/gfx.js` | GTAO ambient occlusion, tone mapping, bloom, anti-aliasing, quality levels, mirror updates |
| `js/world.js` | Roads, junction, roundabout with flared approaches, kerbs, footpaths, signs, houses, trees; `onRoad()` |
| `js/vehicles.js` | Car bodies, the player's cockpit, steering wheel, mirrors (render targets), instrument cluster, nav screen |
| `js/physics.js` | Vehicle dynamics: bicycle model with tyre slip and grip limits, weight transfer, automatic gearbox with torque converter, brakes, drag |
| `js/traffic.js` | Traffic cars and their give-way behaviour |
| `js/rules.js` | Route phases, zones and zone marks, fail items, signal and observation checks, practice hints |
| `js/hud.js` | HUD, examiner voice, hint card and bar, results card with the zone table |
| `js/mouse.js` | Mouse input: clickable look areas, the 3D indicator lever and its swipe control |
| `js/trip-route.js` | Road Trip: route geometry, junctions, speed limits, lane widths |
| `js/trip-signs.js` | Road Trip: NSW road signs, drawn in code |
| `js/trip-world.js` | Road Trip: roads, scenery, signals, road users |
| `js/trip-events.js` | Road Trip: the 25 zones, traffic situations and what the examiner marks |
| `js/trip-guide.js` | Road Trip: hint cards, driving tips, rules guide with sources |
| `js/main.js` | Keyboard input, audio, game loop, driver's view, post-processing |

The scripts are classic scripts that share one global scope, loaded in the order shown in `index.html`.

The car physics is a custom model rather than Rapier. A bicycle model with a tyre grip limit covers what a driving test needs, which is road-speed handling. It also avoids loading WebAssembly. Rapier can come in later for collisions with kerbs and other cars.

## Graphics

Everything is generated in the browser; there are no image or model files.

- **PBR:** every lit surface uses a physically based material, lit by a sun with cascaded shadows and by light from the procedural sky.
- **GTAO:** Babylon.js has no built-in GTAO, so `js/gfx.js` implements it from the depth buffer (Jimenez et al., 2016).
- **Instancing:** each tree, house, fence panel or parked car type is built once and drawn many times.
- **Quality:** pick Low to Ultra on the start card. Auto starts on High and steps down if frames take longer than about 26 ms.

## Tests

`npm test` runs four files: `tests/run.js` (below), `tests/gfx.js` (graphics), `tests/mouse.js` (look areas and lever) and `tests/trip.js`. The last one drives the whole Road Trip with a scripted driver, then repeats parts of it with one mistake at a time and checks what the examiner marks (34 checks).

`tests/run.js` runs the whole suite in headless Chrome in about 10 seconds. It stops rendering and steps the simulation directly. A scripted driver in `tests/driver.js` drives the route in many different ways, and the runner checks the examiner's marks for each one.

```sh
npm install
npx playwright install chromium
npm test                       # everything
node tests/run.js stop         # only scenarios whose name contains "stop"
node tests/run.js physics      # only the vehicle physics checks
# offline: BABYLON_JS=/path/to/babylon.js npm test
```

GitHub Actions runs the suite on every push.

**Coverage (60 checks):**

| Area | What is checked |
| --- | --- |
| Clean drives | Practice mode, test mode, and at 35 km/h: 100% with no lost marks |
| Moving off | No indicator, no mirror or head check, mirror but no head check |
| Stop sign | Rolling through, stopping 30 m short and then rolling, stopping 3 m short of the line, braking late and hard, accepting a 2.6 s gap (D lost), pulling out in front of cross traffic (fail item 2) |
| Left turn | Late indicator, no mirror check, not looking both ways, no checks at all |
| Speed | 60 km/h (fail item 5), a brief 55 km/h and a steady 52 km/h (S mark lost, no fail item), crawling at 20 km/h (S lost on each straight) |
| Road position | Drifting towards the centre line (P lost) |
| Roundabout | No right indicator, no right mirror, a 2.5 s gap (D lost), cutting in front of a circulating car (fail item 2), no left mirror before exiting, indicator left on, going the wrong way round |
| Error counts | Two signal errors still pass; three signal errors give fail item 12; three observation errors give fail item 19 |
| Route | Turning right, going straight, taking the first or second exit (off route) |
| Vehicle control | Mounting the kerb, hitting a parked car |
| Test mode | A rolled stop and speeding are recorded and the drive goes on; cutting in and a collision end the test |
| Hints | The card pauses the drive and closing it resumes. Steps tick when done and light up while their key is pressed. Test mode shows no hints. |
| Physics | Idle creep, holding on the brake, 0 to 50 km/h, upshifts, stopping distance from 50 km/h, reverse engagement and speed limit, no reverse while moving, steering direction, cornering grip limit, revs under 4,000 rpm, a gentle brake tap, handbrake, top speed and top gear |
