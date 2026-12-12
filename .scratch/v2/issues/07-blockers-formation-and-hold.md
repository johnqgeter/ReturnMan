# 07: Blockers: formation, drop-back, assignment, Hold

**What to build:** The Return Team gets 10 Blockers in a front row of 6 and a back row of 4. They drop back when the ball is kicked, then each picks the nearest Defender nobody is blocking and engages him in a Block that holds him out of the chase. The Returner can't run through his own Blockers.

**Blocked by:** 06

**Status:** ready-for-agent

- [x] Tuning: `blockerCount` (10), row sizes (6 + 4) and depths (around the Returner's 45 and 30), drop-back distance/speed, Block engage distance and Hold duration
- [ ] Blockers with stable IDs (`blocker-1`..), solid, in the snapshot and recorder, rendered in the Return Team's uniform
- [x] Drop back on the kick; after that each Blocker takes the nearest Defender nobody is blocking (no double-teams) and Blocks him; a held Defender doesn't pursue
- [x] Blockers never recover a Loose Ball
- [ ] Settings: new "Blockers" checkbox removes them all (rebuilds the simulation)
- [x] Tests through the seam: formation, drop-back, assignment uniqueness and nearest choice, Hold keeps a Defender out of the chase, Returner blocked by his own Blocker, toggle off, determinism
- [x] Perf test for a full 11-on-11 Return; report the numbers

Note: the two unticked boxes are implemented and tested through the seam (IDs, solidity, snapshot, recorder, `blockerCount: 0`), but the Blockers' uniform and the "Blockers" checkbox have not been checked in the browser yet.
