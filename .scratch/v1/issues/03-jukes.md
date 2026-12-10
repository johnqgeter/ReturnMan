# 03: Jukes

**What to build:** The player presses A or D to Juke: a sharp cut to the left or right, limited by a cooldown so it is a deliberate move.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Juke request in the control intent applies a sharp lateral cut relative to the Returner's heading
- [ ] Cooldown of about one second (configurable); a Juke requested during cooldown is ignored
- [ ] Input adapter maps A/D to Juke left/right (not strafing)
- [ ] Tests: a Juke displaces the Returner sideways; a second Juke within the cooldown has no effect; a Juke after the cooldown works
