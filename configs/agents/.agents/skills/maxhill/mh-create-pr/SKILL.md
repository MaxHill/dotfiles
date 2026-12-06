---
name: mh-create-pr
description: >
  Create or improve a pull request with reviewable proof that the change works
  as intended. Use when preparing a PR, writing its description, demonstrating
  a feature, or collecting verification evidence. Keep generated proof artifacts
  in the PR, not in code commits.
---

# Create a PR with proof

The author owns the burden of proof. Show that the change meets its intended outcome.

Do not make the reviewer discover how to test it or assemble evidence from scattered logs.
Reviewers can reproduce checks, but their reproduction must not be the first verification.

## 1. Establish the review scope

- Read repository instructions, the PR template, and the relevant issue or plan.
- Identify the target branch and inspect the actual PR diff.
- State the intended outcome, important constraints, and what remains outside scope.
- Separate this change from unrelated user work.
- Commit, push, publish, or upload only within the user's authorization. A description rewrite alone does not authorize those actions.

## 2. Match claims to evidence

List the important behavioral claims before collecting proof. Choose evidence that can establish each claim.

| Change | Useful execution evidence | Useful explanation |
|---|---|---|
| UI or interaction | Feature in use, with screenshots or a short video covering the relevant states | Annotated flow or layout drawing |
| Bug fix | Reproduction that fails before the fix and passes afterward | Failure mechanism and affected execution path |
| API or backend | Request/response examples, integration tests, and relevant runtime traces | Sequence diagram or before/after call stack |
| Performance | Comparable before/after measurements with workload and environment details | Explanation of the changed cost or complexity |
| Architecture or refactor | Compatibility tests and exercised integration paths | Changed module seams, interfaces, diagrams, and call-stack differences |

Use the smallest convincing set of evidence. Do not require a video for a backend-only change.

A screenshot proves only the visible state it captures. A diagram explains a design, not whether code executes correctly.
A drawn call stack is an explanation. A captured runtime trace is execution evidence.

Tests belong in the codebase when they protect the behavior. Link their results from the PR.
Do not treat diagrams, passing unrelated tests, or an implementation report as proof of the claimed behavior.

## 3. Verify and capture

1. Run the relevant checks against the code the PR will contain.
2. Exercise the intended behavior and important error or edge cases.
3. Capture the actual outcome with available tools.
4. Compare expected and observed results.
5. Investigate failures before declaring the PR ready.

For each important claim, record:

- The scenario or requirement it covers.
- The verified commit or build, environment, and relevant configuration.
- The command or actions performed, with necessary input or fixtures.
- The expected result and the observed result.
- The evidence attachment, inline result, or durable link.
- Any limitations of that evidence.

Record test commands and actual outcomes. Prefer concise results over unexplained log dumps.
Label baseline and changed results clearly. Use comparable conditions for before/after measurements.

Never invent successful checks, recordings, screenshots, traces, or upload URLs.
Do not present mocks or generated illustrations as captures of working software.
Recheck affected evidence if the implementation changes after capture.

## 4. Put artifacts in the PR, not the commit

- Create generated proof artifacts outside the checkout, preferably in a private temporary directory.
- Keep screenshots, videos, rendered diagrams, trace dumps, and evidence logs out of commits.
- Inspect staged files and the final diff for accidentally included proof artifacts.
- Do not remove legitimate product assets, regression tests, test fixtures, or unrelated user files.
- Redact credentials, personal information, customer data, and private system details before upload.
- Use the PR host's supported attachments, inline Markdown, or an approved durable artifact service.
- Embed images and diagrams where useful. Link videos and traces with labels that explain what they show.
- Check that links and attachments open for the intended reviewers without unintended public access.

Inline Mermaid diagrams, tables, command results, and call-stack comparisons can live directly in the PR description.
CI artifact links are acceptable when reviewers can access them and retention covers the review period.

Local file paths are not delivered evidence. Neither are expiring links that disappear before review finishes.
Do not assume the hosting CLI supports attachment uploads. Check its actual capabilities before choosing a mechanism.

If upload requires unavailable browser access or a human-only action, prepare the artifacts and state the exact missing step.
Keep the PR in draft, or report it as not ready, until the required evidence reaches the PR.
Do not hand the reviewer the task of producing the missing proof.

## 5. Write the reviewer-facing description

Follow `../mh-ste-writing/SKILL.md` for clear prose. Preserve commands and technical identifiers exactly.
Use the repository's template when available. Include the following information without duplicating evidence.

```markdown
## Outcome

What this change enables or fixes, and why it is needed.

## Changes

Important implementation decisions and affected interfaces.
Include before/after diagrams or call stacks when they clarify the change.

## Proof

Verified commit/build: `<identifier>`
Environment: `<relevant details>`

| Claim or scenario | Check performed | Expected / observed result | Evidence |
|---|---|---|---|
| ... | ... | ... | Attachment, inline result, or durable link |

## Review guidance

Important entry points, unusual decisions, and how to reproduce the key check.

## Limitations and risks

Unverified cases, known issues, rollout or migration needs, and remaining work.
```

For substantial changes, use independent review when available. Evaluate the actual diff and address supported findings.
Independent review supplements execution evidence. It does not replace it.

## Ready check

Declare the PR ready only when:

- Evidence covers the important claims against the current PR head.
- Relevant checks have actual recorded outcomes.
- Required artifacts are in the PR or linked from it, with appropriate access and retention.
- Generated proof artifacts are absent from code commits.
- The description makes limitations and risks explicit.

If required proof is blocked, report what is missing and keep the PR unready. Do not imply verification is complete.
