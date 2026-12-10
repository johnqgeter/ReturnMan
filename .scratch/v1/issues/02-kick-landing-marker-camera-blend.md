# 02: Kick, Landing Marker, and camera blend

**What to build:** Each Return starts with a kick from the kicking team's 35-yard line that arcs down physically toward the Returner. A Landing Marker shows where it will land, and the camera blends from behind the Returner to over the shoulder as the ball comes down.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] Kick is launched from a seed with distance and hang time drawn from configured ranges
- [x] Landing point always stays in bounds; no onside kicks
- [x] Simulation emits a kick-launched event and exposes ball state and the predicted Landing Marker position in the snapshot
- [ ] Landing Marker is rendered on the field at the predicted spot (implemented in `src/shell/renderer.ts`; needs a browser check)
- [ ] Camera blends smoothly from third person to over-the-shoulder as the ball descends and stays there (implemented in `src/shell/camera.ts`; needs a browser check)
- [x] Tests: across many seeds the ball lands in bounds and beyond the kick line; the Landing Marker matches the actual landing spot within a tolerance; the same seed gives the same kick
