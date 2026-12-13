# Clean up ragdolls when many are on the field

Status: needs-triage

Pancaked and trucked Defenders stay down as ragdolls for the rest of the Return, and the Pancake stress test spikes to ~13 ms on single steps with 11 ragdolls. If this shows up in play, add logic to retire old ragdolls as new ones are created (e.g. freeze the oldest into a static pose, or cap the number of live ragdolls). Only if perf requires it. Raised in v2.1.
