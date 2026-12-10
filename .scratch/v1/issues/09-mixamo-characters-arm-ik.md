# 09: Mixamo characters and arm IK

**What to build:** The Returner and Defender look like football players: one Mixamo model in two uniform tints, animated for idle, running, and catching, with the hands reaching for the ball automatically as it enters the pre-catch zone. Movement and collisions stay on the capsules (ADR 0003).

**Blocked by:** 05, 07

**Status:** ready-for-agent

- [x] One rigged low-poly Mixamo model used for both characters, with material tints for the two uniforms
- [x] Idle, run, and catch animations driven from the world snapshot; the skeleton is visual only (Xbot has no catch clip: the body plays idle/walk/run and the catch is the arm IK, per the spec)
- [x] Pre-catch zone around the Returner triggers arm IK that drives the hands toward the ball; the catch clip animates only the body
- [x] Ball appears in the hands after a clean catch
- [ ] Camera and over-the-shoulder view still frame the ball well with the full body visible (over-the-shoulder pulled back to 3.2 m so the feet fit; to be confirmed by playing)
- [ ] Verified by playing; existing simulation tests still pass unchanged (tests pass unchanged plus test/arm-reach.test.ts; not yet played in a browser)
