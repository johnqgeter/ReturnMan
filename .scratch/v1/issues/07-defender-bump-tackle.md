# 07: Defender, Bump, and Tackle

**What to build:** One Defender covers the kick and chases the Returner. Light contact is a Bump that pushes the Returner without ending the Return; strong contact is a Tackle that ends the Return at that spot. Characters stay as capsules here; ragdolls come in 10.

**Blocked by:** 05

**Status:** ready-for-agent

- [x] Defender is a capsule that starts on the kick line and releases when the ball is kicked
- [x] Defender steers toward the Returner's predicted position (pursuit), with top speed a configured amount below the Returner's sprint
- [x] Defender–Returner contact impulse compared with one Tackle threshold from the tuning configuration (contact strength = closing speed along the line between capsule centres at first touch, m/s; see `tackleThreshold`)
- [x] Below the threshold: Bump event, physical push only, Return continues
- [x] At or above: Tackle event, Return ended at the Tackle spot with Return Yards
- [ ] Defender is rendered in a different color from the Returner (renderer tints the `defender` capsule red vs the Returner's blue; not verified in a browser)
- [x] Tests: Defender closes on a Returner walking straight; a sprinting Returner with a head start outruns them; light contact gives Bump and play continues; strong contact gives Tackle and the Return ends at that spot
