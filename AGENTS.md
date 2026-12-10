## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` (recorded as a `Status:` line in each issue file). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md` plus `docs/adr/`. See `docs/agents/domain.md`.

## Development

- `npm run dev`: Vite dev server (play in a desktop browser; click to capture the mouse).
- `npm test`: Vitest, run in Node with real Rapier physics.
- `npm run typecheck`: `tsc --noEmit`.
- `npm run build`: typecheck plus production build into `dist/`.

The headless simulation core in `src/simulation/` (entry `src/simulation/index.ts`, `createSimulation`) is the single test seam. All tests live in `test/`, create a simulation with a seed, feed `ControlIntent`s one fixed 60 Hz step at a time, and assert only on returned events and `snapshot()`. Never import simulation internals in tests. The core must not import Three.js or the DOM. Tuning values live in `src/simulation/tuning.ts`. All randomness in the core comes from the seeded PRNG in `src/simulation/random.ts` (never `Math.random`), so a seed reproduces a Return. The browser shell (input adapter, renderer, camera, local storage) lives in `src/shell/` and `src/main.ts`, and reads only snapshots.

If `npm install` skips native packages on Windows (rolldown or TypeScript binaries missing), a user-level `os=linux` npm setting is the likely cause: run `npm install --os=win32`.
