# AGENTS.md

Pac-Man clone in vanilla JS/HTML/CSS. No build system, no dependencies, no tests. The repo exists to practice spec-driven development (see `.agents/skills/`).

## Running

- Open `src/index.html` in a browser. No dev server, bundler, or install step.
- Manual verification only: edit, reload, test with arrow keys.

## Architecture

- Scripts load as plain globals in fixed order in `src/index.html`: `maze.js` → `game.js` → `render.js` → `main.js`. Do not add ES `import`/`export`; cross-file wiring is `window.*` assignments (`window.MAZE`, `window.createGame`, `window.update`, `window.draw`).
- `maze.js` defines the 28x31 maze as strings (`#`=wall/1, `.`=dot/2, `-`=door/3, space=empty/0) parsed into numeric `MAZE`. It is read-only: `createGame()` copies it into `game.grid` so dots can be eaten; `render.js` draws from `game.grid`, not `MAZE`.
- Movement is in cells/frame (e.g. `PACMAN_SPEED = 0.125`); positions are floats aligned to integers in `movePacman`/`moveGhost`. Tunnel wraps on `TUNNEL_ROW` (14).
- Tile = 20px, grid 28x31 → canvas must stay 560x620 (`index.html`).
- Loop in `main.js` via `requestAnimationFrame`; `game.state` is `start|playing|won|lost`.

## Spec-driven workflow

- This directory is **not a git repo**. `/spec-impl` creates/switches branches (`spec-NN-slug`) and calls `git`, which will fail — run `git init` first if branches are wanted.
- `specs/` does not exist yet: `/spec` creates `specs/NN-slug.md` plus `specs/.spec-config.yml` (`AutoCreateBranch: true`).
- Flow: `/spec <feature>` writes a Draft spec → user flips state to Approved/Aprobado → `/spec-impl <NN-slug>` implements step-by-step, pausing for diff review after each step. Never commit automatically.

## Conventions

- Spanish-language project: comments, README, and UI strings are Spanish. Match that in code, comments, and specs.
- Style: semicolons, space-padded parentheses `( x )`; follow existing formatting.
