# 04: Big Hit and replay

**What to build:** An especially hard Tackle is a Big Hit and replays automatically after the Return ends, from ~3 s before the hit to ~2 s after, with an orbiting third-person camera that slows around the impact. Any key skips. R replays the most recent Tackle. Replays read only the recorder (ADR 0002).

**Blocked by:** 03

**Status:** ready-for-agent

- [x] New tuning `bigHitThreshold` (> `tackleThreshold`); a Tackle at/above it also emits a Big Hit event and the result marks it
- [x] Tests: Big Hit above the threshold; a Tackle between the thresholds is not a Big Hit; the recording after a Big Hit covers ≥3 s before and ≥2 s after the hit (raise `recorderSeconds` if needed)
- [ ] Shell replay player: interpolates recorded frames by stable ID onto the meshes/rigs (ragdoll parts included), separate replay camera orbiting the contact point, slow motion near impact, any key skips, clean return to gameplay camera and HUD
- [ ] Automatic replay only after a Big Hit; R replays the most recent Tackle; the simulation does not advance during a replay
- [ ] Replay feel verified by playing (leave unticked)
