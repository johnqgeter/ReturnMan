# 04: Truck shoulder dip animation

**What to build:** A simple procedural animation for the Truck: the Returner lowers his shoulder and comes back up within the 0.4 s window. Layered on top of the run clip (no new animation asset); a real authored clip can replace it later.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Core: the snapshot exposes `truckProgress` (0 to 1 through the window, 0 otherwise), tested through the seam; it interpolates between steps like other snapshot values and survives in recorded clips
- [ ] Shell (`character-view.ts`): after the mixer and before arm IK, pitch the spine forward (~25° at peak), twist slightly to lead with a shoulder, and drop the hips (~10 cm), weighted by `sin(π × truckProgress)`; the ball stays in the hands (IK runs after)
- [ ] A winning Truck ends the window early: ease back upright over ~0.1 s instead of snapping
- [ ] Renderer passes the Returner's `truckProgress` to his view; Defenders and Blockers are unaffected
- [ ] Needs the user's playtest: reads as a shoulder dip at game speed
