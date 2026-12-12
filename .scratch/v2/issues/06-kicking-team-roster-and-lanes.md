# 06: Kicking Team roster and Lanes

**What to build:** The single Defender becomes a full Kicking Team: 10 Defenders plus the kicker, lined up on the kick line, each running his Lane and converging toward the landing spot, then the ball carrier or Loose Ball, more strongly as he gets closer. Each player has speed and strength Ratings drawn from a default Team Profile with small seeded variation.

**Blocked by:** 04, 05

**Status:** ready-for-agent

- [x] Tuning: `kickingTeamSize` (11, kicker included), Lane spacing, `convergeDistanceYards` (~15), the default Team Profile (Rating means and seeded spread), kicker trailing distance
- [x] Roster with stable IDs (e.g. `defender-1`..`defender-10`, `kicker`); everything keyed to the single `defender` id generalised (contact, ragdolls, collision groups, recorder, renderer tints/rigs, Loose Ball Recovery, Big Hit)
- [x] Lane behaviour: far from the target a Defender's path stays close to his Lane; within `convergeDistanceYards` he pursues fully; the blend grows smoothly between
- [x] The kicker trails the play as a safety net
- [x] Contact: every Defender can Bump; the first Tackle-strength contact makes the Tackle; only the tackler and Returner ragdoll; everyone else stops
- [x] Speed Ratings change top speed; strength Ratings are exposed for ticket 07
- [x] Settings: "Defender" checkbox becomes "Defenders" (whole Kicking Team)
- [x] Tests through the seam for roster IDs, Lane-then-converge paths, first-Tackle-wins, Ratings affecting speed, determinism; existing single-Defender tests adapted via `kickingTeamSize: 1` where that keeps them meaningful
- [x] Perf test added for an 11-Defender Return; report the numbers
