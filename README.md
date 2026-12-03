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

### Set up your development environment

1. **Install the tools.**
   - [Node.js](https://nodejs.org/) 22 or later. A version manager such as [fnm](https://github.com/Schniz/fnm) or [nvm](https://github.com/nvm-sh/nvm) makes switching easy. CI uses Node 22.
   - [Git](https://git-scm.com/).
   - The [GitHub CLI](https://cli.github.com/) (`gh`), logged in with `gh auth login`. You'll use it for issues and pull requests, and AI agents use it to read and update issues.
   - Optional: [Claude Code](https://claude.com/claude-code) or another coding agent. See [Working with an AI agent](#working-with-an-ai-agent).
2. **Clone the repo and install dependencies.**
   ```sh
   git clone https://github.com/eborchardt/tower-defense.git
   cd tower-defense
   npm ci
   ```
3. **Check that everything works.**
   ```sh
   npm test         # all tests should pass in a few seconds
   npm run build    # type check + production build
   npm run dev      # play at http://localhost:5173
   ```
4. **Editor.** Any editor with TypeScript support works, for example VS Code or WebStorm. There's no linter or formatter to configure. Match the style of the code around you, and let `tsc` (part of `npm run build`) catch type errors.

### Propose a change

Every change starts as a [GitHub issue](https://github.com/eborchardt/tower-defense/issues), and labels show where it stands:

| Label | Meaning |
| -- | -- |
| `needs-triage` | New; nobody has looked at it yet |
| `needs-info` | Waiting for more detail from whoever opened it |
| `ready-for-agent` | Fully specified; an AI agent can build it unattended |
| `ready-for-human` | Ready, but needs a person (judgement, design or manual steps) |
| `wontfix` | Won't be done |

**Small changes** (a bug, a tweak, one screen):

1. Open an issue that says what should happen, from the player's point of view, and label it.
2. Create a branch from `main`, make the change test-first (see [Rules for code](#rules-for-code)), and open a pull request whose description says `Closes #<issue>`.
3. The PR can be merged once both TeamCity checks pass.

**Bigger features** (a new tower, a new screen, anything with several parts):

1. **Spec issue.** Write one issue that describes the feature: the problem, the solution, user stories, implementation decisions, how it will be tested and what's out of scope. See [#1](https://github.com/eborchardt/tower-defense/issues/1), the spec for the whole game, as an example.
2. **Tickets.** Split the spec into ticket issues, each a thin slice that works end to end and can be tested or demoed on its own. Make each one a sub-issue of the spec, and mark which tickets block which. Tickets #2–#15, listed as sub-issues on [#1](https://github.com/eborchardt/tower-defense/issues/1), show what that looks like.
3. **Build.** Work through the tickets whose blockers are done, one branch per ticket, merged into an integration branch. Then open one PR from it to `main` that closes the spec.

If you're unsure about an idea, open it as `needs-triage` and discuss it in the issue first.

### Rules for code

- **Use the glossary.** [GLOSSARY.md](GLOSSARY.md) defines the project's words. Use them in code, UI text, issues and PRs, and avoid the terms it lists under "Avoid". If you need a new term, add it to the glossary in the same PR.
- **Respect the ADRs.** [docs/adr/](docs/adr/) records the decisions not to revisit casually: plain Canvas 2D, fixed pads on a spline path (no grid or mazing), and a fixed-timestep, headless simulation. If you want to change one, write a new ADR in the PR.
- **Test through the Simulation.** Game rules live in `src/sim`. Test them only through its public API: `createRun`, its commands, `step()`, `snapshot()` and events. Write the failing test first. Rendering, input and audio in `src/game` are checked by hand in `npm run dev`. Small pure helpers there, such as the event-to-sound mapping, can have unit tests.
- **Keep the Simulation deterministic.** All randomness goes through its seeded `Rng`, and it never reads the clock or the DOM. `tests/determinism.test.ts` catches mistakes.
- **Put balance in data.** Tower, tier, specialization and enemy stats are tables in `src/sim/index.ts`, and waves are in `src/maps/*.json`. Change those instead of adding special cases. The balance check (`tests/balance.test.ts`) requires the auto-play bot to win every map.
- **Before you push,** run `npm test` and `npm run build`.

### Working with an AI agent

The repo is set up for coding agents. [AGENTS.md](AGENTS.md), also loaded as [CLAUDE.md](CLAUDE.md), is read automatically when an agent starts in this folder. It points the agent at the plan, the glossary, the ADRs and [docs/agents/](docs/agents/), which explain how this repo uses GitHub Issues, the triage labels and the domain docs. You don't need to repeat any of that in your prompts.

**Optional skills.** The workflow above matches a set of agent skills for Claude Code from [mattpocock/skills](https://github.com/mattpocock/skills), configured for this repo by `/setup-matt-pocock-skills` (that's what wrote `docs/agents/`). They're installed per user, not committed here. With them installed:

| Skill | What it does here |
| -- | -- |
| `/grilling` | Questions you about an idea until it's clear enough to spec |
| `/to-spec` | Turns the conversation into a spec issue labelled `ready-for-agent` |
| `/to-tickets` | Splits a spec into ticket sub-issues with blocking links |
| `/implement-spec` | Builds every ticket with subagents in parallel, merges them into an integration branch, reviews the result and closes the tickets |
| `/tdd` | Test-first loop, used by implementers |
| `/matt-code-review` | Reviews a branch against the repo's standards and the spec |
| `/pr` | Writes a PR description in this repo's format |

You don't need the skills. Without them, give the agent the same steps in your prompt.

**Example prompts.** Point the agent at issues and repo docs instead of pasting details. It can read them with `gh`.

- Fix a bug:
  > Fix #42. Write a failing test through the Simulation API first, then fix it. Open a PR that closes #42.
- Spec a new feature:
  > I want a sixth tower, a Beacon that boosts the fire rate of nearby towers. Ask me questions until the design is clear, then write a spec issue for it following the format of #1 and label it ready-for-agent.

  With the skills: `/grilling` about the Beacon tower, then `/to-spec`.
- Break a spec into tickets:
  > Split spec #57 into vertical-slice tickets as sub-issues, with blocking links, like #2–#15 are for #1. Show me the breakdown before creating them.

  With the skills: `/to-tickets #57`.
- Build a spec:
  > Implement spec #57 and its tickets. Build each ticket test-first on its own branch, merge them into one integration branch, and open a PR to main. Don't merge it.

  With the skills: `/implement-spec #57`.
- Review:
  > Review the changes on this branch since main against the glossary, the ADRs and issue #57. Report problems; don't fix them yet.

  With the skills: `/matt-code-review since main`.

**Tips for good results**

- Ask for a plan or a breakdown before the agent creates issues or writes code. It's cheaper to fix the plan than the PR.
- Say what the agent may and may not do, for example "open a PR but don't merge it" or "don't push to main". Since `main` requires passing TeamCity checks, an agent can't merge broken code either way.
- Ask the agent to check its work in the browser too (`npm run dev`). The tests don't cover rendering, input or audio.

### CI and deployment

- **TeamCity** runs the pipeline in [`.teamcity.yml`](.teamcity.yml) on every push and pull request: install, type check, tests (shown in TeamCity's Tests tab) and the production build. The results appear on GitHub as the checks `Tower Defense (Eric Borchardt)` and `Build and test (Tower Defense)`, posted through the TeamCity GitHub App.
- **Merging** into `main` requires both checks to pass. A repository ruleset enforces this for everyone, admins included, so changes reach `main` through pull requests.
- **GitHub Pages** deploys automatically from [`.github/workflows/pages.yml`](.github/workflows/pages.yml), only when TeamCity's pipeline check reports success for the commit at the tip of `main`.
- If the TeamCity project or pipeline is renamed, the check names change too: update them in both the ruleset and the Pages workflow.
