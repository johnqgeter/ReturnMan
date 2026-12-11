# ReturnMan

A first-person browser game about returning a football kickoff as far as possible before being brought down.

## Players

**Returner**:
The single player-controlled character who catches the kick and carries the ball.
_Avoid_: Player (ambiguous with the human), runner, ball carrier

**Defender**:
A computer-controlled member of the kicking team who pursues the Returner and tries to Tackle them.
_Avoid_: Enemy, tackler, opponent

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

**Turnover**:
A loose ball recovered by a Defender. The Return scores zero.
_Avoid_: Fumble, recovery, takeaway

**Safety**:
The Returner carrying the ball out of bounds from inside their own end zone, over the end line or a sideline. It ends the Return, with Return Yards measured to where they went out.
_Avoid_: Out the back, end-line out of bounds

**Return Yards**:
The score of a Return: the distance in yards from where the Returner caught the ball to where the Return ended.
_Avoid_: Score (when the unit matters), distance, yards gained

## Contact

**Bump**:
Defender contact too weak to be a Tackle. It pushes the Returner but does not end the Return.
_Avoid_: Glancing hit, nudge

**Tackle**:
Defender contact strong enough to end the Return. Both the Returner and the Defender go limp.
_Avoid_: Hit, takedown

**Big Hit**:
A Tackle forceful enough to earn an automatic replay. Every Big Hit is a Tackle; not every Tackle is a Big Hit.
_Avoid_: Huge hit, highlight

## Moves

**Juke**:
A sharp sideways cut to the left or right, used to make a Defender miss.
_Avoid_: Strafe, sidestep, cut

**Dive**:
A forward lunge to the ground. It does not end the Return unless a Defender touches the Returner.
_Avoid_: Jump, slide
