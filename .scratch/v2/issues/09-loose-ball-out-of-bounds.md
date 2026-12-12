# 09: Loose Ball out of bounds and Touchback

**What to build:** A Loose Ball that leaves the field ends the Return. Out of bounds on the field of play: the Return ends as out of bounds. Out of bounds from inside the Returner's own end zone (end line or sideline): the Return ends as a Touchback. Neither scores anything yet (0 Return Yards); the HUD shows "Out of bounds" or "Touchback". Scoring is revisited with the win condition (backlog 01).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] A Loose Ball whose centre crosses a sideline on the field of play ends the Return, reason `out-of-bounds`, 0 Return Yards, end spot at the crossing
- [x] A Loose Ball leaving the own end zone (end line, or a sideline while inside the end zone) ends the Return, reason `touchback`, 0 Return Yards; HUD label "Touchback"
- [x] Tests through the seam for both (stage a Muff with a kick and roll that leaves the field; tuning such as a lower `looseBallRollDamping` is fine), plus determinism
