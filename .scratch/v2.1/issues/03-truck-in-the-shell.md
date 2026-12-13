# 03: Truck in the shell

**What to build:** Space sends the Truck request (one per press, ignoring key repeat), replacing any Dive placeholder in the input adapter. A small HUD cue shows the Truck window and the cooldown, and a winning or losing Truck is announced briefly (e.g. "Trucked!"). Settings/help text mentions Space. See `.scratch/v2.1/spec.md`.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Space triggers a Truck while carrying; repeat events don't (needs the user's playtest; code ignores `e.repeat`, one request per press)
- [ ] Cue for window and cooldown; outcome message (needs the user's playtest)
- [x] Controls help updated; typecheck and build pass
