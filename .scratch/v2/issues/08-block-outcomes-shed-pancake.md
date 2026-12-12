# 08: Block outcomes: Hold, Shed, Pancake

**What to build:** Every Block resolves through a seeded contest weighted by the Blocker's and Defender's strength Ratings: most are Holds, some Defenders Shed and resume the chase, and a rare Pancake knocks the Defender flat as a ragdoll, out of the Return.

**Blocked by:** 07

**Status:** ready-for-agent

- [x] Tuning: base odds for Hold/Shed/Pancake, how strength Ratings shift them, Shed struggle time
- [x] Events for Shed and Pancake; a Shed Defender resumes pursuit; a Pancaked Defender becomes a proxy ragdoll (ADR 0003) recorded by stable ID and is out of the Return
- [x] Pancakes never trigger a Big Hit or replay
- [x] Tests through the seam: outcome frequencies over many seeded Blocks match the tuned odds within tolerance; stronger Defenders Shed more; Pancake ragdoll parts recorded; Shed Defender pursues again; determinism
- [x] Perf stress test with many Pancakes (raised odds); report numbers; if over the 4 ms budget, report it and propose the knob (odds or a ragdoll cap) rather than silently degrading
