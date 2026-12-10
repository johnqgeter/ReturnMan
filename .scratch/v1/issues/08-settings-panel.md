# 08: Settings panel

**What to build:** Pressing Esc releases the mouse and opens a small settings panel where the player can turn the Landing Marker off and adjust mouse sensitivity, then click back in to resume.

**Blocked by:** 02

**Status:** ready-for-agent

- [x] Esc releases pointer lock and opens the settings panel
- [x] Landing Marker on/off toggle (on by default); hides the marker only, simulation unaffected
- [x] Mouse sensitivity control applied by the input adapter
- [x] Clicking back into the game closes the panel and re-enters pointer lock
- [x] Settings persist in local storage
- [ ] Verified by playing (outside the simulation seam) — not yet played; confirmed by code inspection only (`src/shell/settings.ts`, `src/shell/input.ts`, `src/main.ts`). The simulation pauses while the mouse is released.
