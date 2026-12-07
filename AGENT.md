# Rooftop Rivals — agent notes

Entry for make.fun `best-soccer-game-20261207-1600` (pot $100 USDC, 50 paid
places, free entry). A complete 5-a-side soccer game in vanilla JS canvas, no
libraries, no network requests, no build step.

## Layout

- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to /output
  and writes `dossier.json` with the vendored library.
- `serve.ts` — a tiny static server for play-testing (`node serve.ts`).
- `vendor/makefun-game.ts` — the kit's library, unchanged.
- `game/index.html` — the page; loads `src/main.js` as a module.
- `game/src/config.js` — pitch, teams, physics and balance numbers.
- `game/src/random.js` — a seeded RNG so a seed always stages the same match.
- `game/src/audio.js` — every sound synthesised with WebAudio; no audio files.
- `game/src/input.js` — keyboard + mouse, one-shot actions handed out once.
- `game/src/world.js` — the match: physics, AI, goals, clock, stamina.
- `game/src/render.js` — the rooftop at dusk: pitch, skyline, crowd, HUD, screens.
- `game/src/shots.js` — the `?shot=start|play|end` staged scenes.
- `game/src/main.js` — boot, the fixed-step loop, the screen state machine.
- `screenshots/` — 3 real renders of the game (start / play / end), seed 1.
- `shots.json` — the three shot definitions used to take them.

## How it plays

Two minutes, 5v5, boards instead of throw-ins so the ball never leaves play.
You run the Foxes player nearest the ball (Q switches). WASD moves, SHIFT
sprints on a stamina bar, X or a click passes toward the cursor, holding SPACE
charges a shot that climbs as it flies, C lunges a tackle. The keeper tracks
the ball and dives at shots; the crowd bounces all match and erupts on a goal;
full time shows the result and every scorer's minute.
