# v3 vision: game structure, modes and progression

Status: needs-triage (to be grilled after v2.1 ships)

Captured from the user's own description; nothing here is decided beyond what they stated. Supersedes backlog 01 (win condition) and the stamina half of backlog 02.

## Scoring (both modes)

- Touchdown: 7 points.
- Reaching field goal range (the opponent's 35 yard line): 3 points.
- Safety: 2 points to the opponent.
- So a team down by 2 can win by getting into field goal range.

## Mode 1: Seasons (single player)

- The player works through a season of premade teams, each with different attributes and Lane structures.
- A game is won by scoring the game-winning touchdown (with the scoring above, field goal range can also decide it).
- Difficulty presets (Rookie, Veteran, Hall of Fame) scale the Kicking Team's speed, strength and turn rate; Seasons can set one per opponent. Already built on the playtest branch as a Settings dropdown (Hall of Fame = the tuning as it stands).
- Later, in the art pass: a HUD styled like a live NFL broadcast, with a score bug.

## Mode 2: Head to Head

- Each player runs a full team: Defenders, Blockers and the Returner.
- Matchmaking pairs players with similar overall team attributes.
- Players take turns returning kicks; the first to 21 wins.

## Team building and upgrades

- **Returner** upgrades, choosing what to specialise in: pure speed, agility (Jukes, change of direction), acceleration, stamina (replaces the Juke cooldown) and truck strength.
- **Blockers**: edit their formation, and upgrade strength, toughness (how fast they recover from a Shed) and speed.

## Open questions for the v3 grilling

- What a "game" is in Seasons (how many Returns, who kicks, does the opponent score?).
- How Head to Head turns work (alternating kicks, or a fixed number per side?), and what controlling the Defenders means for the kicking player.
- Where field goal range is checked: on reaching the 35 (the Return ends there?) or only where the Return ends.
- How upgrades are earned, and how "overall team attributes" is computed for matchmaking.
- Online multiplayer needs networking: an ADR-sized decision (the fixed-step deterministic core makes lockstep or replay-based sync plausible).
- Muff, Touchback and Out of bounds scoring under the new rules.
