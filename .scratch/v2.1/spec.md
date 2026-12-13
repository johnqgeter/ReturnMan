# Spec: ReturnMan v2.1: Truck and hit power

Status: ready-for-agent

## Problem Statement

The Returner can only avoid Defenders by running around them (moves, Jukes). Real returners also run through tacklers. And every Defender hits equally hard for a given closing speed: a Defender's strength only matters against Blockers. v3 will add Returner upgrades (including truck strength), so the Returner needs Ratings the same way Defenders and Blockers have them.

## Solution

- **Hit power** (Defenders): a derived Rating, `0.7 × strength + 0.3 × speed`, computed from the Defender's Ratings (never drawn on its own). A Defender's contact strength is closing speed × hit power, so harder hitters reach Tackle and Big Hit more easily. With Ratings averaging 1, average behaviour is unchanged.
- **Returner Ratings**: fixed in tuning (`returnerRatings: { speed: 1, strength: 1 }`). His speed Rating scales his run, sprint, backpedal and strafe speeds. His **Truck power** is the same formula as hit power, named separately because it only matters for the Truck. At 1/1 he plays exactly as today.
- **Truck** (Space): while carrying, a tap of Space lowers the Returner's shoulder for a 0.4 s window. During it he runs at about 85% speed and can't Juke or strafe. A Defender he first touches during the window is decided by a Truck contest instead of the usual Bump or Tackle:
  - Contact at or above Big Hit strength: the Defender always wins (a normal Big Hit).
  - Contact below Tackle strength (would have been a Bump): the Truck always wins.
  - Otherwise seeded odds, like a Block: about 50% at equal power, shifted by (Truck power ÷ hit power) raised to a weight.
  - **Truck wins:** the Defender is knocked down as a ragdoll and stays down for the rest of the Return (out of the play, like a Pancake). The Returner stumbles for about 0.3 s at reduced speed, then carries on.
  - **Truck loses:** a normal Tackle (a Big Hit if strong enough).
- **Buffers** (room for animations later): the 0.4 s window, a 1 s cooldown before the next Truck (stamina replaces it in v3), and the 0.3 s stumble after a win.
- Space does nothing before the catch or during a Loose Ball; holding it doesn't extend the window.

## Out of scope

- A replay for a winning Truck (backlog 08).
- Ragdoll clean-up when many lie on the field (backlog 09; only if perf requires it).
- Blockers using hit power (they keep strength for Blocks).
- Stamina, upgrades, game modes (v3, `.scratch/v3/vision.md`).

## Testing

All through the simulation seam, test-first. Contest odds are verified statistically over seeds, like the Block odds. Perf: a scenario with repeated successful Trucks (up to 10 Defenders down) must stay within budget.
