# 10: Re-blocking and Blocker recovery after a Shed

**What to build:** Defenders can be Blocked more than once per Return, so the second row of Blockers can pick up Defenders who got past the first. A Blocker who has been Shed needs `blockerShedRecoverySeconds` (1.5) before he can Block anyone again, so a Shed isn't undone by the same Blocker on the next step. The user wants these interaction buffers in place early: animations will fill them later.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] Remove the "a Defender can be Blocked only once per Return" rule (ticket 07)
- [x] New tuning `blockerShedRecoverySeconds` (1.5): a Shed Blocker stands for that long and can't engage anyone, then picks a new target
- [x] A free (Shed or released) Defender can be Blocked again by any available Blocker
- [x] Tests through the seam: a Defender who Sheds the front-row Blocker gets picked up by a back-row Blocker; the Shed Blocker can't re-engage within the recovery window and can afterwards; Block-odds tests still pass; determinism

## Comments

- Added `blockerHoldRecoverySeconds` (1 s) beyond the ticket: once re-blocking was allowed, a Blocker whose Hold ended was still touching his Defender (whose path was blocked by the Blocker's capsule) and re-Held him at once, so Holds never ended. 0.5 s was too short for the Defender to get around him.
