# 11: Lead blocking

**What to build:** A Blocker with nobody to Block no longer walks back to his set spot: once the Returner has the ball, he runs ahead of the Returner and takes on the Defender threatening the Returner's path (a Lead Block). This gives the Returner a convoy to follow.

**Blocked by:** 10

**Status:** ready-for-agent

- [x] Idle Blockers (no Block, not recovering) move to a spot ahead of the Returner, between him and the nearest unblocked Defender in his path, and engage that Defender through the normal Block rules
- [x] Before the Returner has the ball, idle Blockers keep the current drop-back behaviour
- [x] Tuning for the lead distance, kept minimal
- [x] Tests through the seam: with no Defender in range, an idle Blocker ends up ahead of a running Returner (downfield of him, within the lead distance); a Lead Block engages the Defender threatening the Returner; perf scenario still under budget
- [ ] How it looks verified by playing (leave unticked)
