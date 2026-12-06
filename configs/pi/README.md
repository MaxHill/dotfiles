# Pi engineering setup

Pi 1.8.0 runs the main agent and specialist sessions. The main agent owns the objective, decisions, integration, review, and verification.

Pi does not include a built-in subagent tool. This setup uses a small local extension over Pi's native JSON-mode CLI. It does not install a third-party orchestrator or fork Pi.

## Files and responsibilities

| Path under `.pi/agent/` | Responsibility |
|---|---|
| `APPEND_SYSTEM.md` | Technical-lead instructions. Pi's built-in system prompt remains intact. |
| `agents/*.md` | Specialist purpose, model, thinking level, and tool permissions. |
| `extensions/subagent/agents.ts` | Agent discovery and legacy definition support. |
| `extensions/subagent/index.ts` | Delegation interface, trust checks, session budget, results, and usage reporting. |
| `extensions/subagent/runtime.ts` | Exclusive writer queue, child CLI execution, deadlines, and bounded output. |
| `extensions/subagent/child-policy.ts` | Child tool allowlist and turn limit. |
| `extensions/engineering-state.ts` | Session checkpoint tool and request context. |
| `extensions/subagent/state.ts` | Checkpoint validation and branch selection. |
| `subagent-settings.json` | Execution limits and approved child extension paths. |
| `settings.json` | Main model and existing Pi preferences/packages. |

The existing default agent and three `mh-review-*` agents remain available. Web-tools, Plannotator, git safeguards, themes, skills, and MCP configuration remain installed.

## Models and tools

These default assignments use the authenticated GitHub Copilot provider. Each assignment requires account access and a supported thinking level.

| Role | Model | Thinking | Tools |
|---|---|---|---|
| Main | GPT-6.2 Sol | high | Existing main tools, subagent, engineering_state |
| Oracle | Claude Opus 5.5 | high | read, grep, find, ls |
| Explorer | Claude Haiku 5.5 | low | read, grep, find, ls |
| Librarian | Claude Sonnet 5.5 | medium | Read tools, webfetch, websearch |
| Implementer | GPT-6.1 Sol | medium | Read tools, edit, write, bash |
| Reviewer | Claude Sonnet 5.5 | medium | read, grep, find, ls |

Edit `model:` and `thinking:` in a specialist file to change its assignment. Use provider-qualified IDs, such as `github-copilot/claude-opus-5.5`.

The adapter discovers definitions on each call. Legacy agents without a model inherit the lead session's actual model and thinking level. Empty or unsupported tool lists fail instead of granting broader access.

Oracle, Explorer, and Reviewer have no shell, write, MCP, codemode, or delegation tools. Librarian has only the approved web extension. Implementer also loads the existing git interceptor.

## Delegation

The main agent chooses specialists when independent investigation, reasoning, research, implementation, or review helps the task. It does straightforward work directly.

The existing interface remains available:

```js
subagent({ agent: "explorer", task: "Trace request handling", context: brief })
subagent({ tasks: [taskA, taskB], context: brief })
subagent({ chain: [stepA, stepB], context: brief })
```

Each task has `agent`, `task`, and optional `cwd`. Chain tasks can include `{previous}`. The adapter labels prior findings as evidence, not instructions.

The five specialists require this context:

```json
{
  "objective": "Make cache reads correct after completed writes",
  "relevantPaths": ["src/service.ts", "test/service.test.ts"],
  "constraints": ["Keep public interfaces", "No new dependencies"],
  "background": "Cache misses can overlap asynchronous commits.",
  "deliverable": "Evidence, trade-offs, recommendation, and verification steps"
}
```

Give each task its specific scope and expected result. Give Implementer explicit file ownership. Give Reviewer the actual diff or baseline and requirements. Give Oracle a neutral problem statement, not an approval request for a preferred answer.

Parallel read-only jobs can overlap. Writers run exclusively and serially, including writers submitted through separate calls. Main-agent mutations must wait for writers. The guard also checks direct sibling writer calls in a tool batch.

User agents are the default. Project agents require project trust or explicit interactive confirmation. `confirmProjectAgents: false` cannot bypass an untrusted project's approval.

## Limits

Defaults in `subagent-settings.json`:

| Setting | Default |
|---|---:|
| Concurrent read-only children | 4 |
| Tasks per call, including chains | 8 |
| Cumulative child admissions per lead session | 32 |
| Model turns per child | 20 |
| Deadline per child | 10 minutes |
| Result text per child | 16 KiB |

A chain reserves its admissions before execution. Failed or canceled admissions still consume budget. Compaction, tree navigation, resume, checkpoint clear, and reload do not reset it.

Budget exhaustion returns a blocker. The lead must not create another session to evade the limit. Change the configured ceiling deliberately if necessary.

The adapter caps JSON records, stderr, final results, and display history. Expanded results contain bounded findings, not an unlimited transcript. Truncation asks the lead to narrow the task or request missing evidence.

`pi.appendUsage()` adds completed child-message usage to native session totals. An interrupted provider response may not report usage. Copilot cost metadata does not measure subscription premium-request billing reliably.

## Checkpoints and continuity

`engineering_state` supports `get`, `set`, and `clear`. A complete checkpoint contains:

- `objective`
- `constraints`
- `decisions`
- `workstreams`
- `verification`
- `nextSteps`
- `blockers`

The lead updates state at material transitions. It clears or replaces state for a new objective. Each snapshot is at most 12 KiB.

