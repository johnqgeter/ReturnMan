# 06: Out of bounds, touchdowns, and the best Return

**What to build:** The Return also ends when the Returner steps out of bounds or scores a touchdown, scoring is honest in the Returner's own end zone, and the best Return is shown and survives a page reload.

**Blocked by:** 05

**Status:** ready-for-agent

- [x] Crossing a sideline while carrying ends the Return at the crossing spot (out-of-bounds event)
- [x] Reaching the opponent's goal line ends the Return as a touchdown, with Return Yards measured to the goal line
- [x] Return Yards can be negative (e.g. ended in own end zone behind the catch spot); no touchbacks
- [x] Best Return accessed through a storage port; browser adapter uses local storage
- [ ] HUD shows the best Return alongside the latest (implemented in `src/shell/hud.ts`: a "Best: N Return Yards" line under the latest result; needs a browser check)
- [x] Tests (in-memory storage fake): out of bounds ends at the crossing spot; touchdown measures to the goal line; negative Return Yards are reported; best Return updates only when beaten and is read back through the port
