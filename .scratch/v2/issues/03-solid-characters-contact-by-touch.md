# 03: Solid characters, contact by touch

**What to build:** Nobody passes through anybody (ADR 0005). The Returner and Defender character controllers collide, and Bump/Tackle are detected when capsules come within a small touch distance, strength still measured as closing speed. After a Bump the Returner can no longer run through the Defender.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Character controllers collide with each other (no overlap between capsules beyond a small tolerance in any test)
- [ ] Contact detected by touch distance; Bump, Tackle and the post-Bump recovery rules behave as before (existing tests pass, adjusted only where they relied on overlap)
- [ ] A test: after a Bump, the Returner running at the recovering Defender is stopped by him, not passed through
- [ ] A test: the Returner can pass between two stationary characters whose gap is slightly wider than a body (use `terrain` or staged characters through the public interface)
- [ ] ADR 0003's contact notes and code comments that describe overlap are updated
