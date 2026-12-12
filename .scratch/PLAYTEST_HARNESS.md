# Playtesting Harness for the Kickoff Return Game

## Why

Playtesting currently depends on a person in the browser. Claude can't see what's happening on screen, so feedback on movement, tackling, and pacing only comes from the developer's own play sessions. A harness lets Claude play the game headlessly, observe what happens, and judge it against the feel the developer wants. It also makes playtesting repeatable: the same scenarios can be rerun after each change to see whether a tweak helped or broke something.

## Goal

A tool that:

1. Loads the game in a headless browser and plays kickoff returns automatically.
2. Records the game state every physics tick: player and defender positions, velocities, ball carrier, tackle and broken-tackle events, the score, and the outcome of each run.
3. Captures screenshots at key moments (kickoff, catch, first contact, touchdown or tackle).
4. Writes a summary report with metrics and screenshots that a reviewer, human or Claude, can read and compare against the target feel.

## Proposed approach

### 1. Expose game state through a single hook

The game should publish a read-only snapshot of its state on each tick, for example `window.__playtest = { tick, player, defenders, ball, events, score }`. Reading positions from Rapier directly would work too, but a hook the game owns is more stable across refactors. Keep the hook behind a debug flag or build condition so it doesn't ship.

### 2. Make time deterministic

Step physics on a fixed timestep and let the harness drive ticks, rather than relying on wall-clock time. Same seed plus same inputs should give the same run. This is what makes before-and-after comparisons meaningful. If the game already uses a fixed step, the harness just needs to advance it manually.

### 3. Drive input

Two input sources, both supported:

- **Scripted scenarios:** a list of timed inputs (for example, "run left at tick 30, cut right at tick 55") for reproducing specific situations.
- **A simple bot policy:** each tick, the bot looks at the defenders and the open lane and picks an input. Start with a naive policy (run toward the end zone, juke when a defender is within range) and improve it over time. The bot doesn't need to be good; it needs to be consistent enough to expose problems like unreachable lanes, unrealistic tackles, or dead zones.

### 4. Run many episodes

Each episode is one kickoff through to a result. Run dozens or hundreds per configuration with different seeds. Aggregate results rather than trusting a single run.

### 5. Log everything per tick

Write a JSON Lines file per episode, one line per tick, with the state snapshot and any events. This is the raw data the report is built from.

### 6. Produce a report

The summary should include:

- Outcome distribution: touchdowns, tackles, fumbles, out of bounds, and their rates.
- Average and median yards gained, and time to contact.
- Tackle and broken-tackle counts, and how often the carrier was caught from behind versus head-on.
- Screenshots at the moments that matter, grouped by outcome.
- Flags for anomalies: stuck states, ball clipping through bodies, runs that never end, positions outside the field.
- A short written read of how the runs feel, checked against the target feel the developer provides.

### 7. Compare across changes

Store reports with the git commit or config hash so two runs can be diffed. The most useful question after a change is "did the return rates move in the direction I wanted, and did anything else break?"

## Implementation notes

- Use Playwright with Chromium, headless, with a fixed viewport so screenshots are stable.
- Run the game with a dev server or a static build, whichever is easier to script.
- Keep the harness in its own folder (for example `tools/playtest/`) so it doesn't touch game code beyond the state hook.
- Start with a single scenario and a naive bot, confirm the logs and screenshots look right, then expand.

## Open questions for whoever picks this up

- How is the game loop structured, and is the physics step already fixed?
- Where does game state live, and can the snapshot hook read it without refactoring?
- What are the input bindings, and can they be simulated through keyboard events or through a direct input API?
- What does "good feel" concretely mean? Target numbers (for example, average return yards, tackle rate) or qualitative criteria would make the report's judgment specific.
- Should the bot be tuned to a human-like skill level, or left as a stress tester?

## Definition of done for v1

- One command runs N episodes and writes logs, screenshots, and a summary report.
- The state hook is in place and documented.
- A rerun with the same seed reproduces the same outcomes.
- The report flags at least one real issue or confirms that none were found, with evidence.
