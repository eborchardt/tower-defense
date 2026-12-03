# Build plan

Vocabulary is defined in [GLOSSARY.md](GLOSSARY.md); architectural decisions are in [docs/adr/](docs/adr/).

## Decisions

- Platform: browser game in TypeScript + Vite, drawn with plain Canvas 2D (ADR 0001).
- Look: dark slate background, glowing path, flat geometric towers and enemies, glassmorphism HUD, Inter font. All art is procedural.
- Scope: 3 hand-designed maps with 20 waves each.
- Map: a Catmull-Rom spline path with 12–18 fixed pads per map; enemies move by progress along the path (ADR 0002). Maps are JSON files holding the path control points, the pads, and the waves.
- Simulation: fixed 60 Hz timestep, separate from rendering; fast-forward runs more steps per frame (ADR 0003). A spatial grid speeds up range checks. Towers and enemies are defined by data.
- Economy: credits come from defeats plus a bonus per cleared wave; selling refunds 70% of everything spent on the tower and works mid-wave. Score is separate and never spent.
- Lives: start at 20; a leak costs 1 and a Boss leak costs 5; the run is lost at 0.
- Waves: the player starts each wave. An early call is allowed once the current wave has finished spawning and pays 1 credit per enemy still on the path. Waves may overlap, and repeated early calls stack: each one only needs the previous wave to have finished spawning.
- Towers:
  - Pulse: cheap, single target.
  - Arc: chain lightning, hits 3 targets.
  - Frost: slows enemies in an area.
  - Mortar: splash damage, cannot hit Flyers.
  - Lance: long-range sniper, strong against armor.
- Tiers: 3 per tower; at tier 3 the player picks one of 2 specializations, which can't be changed (sell and rebuild instead).
- Targeting modes: First (the default), Last, Strongest, Closest.
- Enemies:
  - Runner: fast.
  - Grunt: standard.
  - Tank: armored.
  - Swarm: small groups.
  - Flyer: follows the same path, but Mortar can't hit it. Only Mortar is barred; no other tower or specialization gains this restriction.
  - Boss: ends every tenth wave.
- Mouse: click an empty pad to open the build menu; click a tower to open its tower menu for upgrade, sell, and targeting; hover shows range; right-click or Esc closes the open menu.
- Keys:

  | Key | Action |
  | -- | -- |
  | 1–5 | Pick a tower to build |
  | U | Upgrade the selected tower |
  | S | Sell the selected tower |
  | T | Change targeting mode |
  | Space | Start the next wave |
  | F | Fast-forward (1x/2x/3x) |
  | H | Open or close the Tower guide (pauses the run); also on the pause and main menus |
  | P | Pause |
  | M | Mute or unmute all sound; also on the main menu |
  | Esc | Close the open menu or deselect; if nothing is open or selected, pause |
  | Tab | Step through towers |

- HUD: a top bar with lives, credits, wave X/20, and score; a bottom-right panel for the selected tower; floating numbers for damage and credits; options for screen shake and reduced motion.
- Stars (won runs only): 3 stars at 18–20 lives left, 2 at 10–17, 1 at 1–9.
- Screens: main menu, map select with stars, settings, pause, and the end of a run.
- Audio: WebAudio-generated sound effects, one generated chillhop track, and volume sliders.
- Saves: stars and settings go in localStorage; runs in progress are not saved.
- Tests: Vitest unit tests for the economy, tiers, targeting, and wave generation, plus a headless auto-play balance check.

## Steps

1. Scaffold: Vite + TypeScript, the fixed-timestep loop, input handling, the scene manager.
2. Map system: the JSON loader, the spline path, pads, rendering.
3. Enemies and waves: movement by progress, the 6 enemy types, the wave spawner, lives and leaks.
4. Towers: the 5 towers, projectiles and effects, targeting modes, the economy.
5. Tiers: tiers 1–3, specializations, selling.
6. UI: build and tower menus, the HUD, keyboard shortcuts, menus, stars.
7. Polish: glow, particles, floating numbers, audio, fast-forward, accessibility options.
8. Balance: headless auto-play tuning across all 3 maps, plus tests.
