# NSW driving test simulator: playable slice

A first-person 3D driving prototype for practising the NSW practical driving test. It runs in the browser with [Babylon.js](https://www.babylonjs.com/) and has no build step.

The route is short. You move off from the kerb, stop at a stop sign and turn left, then take the third exit at a roundabout with traffic on it. A simulated examiner marks fail items and checks as you drive.

## Run it

Open `index.html` in a desktop browser. Babylon.js loads from jsDelivr, so you need a connection. A keyboard is required.

If your browser blocks local files, serve the folder:

```sh
npx serve .
# or
python3 -m http.server
```

## Controls

| Key | Action |
| --- | --- |
| W / S | Accelerate / brake |
| A / D | Steer |
| G | Switch between drive and reverse (when stopped) |
| Q / E | Left / right indicator |
| Space | Handbrake |
| 1 to 5 | Left shoulder, left mirror, rear-view mirror, right mirror, right shoulder (hold) |
| Enter | Close a hint card |
| R | Restart |
| V | Examiner voice on/off |

## Modes

- **Practice:** a hint card pauses the drive before each manoeuvre. After you close it, its steps stay in a small bar at the top. A step lights up while you press its key and gets a tick once it is done. Fail items are logged and the drive continues.
- **Test:** no hints. The drive ends at the first fail item, as on the real test.

## What the examiner marks

Fail items:

- Not stopping at the stop sign
- Not giving way at the stop sign or the roundabout
- Speeding (3 km/h or more over the limit, held for 2 seconds)
- Mounting the kerb
- A collision
- Driving the wrong way around the roundabout

Checks:

- Indicating in time
- Mirror and head checks before moving off, turning, entering the roundabout and exiting it
- Cancelling the indicator after the exit

**Guessed thresholds** (not yet confirmed against the TfNSW guide):

- A gap of under 3 seconds counts as failing to give way.
- Indicators need to be on for 2 seconds before a turn.
- Mirror checks count if done in the last 10 seconds, or 6 seconds before an exit.
- A stop counts if the front of the car stops within 9 m of the line.
- A pass needs 90% of checks and no fail items.

The real test marks 25 zones, so this scoring is a simplification.

## Code layout

| File | What it does |
| --- | --- |
| `js/setup.js` | Engine, scene, sun and shadows, sky, layout constants, mesh helpers |
| `js/textures.js` | Procedural colour, normal and height maps (parallax occlusion) for asphalt, brick, roof tiles, grass, interior trims |
| `js/world.js` | Roads, junction, roundabout with flared approaches, kerbs, footpaths, signs, houses, trees; `onRoad()` |
| `js/vehicles.js` | Car bodies, the player's cockpit, steering wheel, mirrors (render targets), instrument cluster, nav screen |
| `js/physics.js` | Vehicle dynamics: bicycle model with tyre slip and grip limits, weight transfer, automatic gearbox with torque converter, brakes, drag |
| `js/traffic.js` | Traffic cars and their give-way behaviour |
| `js/rules.js` | Route phases, fail items, checks, practice hints |
| `js/hud.js` | HUD, examiner voice, hint card and bar, results |
| `js/main.js` | Input, audio, game loop, driver's view, post-processing |

The scripts are classic scripts that share one global scope, loaded in the order shown in `index.html`.

The car physics is a custom model rather than Rapier. A bicycle model with a tyre grip limit covers what a driving test needs, which is road-speed handling. It also avoids loading WebAssembly. Rapier can come in later for collisions with kerbs and other cars.

## Tests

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

**Coverage (48 checks):**

| Area | What is checked |
| --- | --- |
| Clean drives | Practice mode, test mode, and at 30 km/h |
| Moving off | No indicator, no mirror or head check, mirror but no head check, all skipped |
| Stop sign | Rolling through, stopping 30 m short and then rolling, pulling out in front of cross traffic |
| Left turn | Late indicator, no indicator, no mirror check |
| Speed | 60 km/h (fail), a brief 55 km/h (allowed), holding 52 km/h (allowed) |
| Roundabout | No right indicator, no right mirror, cutting in front of a circulating car, no left indicator or mirror before exiting, indicator left on, going the wrong way round |
| Route | Turning right, going straight, taking the first or second exit (off route) |
| Vehicle control | Mounting the kerb, hitting a parked car |
| Test mode | The drive ends at the first fail item, and nothing is marked after that |
| Hints | The card pauses the drive and closing it resumes. Steps tick when done and light up while their key is pressed. Test mode shows no hints. |
| Physics | Idle creep, holding on the brake, 0 to 50 km/h, upshifts, stopping distance from 50 km/h, reverse engagement and speed limit, no reverse while moving, steering direction, cornering grip limit, handbrake, top speed and top gear |

**Scoring note:** this short route has only 9 checks and a pass needs 90%. One missed check (8 of 9, 89%) therefore fails the drive, which is harsher than the real 25-zone test. The tests assert this current rule.