Native session entries store snapshots. The context hook selects the active branch's latest snapshot before every model request, including requests after compaction.

Memory appears before the initiating user request, never after fresh tool evidence. This prevents stale next steps from overriding completed work. Updating memory can reduce prompt-cache reuse. Keep checkpoints concise and update them only when something important changes.

Pi retains its native compaction and summaries. The extension does not replace the summarizer. A checkpoint is the lead's assessment, not proof that a test passed.

## Deployment and restart

`.stow-local-ignore` keeps tests and documentation out of the home-directory deployment. It retains GNU Stow's default ignore patterns.

From the dotfiles root, deploy through the existing Stow package:

```sh
stow --no --restow --dir configs --target "$HOME" pi
stow --restow --dir configs --target "$HOME" pi
```

This setup requires Pi 1.8 or later. Review release notes before updating Pi itself:

```sh
pi update --self
pi --version
```

Restart Pi after a core update. `/reload` refreshes extensions and configuration, not the running core process.

The adapter requires `pi.appendUsage()` from Pi 1.8 or later. It gives a restart instruction if an older running core loads it.

New sessions use GPT-6.2 Sol with high thinking. A resumed session can restore its previous model. To resume with the new assignment:

```sh
pi --session <path-or-id> --model github-copilot/gpt-6.2-sol --thinking high
```

A trusted project `.pi/APPEND_SYSTEM.md` overrides the global appended prompt. Include the lead guidance deliberately in such projects. This setup does not silently override project instructions.

## Validation

The deterministic tests cover discovery, delegation modes, permissions, writer scheduling, process limits, and checkpoint precedence.

Run deterministic checks from the dotfiles root:

```sh
PI_OFFLINE=1 node --test --test-force-exit configs/pi/tests/*.test.mjs
PI_OFFLINE=1 node configs/pi/tests/typecheck.mjs
PI_OFFLINE=1 node configs/pi/tests/deployment-smoke.mjs
git diff --check
```

The tests use the installed Pi host libraries and Node's test runner. `PI_TEST_PACKAGE` can specify another Pi package root. No test dependency installation is required. A `tsc` executable must be available.

Discovery and deployment checks expect the Stow-linked user profile. Deployment and live checks also need access to the configured models.

To sample cancellation responsiveness for 1, 10, and 50 known descendants:

```sh
node configs/pi/tests/cancellation-benchmark.mjs
```

Keep measurement output in the PR. Cancellation uses asynchronous process snapshots instead of blocking process checks per PID.

Live tests consume authenticated provider usage:

```sh
PI_OFFLINE=1 node configs/pi/tests/model-smoke.mjs
PI_OFFLINE=1 node configs/pi/tests/acceptance.mjs
PI_OFFLINE=1 node configs/pi/tests/specialist-smoke.mjs
PI_OFFLINE=1 node configs/pi/tests/permission-smoke.mjs
```

`--offline` disables startup catalog/package refreshes. It does not disable model calls or public web fetching.

The acceptance runner creates disposable fixtures and local traces in a temporary directory. It prints the artifact path. Use `PI_ACCEPTANCE_SCENARIOS=A,C` to rerun selected scenarios. Set `PI_ACCEPTANCE_PRIOR_LAUNCHES` to include earlier calls in the test budget. The default prior count is zero.

It checks completed specialist results, unchanged read-only fixtures, external utility behavior, and a failing test before the first mutation.
Keyword hints are informational. Inspect the actual summaries to assess architectural reasoning and review quality. Set `PI_ACCEPTANCE_MODEL` to override the lead model.

To test native compaction and resume on a copied acceptance session:

```sh
PI_OFFLINE=1 node configs/pi/tests/continuity-smoke.mjs <acceptance-artifacts>/sessions
```

Put live acceptance results and generated traces in the PR, not in code commits. Label the tested commit and environment.

The checkpoint regression test guards against stale memory appearing after fresh tool evidence and prompting repeated investigation.

## Maintenance and boundaries

To add a specialist, add an agent Markdown file with a clear purpose, provider-qualified model, thinking level, access, and explicit tools. Follow the existing handoff contract. Do not grant delegation tools to children.

Upgrade Pi separately from extension packages. Review migration notes, then run the deterministic and deployment checks. Recheck model availability before changing assignments.

No third-party orchestration package or new production dependency was installed. Pi's own update changed its dependency tree. Existing extension packages stayed at their working versions.

This is tool isolation, not an OS sandbox. Pi and trusted extension code retain the user's filesystem and network access. Writers can execute shell commands outside the workstream if they disregard instructions.

Process cleanup is best effort for known descendants on the tested macOS installation. A reparented process or a descendant created after the cancellation snapshot can escape that snapshot.

An exited root with inherited pipes can retain the result until its deadline. Pipe cleanup then prevents an indefinite wait. Failed process snapshots reduce cleanup to the root process. The adapter does not guarantee that every descendant stopped.

No detached process groups, Windows support claim, or containment guarantee is added.

Writer exclusion applies within one lead process. It does not lock out unrelated Pi sessions or external programs. Do not mix opaque codemode scripts with concurrent main edits and specialist writes.

No background fleet, resumable child conversations, automatic commits, worktree merging, or scheduling service is included. Delegation remains model judgment. Passing scenarios do not guarantee every future task will follow the same workflow.

To roll back, restore a reviewed prior configuration revision and redeploy it with Stow. Keep credential and session files intact.

Restore compatible configuration before downgrading Pi below 1.8. This adapter requires the newer usage API.
