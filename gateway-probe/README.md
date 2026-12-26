# Docker MCP Gateway probe (0.2.0)

This standalone experiment checks whether a user-installed Docker MCP Gateway can invoke a custom local containerized MCP server and what isolation controls are observable inside its container. It is not a test verifier and cannot execute supplied code. It exposes two parameterless tools: `local_agent_gateway_probe` (fixed marker), and `local_agent_gateway_audit` (limited runtime observations plus two bundled fixtures). No credentials, project mounts or Docker socket are required. The server definition requests `disableNetwork: true`; its actual effect is to be measured. Application files are root-owned and read-only; the process runs as UID/GID 65534.

## Local protocol tests

Run `node --test server.test.mjs isolation.test.mjs` in this directory. The real stdio server tests handshake, discovery, success, argument rejection and two fixed fixtures. A separate policy test verifies missing or weaker isolation observations are not accepted. The fixed failing fixture is expected to fail, and its failure is checked by the audit; it is not itself a regression-suite test. Local Windows execution cannot measure Linux isolation.

## Build and update the existing Docker Desktop profile (user PowerShell)

The following assumes Docker Desktop is running, the `node:24-bookworm-slim` base image is already available locally, and the existing profile connected to Codex is named `profile`. No profile push or remote registry is required.

```powershell
Set-Location D:\workspace\local-agent-toolkit\gateway-probe
docker build --pull=false --network=none -t local-agent-gateway-probe:0.2.0 .
```

Stop if the build fails. From the same directory, update the existing custom server definition:

```powershell
$catalog = Join-Path $env:USERPROFILE '.docker\mcp\catalogs'
New-Item -ItemType Directory -Path $catalog -Force | Out-Null
Copy-Item -LiteralPath .\server.yaml -Destination (Join-Path $catalog 'local-agent-gateway-probe.yaml')
docker mcp profile server add profile --server file://local-agent-gateway-probe.yaml
docker mcp profile show profile
```

Restart Codex to reload the updated profile. The original probe remains unchanged. The new tool should return marker `LOCAL_AGENT_GATEWAY_AUDIT_V1`, `runtime: linux` and fixed verdicts `passing: pass`, `failing: test-failure`. It reports only selected controls, no raw mount paths, environment or credentials.

## Interpretation

`observed-controls-match` means the *sampled controls* meet the resource and configuration envelope of the existing typed verifier (nonroot, no new privileges, seccomp filtering, zero effective/permitted/bounding/ambient capabilities, read-only root, no unexpected mounts, only loopback interfaces, no Docker socket at standard paths, memory <=768 MiB, swap disabled, pids <=64, CPU <=1, writable tmpfs scratch <=128 MiB). Unknown cgroup layouts are intentionally not treated as sufficient. This does not prove that egress is impossible, that seccomp is sufficiently restrictive, that all host mounts or socket paths are absent, or that each invocation is independently isolated. `generatedExecutionAllowed` is always false in this experiment regardless of the observations. Do not mount the Docker socket, publish the profile, enable arbitrary commands, or weaken execution permissions.

## Observed Gateway run — 2026-12-26

The real `MCP_DOCKER` call reached version 0.2.0 on Linux. Both bundled tests returned the expected classifications. The audit returned `insufficient-or-unknown`: UID 65534, no-new-privileges and seccomp enabled, zero non-loopback interfaces, no Docker socket at standard paths, CPU 1; capability sets were not all zero, root was writable, six mounts were outside the limited expected list, memory and swap limits were 2 GiB each, PID limit was unknown, and no qualifying scratch tmpfs was observed. This is not equivalent to the prior explicit Docker sandbox; generated execution remains disabled. The Gateway help exposes CPU/memory settings, but these alone cannot establish the remaining controls or per-job isolation. No privilege relaxation is an acceptable remedy.
