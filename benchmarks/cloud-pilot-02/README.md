# CLOUD-PILOT-02 — repeated controlled experiment

Repeat CLOUD-PILOT-01 on the identical frozen source, contract, local model, skills, repair budget, cloud model and reasoning level. The only intended procedure changes are long tool waits, identical output permissions, and a rotated sequential order (B, C, A). The old candidates and scores remain untouched. This is a feasibility repetition, not a population-wide estimate or a subscription-limit forecast.

Use the same Stratum project context as in the first experiment. Before running, ensure each new chat may write specifically to `D:\workspace\local-agent-toolkit\benchmarks\cloud-pilot-02`. Do not broaden to full filesystem access. If the application does not permit that directory, stop and resolve access rather than manually transferring code or changing the project. Each prompt checks its own write access before generation. Paste only the corresponding prompt from this directory into each fresh one-turn chat. Do not let agents read other candidates, prior results, this README or the scorer. Sequential order: **B → C → A**. No other tasks in those chats. Record any deviation, including a failed write probe or short wait.

In ordinary user PowerShell with the same verifier service running:

```powershell
cd D:\workspace\local-agent-toolkit
node cloud-pilot.mjs oracle-smoke --repeat
```

Require baseline pass and all ten mutants detected. Then run the three prompts. Once all three candidates exist:

```powershell
node cloud-pilot.mjs score --repeat
node cloud-pilot.mjs usage '<A rollout.jsonl>' '<B rollout.jsonl>' '<C rollout.jsonl>'
```

`--repeat` selects only the second experiment directory. Scores are written once, never over the first experiment. The usage command accepts paths in A, B, C order regardless of execution order. It reports cumulative cloud telemetry plus `waiting.calls`, `waiting.shortCalls` (requested wait shorter than 30 seconds), `waiting.unknownDurationCalls`, `waiting.ambiguousUpdates`, and token deltas for isolated `wait` calls. Short requested intervals are not equivalent to actual waiting time; a long wait may return early on completion. The attribution is descriptive, not a counterfactual cost estimate. If the agent cannot use longer waits, record that limitation. Raw logs may contain private content; do not paste them into chats.

Success criteria: all three candidates saved directly, no cross-arm reuse, same source hash and verifier image, all baseline tests pass, no short waits or unexplained ambiguous attribution, and repeat comparison of uncached input, cached input, output, mutation score and wall time. A protocol deviation is reported rather than silently discarded. Do not interpret equal mutation scores as proof of equal complete quality. No new mutation set, compactness skill or task size change in this repeat.
