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
- `npm run test:perf`: perf tests in `test/perf/` (separate Vitest config, `vitest.perf.config.ts`); fails if the average simulation step exceeds 4 ms and prints the measured times. Not part of `npm test`. In the browser, F3 toggles a performance overlay.
- `npm run typecheck`: `tsc --noEmit`.
- `npm run build`: typecheck plus production build into `dist/`.

The headless simulation core in `src/simulation/` (entry `src/simulation/index.ts`, `createSimulation`) is the single test seam. All tests live in `test/`, create a simulation with a seed, feed `ControlIntent`s one fixed 60 Hz step at a time, and assert only on returned events and `snapshot()`. Never import simulation internals in tests. The core must not import Three.js or the DOM. Tuning values live in `src/simulation/tuning.ts`. All randomness in the core comes from the seeded PRNG in `src/simulation/random.ts` (never `Math.random`), so a seed reproduces a Return. The browser shell (input adapter, renderer, camera, local storage) lives in `src/shell/` and `src/main.ts`, and reads only snapshots.

If `npm install` skips native packages on Windows (rolldown or TypeScript binaries missing), a user-level `os=linux` npm setting is the likely cause: run `npm install --os=win32`.

## Conventions for every agent

- **Test-first:** load `mattpocock-skills:tdd` and test only through the simulation seam. Performance tests live in `test/perf/` and run with `npm run test:perf`.
- **Vocabulary:** name things with `GLOSSARY.md` terms. If you need a term it lacks, say so in your report instead of inventing one.
- **ADRs:** follow `docs/adr/`. If your change would contradict one, stop and report.
- **Minimal code:** write the shortest idiomatic version that is just as clear and just as fast. No speculative options, layers or helpers that no ticket needs. Delete dead code rather than commenting it out.
- **Code style:** follow the existing style: factory functions that return plain objects, small pure functions, plain data. Comments explain *why*, not *what*.
- **Tuning:** every tuning value lives in `src/simulation/tuning.ts`, with a comment giving units and what raising it does.
- **Dependencies:** none added without a reason stated in your report.
- **Scope:** stay inside your ticket. Note follow-ups in your report rather than building them.
- **Finishing:** never commit or push. Finish with `npm test`, `npm run typecheck` and `npm run build` passing, plus `npm run test:perf` if you touched code that runs every step. Tick only the acceptance boxes you actually verified.
