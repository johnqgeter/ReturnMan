# ReturnMan

A browser game about returning a football kickoff as far as possible before being brought down.

## Players

**Returner**:
The single player-controlled character who catches the kick and carries the ball.
_Avoid_: Player (ambiguous with the human), runner, ball carrier

**Defender**:
A computer-controlled member of the Kicking Team who covers the kick and tries to Tackle the Returner.
_Avoid_: Enemy, tackler, opponent

**Blocker**:
A computer-controlled member of the Return Team who blocks Defenders to open room for the Returner. Blockers never go for the ball.
_Avoid_: Teammate, lineman, ally

**Kicking Team**:
The side that kicks off: the Defenders.
_Avoid_: Coverage team, defense

**Return Team**:
The side that receives the kick: the Returner and the Blockers.
_Avoid_: Receiving team, offense

**Team Profile**:
The set of Ratings and tendencies a team's players are drawn from, so that different teams can play differently.
_Avoid_: Team stats, difficulty

**Difficulty**:
A preset of how good the Kicking Team is: Rookie, Veteran or Hall of Fame. Easier presets make the Defenders slower, weaker and slower to turn.
_Avoid_: Level, skill setting

**Rating**:
One of a player's strengths drawn from their Team Profile, such as speed or blocking strength.
_Avoid_: Stat, attribute, level

## Play

**Return**:
One attempt, from the kick until the play ends. The unit that is scored.
_Avoid_: Play, run, round, attempt

**Muff**:
A failed catch: the kick either lands untouched or reaches the Returner with a Catch Score too low to hold.
_Avoid_: Drop, fumble, miss

**Catch Score**:
How cleanly the ball meets the Returner's hands, judged on relative ball speed, contact angle, and whether the Returner was moving toward the ball. It decides only between a clean catch and a Muff.
_Avoid_: Catch rating, catch quality

**Pre-catch zone**:
The space around the Returner in which an incoming kick makes the arms reach for the ball automatically. It only moves the arms; the catch itself is decided at the hands.
_Avoid_: Reach zone, catch radius

**Landing Marker**:
A ghost marker on the field showing where the kick will come down. On by default; the player can turn it off.
_Avoid_: Ghost, target, landing preview

**Loose Ball**:
A kick that has been Muffed and is still live, for a short time, for the Returner or a Defender to recover.
_Avoid_: Fumble, live ball

**Recovery**:
Gaining possession of a Loose Ball.
_Avoid_: Pickup, scoop

**Turnover**:
A Loose Ball recovered by a Defender. The Return scores zero.
_Avoid_: Fumble, takeaway

**Touchback**:
A Loose Ball going out of bounds from inside the Returner's own end zone. It ends the Return.
_Avoid_: Out the back (for a Loose Ball), dead ball

**Possession Spot**:
Where the Returner first gained possession of the ball, by a clean catch or a Recovery. Return Yards are measured from it.
_Avoid_: Catch spot (when a Recovery is possible), start spot

**Safety**:
The Returner carrying the ball out of bounds from inside their own end zone, over the end line or a sideline. It ends the Return, with Return Yards measured to where they went out.
_Avoid_: Out the back, end-line out of bounds

**Return Yards**:
The score of a Return: the distance in yards from the Possession Spot to where the Return ended.
_Avoid_: Score (when the unit matters), distance, yards gained

## Contact

**Bump**:
Defender contact too weak to be a Tackle. It pushes the Returner but does not end the Return.
_Avoid_: Glancing hit, nudge

**Tackle**:
Defender contact strong enough to end the Return. Both the Returner and the Defender go limp.
_Avoid_: Hit, takedown

**Lane**:
The strip of field a Defender is assigned to run down in coverage, keeping the Kicking Team spread out before it converges on the ball.
_Avoid_: Gap, assignment, zone

**Block**:
A Blocker locked together with a Defender. It ends in a Hold, a Shed, or a Pancake.
_Avoid_: Engagement, matchup

**Hold**:
A Block in which neither player falls and the Defender is kept out of the chase.
_Avoid_: Stalemate, lock

**Shed**:
A Defender breaking free of a Block and resuming the chase.
_Avoid_: Escape, beat the block

**Pancake**:
A Block in which the Defender is knocked flat and out of the Return.
_Avoid_: Knockdown, flatten

**Lead Block**:
A Blocker with nobody to Block running ahead of the Returner to take on the Defender threatening his path.
_Avoid_: Escort, convoy

**Big Hit**:
A Tackle forceful enough to earn an automatic replay. Every Big Hit is a Tackle; not every Tackle is a Big Hit.
_Avoid_: Huge hit, highlight

## Moves

**Juke**:
A sharp sideways cut to the left or right, used to make a Defender miss.
_Avoid_: Strafe, sidestep, cut

**Truck**:
The Returner lowering his shoulder to run through a Defender. A Truck that wins knocks the Defender down for the rest of the Return; one that loses is a Tackle.
_Avoid_: Stiff arm, Dive

**Hit power**:
A Defender's force in contact, from his strength and speed Ratings.
_Avoid_: Tackle rating, hit strength

**Truck power**:
The Returner's force in a Truck, from his strength and speed Ratings; the same idea as hit power, named for the Returner.
