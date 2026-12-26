# CONTEXT-PILOT-01 — evidence-based context extraction

Question: can a local model read a bounded set of real source files and reduce the cloud agent's end-to-end usage without losing important facts? Two fresh one-turn Codex sessions, same Stratum project, cloud model, reasoning level and permissions. A is ordinary efficient source analysis; B delegates one extraction to the local model then reviews and, if needed, reads selected source ranges. A may use targeted search (not forced full-source reads); B may fall back on scoped sources; report fallback. Final answers are in chat, no file writes, no Docker or execution needed. Use the existing local-agent MCP and llama.cpp; keep configuration unchanged. Do not mix the two chats or let agents access the reference rubric, old answers or the experiment directory. Paste only the corresponding prompt. Run sequentially, preferably A then B.

Preflight before and after the two runs in ordinary PowerShell:

```powershell
cd D:\workspace\local-agent-toolkit
node context-pilot.mjs check
```

Stop if any source differs from the frozen manifest. The preflight also exercises the existing local-agent serializer with a mock provider and reports input bytes; this is not a real inference or a measured token count. The six actual files are 67,347 raw bytes. The local model sees numbered full files; the cloud may read selectively.

After both runs use separate session JSONL logs and the existing meter, for example:

```powershell
node cloud-usage.mjs '<A rollout.jsonl>'
node cloud-usage.mjs '<B rollout.jsonl>'
```

Grade Q1–Q8 with the frozen `rubric.md` (16 points), including quality of evidence, unsupported statements and unknowns. Independently grade the raw local response from the B tool output, then the final cloud report; do not fix either after grading. Capture token usage (cached input, uncached input, output; not subscription quota), waits, wall time, local usage, local output bytes, selected source reads/bytes where measurable from logs, citation validation, fallback, final answer score. Do not publish private raw logs. Exact local quote verification does not validate semantic meaning or completeness. Scope compliance and unknowns are part of the assessment.

Decision rule for this feasibility pilot: B must match A on semantic/evidence quality without any new critical unsupported inference, and improve observed cloud usage; distinguish input and output and report latency. A local-only response can be diagnostically useful even if B fails. Do not infer general savings from one pair. If successful, repeat with fresh source/task and vary volume/complexity; if unsuccessful, identify whether local extraction, verbose result, cloud review or infrastructure is the bottleneck before changing skills or adding retries.
