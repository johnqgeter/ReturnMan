# 10: Re-blocking and Blocker recovery after a Shed

**What to build:** Defenders can be Blocked more than once per Return, so the second row of Blockers can pick up Defenders who got past the first. A Blocker who has been Shed needs `blockerShedRecoverySeconds` (1.5) before he can Block anyone again, so a Shed isn't undone by the same Blocker on the next step. The user wants these interaction buffers in place early: animations will fill them later.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Remove the "a Defender can be Blocked only once per Return" rule (ticket 07)
- [ ] New tuning `blockerShedRecoverySeconds` (1.5): a Shed Blocker stands for that long and can't engage anyone, then picks a new target
- [ ] A free (Shed or released) Defender can be Blocked again by any available Blocker
- [ ] Tests through the seam: a Defender who Sheds the front-row Blocker gets picked up by a back-row Blocker; the Shed Blocker can't re-engage within the recovery window and can afterwards; Block-odds tests still pass; determinism
