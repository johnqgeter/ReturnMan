# 10: Ragdolls on Tackle

**What to build:** On a Tackle, both the Returner and the Defender go limp as physical ragdolls, blending from their current animated pose without a visible pop, and every ragdoll part is recorded for future replays (ADR 0002, ADR 0003).

**Blocked by:** 04, 07, 09

**Status:** ready-for-agent

- [x] Proxy ragdoll of roughly 12 to 15 jointed parts (head, torso, pelvis, upper and lower arms and legs) per character
- [x] On Tackle, both characters switch from capsule to ragdoll, seeded with the current animated bone transforms and velocities (amended: seeded from a core-defined standing pose and the capsule velocity plus the hit; the shell blends the skeleton from its animated pose over 0.15 s, see ADR 0003 amendment)
- [x] Visual skeleton follows the ragdoll parts after the switch
- [x] Every ragdoll part has a stable ID and is captured by the snapshot recorder
- [x] Tests: after a Tackle, the snapshot and recorded buffer contain each ragdoll part by stable ID; ragdoll parts move under physics after the Tackle
- [ ] Smoothness of the transition verified by playing (not yet: needs a playtest in the browser)
