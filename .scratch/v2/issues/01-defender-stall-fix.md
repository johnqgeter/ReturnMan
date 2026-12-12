# 01: Fix the Defender's one-step stall

**What to build:** The Defender runs at a steady speed. Today his character controller occasionally stalls for a single physics step (about twice a second) at certain ground spots, quietly making him slower than his tuned speed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] Root cause found and explained in the report (diagnose before fixing)
- [x] A test shows a pursuing Defender on the flat field moves within tolerance of his tuned speed on every step, not just on his fastest step
- [x] Existing Defender speed tests no longer need the "fastest step" workaround (simplify them)
- [x] If the Returner's controller shares the cause, fix it there too and test it
