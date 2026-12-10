# Rapier as the physics engine

The game is built on Rapier (compiled to WebAssembly) at a fixed 60 Hz step, with Three.js rendering decoupled from simulation. Ragdolls, character control and impulse-based contact detection all depend on its joint and contact-event APIs, so replacing it would mean rewriting most of the gameplay systems. Chosen over lighter JS engines (cannon-es, Ammo.js) for its performance, its stability with jointed ragdolls, and its maintained TypeScript bindings.
