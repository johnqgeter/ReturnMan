# 05: Loose Ball and Recovery

**What to build:** A Muff no longer ends the Return immediately: the ball is a Loose Ball for ~3 s. If the Returner reaches it first, the Return continues and Return Yards are measured from the Possession Spot. If the Defender reaches it first it's a Turnover scoring zero. If nobody does, it's a Muff scoring zero. The player can always find the ball.

**Blocked by:** 03

**Status:** ready-for-agent

- [x] New tuning `looseBallSeconds` (~3); new phase/state for the Loose Ball exposed in the snapshot
- [x] Returner Recovery → carrying, with the Possession Spot set; Return Yards measured from the Possession Spot (rename catch spot to Possession Spot in the interface)
- [x] Defender Recovery → Return ended, reason `turnover`, zero Return Yards; HUD label "Turnover"
- [x] Timeout → Return ended as a Muff, zero Return Yards
- [x] Tests for each of the above through the seam, plus: a Return after a Recovery scores from the Possession Spot; determinism
- [ ] Shell: edge-of-screen marker when the Loose Ball is off-screen, ground ring, a sound cue on the Muff, brief camera nudge toward the ball (verified by playing)
