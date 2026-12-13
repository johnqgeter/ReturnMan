# 01: Hit power and Returner Ratings

**What to build:** Defenders get hit power (`0.7 × strength + 0.3 × speed` from their Ratings; weights in tuning) and their contact strength becomes closing speed × hit power, deciding Bump, Tackle and Big Hit. The Returner gets fixed Ratings in tuning (`returnerRatings`, default speed 1, strength 1); his speed Rating scales his movement speeds, and his Truck power (same formula) is exposed for ticket 02. See `.scratch/v2.1/spec.md`.

**Blocked by:** none

**Status:** ready-for-agent

- [x] Hit power weights live in tuning with units/comments; a stronger Defender Tackles at a closing speed where a weaker one only Bumps (test through the seam with a custom Team Profile)
- [x] The `tackle`/`big-hit` contact strength reported in events reflects hit power
- [x] `returnerRatings` in tuning; a Returner speed Rating of 1.2 runs 20% faster; default 1/1 changes nothing
- [x] Existing tests pass (adjust only those whose expectation is now derived from tuning)
