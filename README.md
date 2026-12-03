# Tower Defense

A browser tower defense game. Build towers on fixed pads beside a winding path and stop 20 waves of enemies on each of 3 hand-designed maps.

**Play it:** https://eborchardt.github.io/tower-defense/

Everything is drawn with plain Canvas 2D and all art and sound are procedural, so there are no image or audio assets. It's written in TypeScript, built with Vite and tested with Vitest.

## How to play

Pick a map, build towers on the empty pads, then start a wave. Each enemy that reaches the exit is a **leak** and costs lives: 1 for most enemies, 5 for a Boss. You start with 20 lives, and the run is lost at 0. Clear all 20 waves to win. You earn 1–3 stars depending on how many lives you have left.

- **Towers:** Pulse (cheap, single target), Arc (chain lightning), Frost (slows an area), Mortar (splash, can't hit Flyers) and Lance (long range, pierces armor). Each tower has 3 tiers. At tier 3 you pick one of 2 permanent specializations.
- **Enemies:** Runner, Grunt, Tank, Swarm, Flyer and a Boss that ends every tenth wave.
- **Credits** come from defeats and from clearing waves. Selling a tower refunds 70% of everything spent on it. You can start the next wave early once the current one has finished spawning, for 1 credit per enemy still on the path.

| Input | Action |
| -- | -- |
| Click an empty pad | Open the build menu |
| Click a tower | Open its menu (upgrade, targeting, sell) |
| 1–5 | Pick a tower to build |
| U / S / T | Upgrade, sell or change the targeting mode of the selected tower |
| Tab | Step through towers |
| Space or the wave button | Start the next wave |
| F | Fast-forward (1x/2x/3x) |
| P, or Esc with nothing open | Pause |
| Right-click or Esc | Close the open menu |

## Run it locally

You need Node.js 22 or later.

```sh
npm ci
npm run dev      # dev server at http://localhost:5173
npm test         # all Vitest tests, including the balance check
npm run build    # type check + production build into dist/
```

## How the code is organised

```text
src/
├── sim/     # the Simulation: all game rules, headless and deterministic
│   ├── index.ts      # createRun(map, seed): commands, step(), snapshot(), events
│   ├── waves.ts      # wave scheduler and early calls
│   ├── targeting.ts  # First / Last / Strongest / Closest
│   ├── path.ts       # Catmull-Rom path, measured by progress
│   ├── grid.ts       # spatial grid for range checks
│   └── bot.ts        # auto-play bot for the balance check
├── game/    # everything the player sees and hears: rendering, input, menus, HUD, effects, audio, saves
└── maps/    # map1–3 as JSON: path control points, pads and 20 waves each
tests/       # Vitest tests
docs/adr/    # architecture decisions
```

The **Simulation** in `src/sim` owns every rule. It never touches the DOM, steps at a fixed 60 Hz and gives the same result for the same map, seed and commands at any game speed. Rendering, input and audio in `src/game` only read its snapshot and react to its events.

Read these before changing anything big:

- [GLOSSARY.md](GLOSSARY.md): the project's vocabulary. Use these terms in code, UI and issues: pad, not slot; progress, not position; defeat and leak; credits, not money; run, not game.
- [docs/adr/](docs/adr/): why the game uses plain Canvas 2D (0001), fixed pads and a spline path (0002), and a fixed-timestep simulation (0003).
- [PLAN.md](PLAN.md): the original design decisions.

## Contributing

1. **Start from an issue.** Work is tracked in [GitHub Issues](https://github.com/eborchardt/tower-defense/issues). An issue is ready to pick up once it's labelled `ready-for-agent` or `ready-for-human`. The other triage labels are `needs-triage`, `needs-info` and `wontfix`.
2. **Branch from `main`** and keep each pull request to one issue.
3. **Write the test first.** Test game rules through the Simulation's public API (`createRun`, its commands, `step()`, `snapshot()` and events), not through its internals. Rendering, input and audio are checked by hand in `npm run dev`. Pure helpers in `src/game`, such as the event-to-sound mapping, can have unit tests.
4. **Keep the Simulation deterministic.** All randomness goes through its seeded `Rng`, and it must never read the clock or the DOM. `tests/determinism.test.ts` fails if a change breaks this.
5. **Put balance in data.** Tower, tier, specialization and enemy stats are tables in `src/sim/index.ts`, and waves live in the map JSON. Change those rather than adding special cases. The balance check (`tests/balance.test.ts`) requires the auto-play bot to win every map.
6. **Open a pull request.** Before you push, run `npm test` and `npm run build`. TeamCity runs both on every push and pull request and reports the result as a check on the PR.

### CI and deployment

- **TeamCity** runs the pipeline in [`.teamcity.yml`](.teamcity.yml) on every push and pull request: install, type check, tests (shown in TeamCity's Tests tab) and the production build. The result appears as GitHub checks, through the TeamCity GitHub App.
- **GitHub Pages** deploys automatically from [`.github/workflows/pages.yml`](.github/workflows/pages.yml). The workflow only runs when TeamCity's pipeline check (`Tower Defense (Eric Borchardt)`) reports success for the commit at the tip of `main`. A failing build never reaches the site. If the TeamCity project or pipeline is renamed, update that check name in the workflow.
