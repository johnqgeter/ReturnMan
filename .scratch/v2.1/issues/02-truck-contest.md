# 02: The Truck contest

**What to build:** A `truck` request in `ControlIntent` (like `juke`). While carrying, it starts a Truck window (`truckSeconds` 0.4) at reduced speed (`truckSpeedFactor` ~0.85) with no Juke or strafe, then a cooldown (`truckCooldownSeconds` 1). A Defender first touched during the window is resolved by the Truck contest in the spec: Big Hit strength always beats it, Bump strength always loses to it, otherwise seeded odds (`truckBaseOdds` 0.5, weighted by (Truck power ÷ hit power)^`truckPowerWeight`) on its own random stream so kicks are unchanged for a seed. Win: Defender ragdolls and stays down for the Return (out of the play like a Pancake), Returner stumbles (`truckStumbleSeconds` 0.3 at a reduced speed). Lose: normal Tackle. Emits a `truck` event with the outcome; snapshot exposes whether the Returner is trucking (for the shell). See `.scratch/v2.1/spec.md`.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] Truck only while carrying; ignored before the catch, during a Loose Ball, during cooldown; a held request doesn't extend the window
- [x] Window speed, no Juke/strafe, cooldown and stumble each tested
- [x] Contest rules tested: forced outcomes via tuning, and the odds over many seeds (equal power ≈ 50%, a stronger Returner wins more)
- [x] A trucked Defender stays down, never pursues or recovers a Loose Ball for the rest of the Return (Loose Ball part N/A: a Truck needs possession, and a Loose Ball only follows a Muff, so they can't share a Return)
  (Stays down, never pursues or wraps up: tested. Loose Ball: unreachable, since no Loose Ball can follow possession; he shares the Pancaked Defenders' out-of-play set, which Recovery skips. Not separately tested.)
- [x] Perf test: repeated winning Trucks (up to 10 Defenders down) within budget
