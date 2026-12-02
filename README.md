# Sunset Ridge GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/yawiofjangia/sunset-ridge-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/yawiofjangia/sunset-ridge-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down circuit racer for [make.fun's best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000): three laps, four cars, one sunset. Pick a track and a car, wait for the lights, and beat three rivals to the checkered line.

- **Two tracks that play differently** — Ridge Loop (technical: a hairpin notch and S-curves) and Harbor Sprint (fast: one long straight, big sweepers).
- **Three cars that play differently** — Falcon GT (balanced), Comet S (fastest top speed, loose tail), Badger R (grippy launcher).
- **A field that stays close** — rubber-banded rivals brake early for corners and fight for the same line, so the race is decided on the last lap.
- **Feel you can see** — drift smoke and tyre marks, scrape sparks on the wall, speed lines at full throttle, and a 3-2-1 light gantry start.

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

Arrow keys / WASD to drive, Space to drift (handbrake), R to restart, M to mute, Esc for the menu. Mouse picks the track, the car, and the start button. No network requests: the game is static files under `game/`, with synthesised WebAudio sound and no external assets.

## Layout

- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `game/index.html` + `game/src/` — the game, one file per job: `config.js` (tracks, cars, tuning), `track.js` (circuit geometry), `car.js` (physics), `rivals.js` (AI), `race.js` (countdown, laps, timing, positions), `render.js` (canvas drawing + HUD), `input.js`, `audio.js`, `shots.js` (deterministic screenshot scenes), `main.js` (bootstrap + loop).
- `screenshots/` — four real renders of the game's own code (`shots.json` maps each to its `?shot=` scene).
- `vendor/makefun-game.ts` — the kit's copy, unchanged.

## License

MIT — see [LICENSE](LICENSE).
