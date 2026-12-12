# 02: Performance harness and F3 overlay

**What to build:** A way to measure performance from day one: `npm run test:perf` measures the simulation's average step time through the seam, and F3 toggles an in-browser overlay with frames per second, frame time and simulation step time.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `npm run test:perf` runs a separate Vitest config over `test/perf/`; `npm test` does not include it
- [ ] A baseline perf test runs full Returns (current 1-on-1, with a Tackle and ragdolls) and asserts average step time under 4 ms; reports the measured numbers
- [ ] The perf helpers are written so later tickets can add 11-on-11 scenarios by passing different options
- [ ] F3 toggles an overlay showing frames per second, frame time and simulation step time (shell only)
- [ ] `AGENTS.md` Development section lists `npm run test:perf`
