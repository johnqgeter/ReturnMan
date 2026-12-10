# 04: Snapshot recorder

**What to build:** Every moving body is recorded once per physics step into a bounded ring buffer, keyed by stable body ID, so v2 can add Big Hit replays without rework. No replay UI or camera in v1 (ADR 0002).

**Blocked by:** 01

**Status:** ready-for-agent

- [x] Every moving body has a stable ID that persists for the life of the Return
- [x] Ring buffer captures each moving body's transform once per physics step, covering a configurable ~5 to 8 seconds
- [x] Recorder only captures; it never writes to physics state
- [x] Simulation exposes read access to the recorded buffer
- [x] Tests: buffer contains every moving body by stable ID; buffer length is bounded by the configured duration; the same seed and inputs give identical events whether or not the buffer is read
