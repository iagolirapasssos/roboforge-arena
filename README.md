# RoboForge Arena

**Build, program and compete with 3D robots in the browser.** A free robot competition platform for schools, written entirely in JavaScript: it opens in seconds, runs on simple computers and phones, and installs as an app (PWA) that keeps working offline.

![RoboForge Arena](https://raw.githubusercontent.com/iagolirapasssos/roboforge-arena/ci-shots/home.png)

## Features

- **3D robot builder**: blocks, plates, cylinders, wheels, caster balls, distance, colour and touch sensors, servos, LEDs and imported **GLB / STL / OBJ** models. Move and rotate parts with gizmos, snap to grid, mirror, undo/redo, mass and size check against competition rules.
- **Wheels that turn the right way**: every wheel has its own motor; "automatic" direction makes positive speeds always drive forward, whatever the wheel rotation. Radius, top speed, torque and grip per wheel.
- **Grippers and arms**: a ready gripper (lift + two fingers) or your own, by attaching any parts to servos (servos can carry other servos).
- **Four languages, one robot API**: **Blockly 13** blocks, **JavaScript**, **Python** (robot subset translated to JS) and **Portugol** (Portugol Studio style). Every command has a Portuguese, English and Spanish name.
- **Modern editor**: CodeMirror 6 with autocomplete of robot commands, snippets, live error checking, the running line highlighted, and a console. Blocks highlight while running and can be converted to JavaScript or Python.
- **Real physics**: Rapier (WebAssembly) at 120 Hz. Programs run in an isolated Web Worker, in lock step with the physics, so results do not depend on the computer speed.
- **Competitions** (practice fields inspired by public rules, adjustable by the teacher): Mini Sumo, Sumo 3 kg, Robot combat, RoboCup Junior Rescue Line, RoboCup Junior Rescue Maze, OBR rescue, line-follower race, maze escape, rescue room and free practice.
- **Teams**: students sign in with Google, create a team with an invite code and edit **the same robot and programs at the same time** (Yjs CRDT; WebRTC between teammates, saved in Firestore), with each person's cursor in the code.
- **Tournaments**: teachers create tournaments, review and **approve** team registrations, generate brackets or run orders, play matches with best-of-N rounds and save results. Students see open tournaments, register, update their robot while registration is open and follow the results.
- **Live broadcast**: the computer running a match streams it over WebRTC; anyone with the link watches in 3D.
- **Documentation** inside the app with animated GIFs recorded from the app by the CI.
- Interface in **English, Portuguese and Spanish**. Icons from Google Material Symbols.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # languages, physics and rules
npm run build      # static site in dist/
```

## Deploy

GitHub Actions (`.github/workflows/pages.yml`) tests, builds, opens the site in Chromium to check it and record the documentation GIFs, and publishes `dist/` to GitHub Pages on every push to `main` (Settings → Pages → Source: GitHub Actions).

### Firebase (accounts, teams, tournaments)

The app uses the Firebase project `apps-educacionais` with its own Firestore database **`roboforge`** (see `src/cloud/config.js`). One-time setup:

1. Firebase console → Authentication → Sign-in method: enable **Google**, and add the Pages domain (e.g. `iagolirapasssos.github.io`) to **Authorized domains**.
2. Either create the Firestore database `roboforge` in the console and publish `firestore.rules`, or add a service-account key as the repository secret `FIREBASE_SERVICE_ACCOUNT` and run the **Firestore rules** workflow (it creates the database and deploys the rules).

Building, programming and testing robots work without Firebase.

## Project layout

| Path | What |
|---|---|
| `src/core/` | robot format, arenas, competitions, rules, Rapier simulation |
| `src/lang/` | Python and Portugol translators, async transform of programs |
| `src/runtime/` | robot API, Python/Portugol runtimes, worker, lock-step match runner |
| `src/render/` | Three.js meshes and scenes |
| `src/views/` | home, builder, program & test, tournaments, team, live viewer, docs |
| `src/cloud/` | Firebase access and live team sync |
| `src/net/` | live match broadcast |
| `scripts/media.mjs` | browser test + documentation GIFs |

## License

[PolyForm Noncommercial 1.0.0](LICENSE): free for personal, educational and non-commercial use. Commercial use needs a license, see [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).
