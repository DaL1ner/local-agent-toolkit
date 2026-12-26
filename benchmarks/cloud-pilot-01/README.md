# CLOUD-PILOT-01: pilot comparing cloud agent, plain local delegation and verified local delegation

One real, frozen TypeScript module (`graphViewState.ts`), three fresh one-turn Codex sessions, same OpenAI model, reasoning level, project and user settings. Keep the existing verifier service running. Use the same user prompts from `prompt-A.md`, `prompt-B.md`, `prompt-C.md` (paste only the applicable prompt into each new chat); do not let an agent read this document or the private scorer. Run sequentially. This is a feasibility pilot, not statistical evidence. Do not reuse the previous graph test output: each new session starts independently. Record wall time and final agent summary, and keep each distinct rollout filename. Do not send rollouts themselves into a chat. Raw cached/uncached input and output are kept separately; usage is client telemetry and not a subscription-limit forecast.

Before running agents, validate the fixed oracle from normal user PowerShell (`node cloud-pilot.mjs oracle-smoke` in toolkit root). It checks a fixed reference against baseline and ten mutants using the authorized verifier service. Require baseline pass and all ten mutants detected. If any failure, stop and report it. The Codex command environment cannot connect to loopback (ETIMEDOUT); all agents use the new explicit `check_test_candidate` MCP tool for baseline checks, not command execution. A fresh Codex restart is needed to discover this tool; no configuration changes. Candidate artifacts are A.mts, B.mts, C.mts in this directory, never in Stratum. Do not show the private scorer or reference to agents. Check that the source hash stays unchanged. If an arm fails to generate, report failure; do not silently discard or replace that arm. If a candidate cannot be saved, record this and preserve it separately.

After all three candidates exist, from normal user PowerShell:

```powershell
cd D:\workspace\local-agent-toolkit
node cloud-pilot.mjs score
node cloud-pilot.mjs usage '<A rollout.jsonl>' '<B rollout.jsonl>' '<C rollout.jsonl>'
```

Score checks an unchanged baseline, then each separately modified source. Only test failures count as detected mutants; compile failures and infrastructure errors invalidate that score. Baseline failure means no mutant score. Scores are written once to `score.json`. Do not modify candidates after scoring. Mutation detection is an approximation, not complete semantic quality. Agent final summaries capture cloud-made corrections and local usage. Additional repetitions should use rotated order and a new task; do not infer savings from one pilot or subtract cached tokens using a fictitious billing weight.
