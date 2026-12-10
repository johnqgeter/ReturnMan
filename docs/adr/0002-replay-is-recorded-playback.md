# Replays play back recordings, not re-simulations

A replay interpolates between recorded positions and orientations of every moving body (including each ragdoll part), captured once per physics step into a ring buffer with stable body IDs. It never re-runs the physics engine and never reads or writes the live physics state. Rapier is not guaranteed to give identical results across browsers and devices, so re-simulating could show a different hit from the one that happened; recording makes replays exact at the cost of memory. Do not "optimise" this into deterministic re-simulation.
