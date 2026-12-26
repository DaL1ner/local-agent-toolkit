# CONTEXT-PILOT-02 — range-only evidence and compact traces

Two fresh isolated one-turn chats in the same Stratum context, same cloud model and reasoning level, same local model/preset and output cap as CONTEXT-PILOT-01. Prefer order B then A; each chat receives only its own prompt; no other chats or rubric. No file writes or Docker. The task is new: saved content/PDF search across six frozen files (56,534 bytes). A is ordinary efficient source analysis; B uses the new `ranges` mode plus `range-trace`, then performs semantic review with targeted reads/fallback when necessary. This evaluates the combined improved workflow on a new task, not a causal isolation of the two changes. Historical range replay is offline only.

Restart Codex to discover the updated MCP schema. Before and after experiments:

```powershell
cd D:\workspace\local-agent-toolkit
node context-pilot.mjs check --ranges
```

This verifies the six source hashes and exercises the real range-mode serialization with a mock, not real inference. Paste only `prompt-B.md` and `prompt-A.md` into separate fresh chats. If the cloud allowance interrupts a run, preserve the interrupted log, do not mix it with the completed arm. The final answers remain in chat. Report failures or source changes rather than silently discarding them.

Use the fixed 16-point rubric. Grade B's hydrated claims and supporting excerpts independently from B final; range validity alone confers no semantic credit. Measure raw model bytes, hydrated packet bytes, local usage, exact number of references/unique ranges, source read payload, cloud cached/uncached input/output, waits, and wall time. Compare A vs B on the same task and contrast prior pilot descriptively only; byte counts are not token usage. A successful feasibility run requires matching A's final semantic/evidence result and lower observed cloud usage; report latency and any fallback. No automatic retry or weakened evidence checks. Raw logs remain private.
