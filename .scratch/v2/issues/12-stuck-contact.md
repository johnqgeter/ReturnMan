# 12: Stuck contact: a Defender pressed against the Returner

**What to build:** A Defender who stays in contact with the ball carrier must not leave the Return stuck. Today contact only counts on the first step two capsules touch; a Defender who Bumps the Returner at almost no closing speed can stay pressed against him indefinitely without any further contact registering, wedging the Returner in a pile for good (seen in 2-5 of 80 scripted Returns after lead blocking, ticket 11). Found by the ticket 11 agent; added by the orchestrator.

**Blocked by:** 11

**Status:** ready-for-agent

- [x] Decide and document the rule; recommended: a Defender who is still touching the ball carrier once his Bump recovery has ended wraps him up, which counts as a Tackle at that spot (a sustained contact is a takedown, not an endless shove)
- [x] A test reproduces the stuck case through the seam (a near-zero-speed contact that stays pressed) and shows the Return now ends
- [x] Remove the 40 s per-Return cap workaround in `outcomeFrequencies` if it's no longer needed
- [x] Existing Bump/Tackle/Big Hit tests still pass; perf unchanged
