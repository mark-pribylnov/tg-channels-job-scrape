# Bot `/start` health check (issue #3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** verify Telegram bots in the services registry by sending `/start` through the existing
MTProto session, record the reply and check method, and surface silent bots in the report.

**Architecture:** `telegram-client.mjs` gains `sendStart`; a new `bot-probe.mjs` wraps it with
FLOOD_WAIT retries and a missing-session no-throw path; `checkServices` takes an injected
`botProbe` and writes an optional `botCheck` object on entries; `main()` and `runGate()` wire the
real probe. All tests pass fakes and never touch the network or the user's session.

**Tech Stack:** ESM `.mjs`, built-in `node:test`/`node:assert`, `teleproto` (already a
dependency); no new dependency, no credential, Node 22 for verification.

**Spec:** `docs/superpowers/specs/2026-12-14-bot-start-check-design.md`

**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\3-bot-start-check`
**Branch:** `feat/3-bot-start-check`

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| Existing MTProto session, `/start` only to candidate/verified/stale bots | confirmed | user, 2026-12-13 (issue #3) |
| Report-only agent fallback; no LLM; record method via `mark-service.mjs --method` | confirmed | user, 2026-12-14 |
| Nested optional `botCheck` on entries; no `data/services.json` change in this PR | confirmed | my call, 2026-12-14 |
| 30-day bot interval, sequential probes, 2 attempts, 3 FLOOD_WAIT retries | confirmed | my call, 2026-12-14 |
| Approval of the design document before product code | confirmed | the user approved 2026-12-14 |
| An agent-required row prints `ДЕЙСТВИЕ ТРЕБУЕТСЯ:` with a copy-paste prompt in CLI output, report, gate card and banner | confirmed | the user asked for this 2026-12-14 |

Status values: `confirmed`, `proposed`, `open`. An `open` decision is a stop sign: do not
implement past it; ask the human partner and record the answer here.

## Global Constraints

- `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, `npm run verify:services` must pass.
- Never call `connect()` or `/start` in tests or CI; inject `botProbe`/`api`/`sleep` instead.
- `validateRegistry()` must accept the registry before any save; no candidate may become
  `stale`/`dead` without `checked` and `what`.
- Commit title `feat(#3): <summary>`; PR body contains `Closes #3`; no commit to `main`.
- Docs change with behavior: spec, manual, README, doc-contract tests in the same PR.

## Review Focus

- A silent **candidate** must not become `stale` (registry validation would fail); it goes to the
  report only.
- `rejected`/`dead` bots must never be probed, even with `--force`.
- A missing/expired session must produce a reason row, never a thrown error or status change.
- FLOOD_WAIT must be waited out with the same `.seconds` budget as the invite reader.
- A non-bot (`website`) entry must not be probed and must keep its current behavior.

## Tasks

### Task 1: Data shape and validation

**Files:**
- Modify: `scripts/services-registry.mjs` (after `validateRegistry`, ~line 216)
- Test: `tests/services-registry.test.mjs`

**Interfaces:**
- Consumes: existing `validateRegistry(data)`.
- Produces: validation of optional `service.botCheck = { at, answered, method, reply, replyAt, canPost, reason }`.

- [ ] **Step 1: Write failing tests**

Add cases: valid `botCheck` passes; `method: 'bot'` fails; `canPost: 'maybe'` fails; `reply`
longer than 200 fails; `answered: 'yes'` fails.

- [ ] **Step 2: Run and verify they fail**

`cd <worktree>; npx -y node@22 --test tests/services-registry.test.mjs`

- [ ] **Step 3: Implement validation**

Reject unknown keys silently (forward compatible); require date-shaped `at`/`replyAt`, boolean
or null `answered`, method in `session|agent|hand`, canPost in `resume|vacancy|both|none|unknown`,
string `reply` ≤200 and `reason` ≤200.

- [ ] **Step 4: Run and verify passes**

`npx -y node@22 --test tests/services-registry.test.mjs` → PASS.

- [ ] **Step 5: Commit**

`git add scripts/services-registry.mjs tests/services-registry.test.mjs && git commit -m "feat(#3): validate bot check fields"`

---

### Task 2: Telegram `/start` sender and bot probe

**Files:**
- Modify: `scripts/telegram-client.mjs` (near `fetchHistory` ~403, `createClientApi` ~429, exports ~459)
- Create: `scripts/bot-probe.mjs`
- Test: `tests/bot-probe.test.mjs` (new), `tests/telegram-client.test.mjs`

**Interfaces:**
- Consumes: `toError`, `connect`, `hasSession`, `credentials`, `createClientApi` from `telegram-client.mjs`.
- Produces: `api.sendStart(handle, { sleep, timeoutMs, pollMs })` → `{ reply, replyAt } | null`;
  `createBotProbe({ api, ... })` → `{ probe }`; `createSessionBotProbe({ env })` → `{ probe, close }`.

- [ ] **Step 1: Write failing tests**

Reply captured with date; FLOOD_WAIT `.seconds = 3` → `sleep(3000)` then retry succeeds; two
silent attempts → `{ answered: false, method: 'session', reason }`; `createSessionBotProbe`
with `TG_SESSION_PATH` pointing at a missing file → `probe()` resolves with a reason, no throw.

- [ ] **Step 2: Run and verify they fail**

`npx -y node@22 --test tests/bot-probe.test.mjs tests/telegram-client.test.mjs`

- [ ] **Step 3: Implement**

`sendStart`: `client.sendMessage('@'+handle, { message: '/start' })`, then poll `getMessages`
for an incoming message with `date >= sent.date`, bounded by `timeoutMs` (default 4000) and
`pollMs` (default 500); return `{ reply: text.slice(0, 200), replyAt: YYYY-MM-DD }` or `null`;
wrap errors in `toError`. `createBotProbe`: FLOOD_WAIT retry ≤3 with `sleep(seconds*1000)`,
≤2 attempts, no reply → `answered: false` with reason. `createSessionBotProbe`: check
`hasSession`/`credentials`, connect once, bind `createClientApi`, close in `close()`; on any
connect error return a probe that yields a documented reason (no throw).

- [ ] **Step 4: Run and verify passes**

`npx -y node@22 --test tests/bot-probe.test.mjs tests/telegram-client.test.mjs` → PASS.

- [ ] **Step 5: Commit**

`git add scripts/telegram-client.mjs scripts/bot-probe.mjs tests/bot-probe.test.mjs tests/telegram-client.test.mjs && git commit -m "feat(#3): add bot start probe"`

---

### Task 3: Integrate the bot check into `checkServices`

**Files:**
- Modify: `scripts/check-services.mjs` (`checkServices` ~53–163, `renderCheckReport` ~193)
- Test: `tests/check-services.test.mjs`

**Interfaces:**
- Consumes: `botProbe(handle)` → `{ answered, method, reply, replyAt, reason } | throws`.
- Produces: `service.botCheck`; `needsHuman[]` rows with `botCheck`.

- [ ] **Step 1: Write failing tests**

Card OK but `/start` silent on a `verified` bot → status `stale`, `statusReason`, report row;
silent `candidate` → status unchanged, report row; answered `/start` → `botCheck.reply`,
`replyAt`, `canPost`, empty `what` backfilled; empty description with no reply → report row with
`method: 'agent'`; missing session (probe returns a reason) → report row, status unchanged;
`rejected`/`dead` excluded even with `force`; `website` never probed.

- [ ] **Step 2: Run and verify they fail**

`npx -y node@22 --test tests/check-services.test.mjs`

- [ ] **Step 3: Implement**

Add `botProbe = null` param; `eligible = ['candidate','verified','stale'].includes(status) && daysSince(botCheck?.at) >= 30`; sequential `for` loop over eligible bots after the card pool; catch probe errors into a reason row. Keyword detection for resume/vacancy; empty `what` backfill from reply. Keep card-check behavior byte-identical when `botProbe` is absent.

- [ ] **Step 4: Run and verify passes**

`npx -y node@22 --test tests/check-services.test.mjs` → PASS.

- [ ] **Step 5: Commit**

`git add scripts/check-services.mjs tests/check-services.test.mjs && git commit -m "feat(#3): check bots with start in services check"`

---

### Task 4: Method recording, report text and explicit agent action

**Files:**
- Modify: `scripts/check-services.mjs` (`markService` ~165, `renderCheckReport` ~193, `main` ~273),
  `scripts/mark-service.mjs`, `scripts/service-gate.mjs` (`entryLine`, `buildEndBanner`)
- Test: `tests/check-services.test.mjs`, `tests/service-gate.test.mjs`

**Interfaces:**
- Consumes: `needsHuman[].botCheck`.
- Produces: `markService(..., { method })`; `mark-service.mjs <id> --ok|--dead|--stale [--method agent|hand]`;
  `agentActionFor(item)` → `ДЕЙСТВИЕ ТРЕБУЕТСЯ:` line with a copy-paste prompt or `null`.

- [ ] **Step 1: Write failing tests**

`--method agent` writes `botCheck.method = 'agent'` and keeps `botCheck.at`; invalid method
throws; report shows the bot reply, the method and the `--method agent` command for agent rows;
`agentActionFor()` returns the explicit action line with a prompt naming the id, the url, the
reply and the `mark-service.mjs … --method agent` command, and returns `null` for non-agent rows;
gate card, banner and CLI output print that line for agent rows and stay unchanged for others.

- [ ] **Step 2: Run and verify they fail**

`npx -y node@22 --test tests/check-services.test.mjs tests/service-gate.test.mjs`

- [ ] **Step 3: Implement**

Default method `hand` for manual verdicts; `session` set only by the automatic probe. Add
`--method` to `mark-service.mjs` parseArgs; unknown flag still throws. Add report lines only
when the item has `botCheck`. Put the action text in one exported `agentActionFor(item)` helper
and call it from `renderCheckReport`, `main`'s per-row console output, `entryLine` and
`buildEndBanner`, so the developer always sees «open the project with an agent and prompt …» for
an agent-required row.

- [ ] **Step 4: Run and verify passes**

`npx -y node@22 --test tests/check-services.test.mjs tests/service-gate.test.mjs` → PASS.

- [ ] **Step 5: Commit**

`git add scripts/check-services.mjs scripts/mark-service.mjs tests/check-services.test.mjs tests/service-gate.test.mjs && git commit -m "feat(#3): record check method in report"`

---

### Task 5: Wire the real probe into the two call sites

**Files:**
- Modify: `scripts/check-services.mjs` (`main` ~273), `scripts/service-gate.mjs` (`runGate` ~109)
- Test: `tests/service-gate.test.mjs`, `tests/check-services.test.mjs`

**Interfaces:**
- Consumes: `createSessionBotProbe()` from `bot-probe.mjs`.
- Produces: both call sites pass `botProbe` into `checkServices` and call `close()` in `finally`.

- [ ] **Step 1: Write failing tests**

Gate's injected `check` receives a `botProbe` function; `close()` called after the check;
`--no-service-check` still bypasses the gate (existing gate test covers the flag path in `start.mjs`).

- [ ] **Step 2: Run and verify they fail**

`npx -y node@22 --test tests/service-gate.test.mjs tests/check-services.test.mjs`

- [ ] **Step 3: Implement**

Import `createSessionBotProbe`; `const { probe, close } = createSessionBotProbe()` before the
check, `await check({ registry, cache, now, botProbe: probe })` (or `checkServices` in `main`),
`await close()` in `finally`. Never connect when tests inject their own check/probe.

- [ ] **Step 4: Run and verify passes**

`npx -y node@22 --test tests/service-gate.test.mjs tests/check-services.test.mjs` → PASS.

- [ ] **Step 5: Commit**

`git add scripts/check-services.mjs scripts/service-gate.mjs tests/service-gate.test.mjs && git commit -m "feat(#3): wire session probe into check and gate"`

---

### Task 6: Docs in the same change

**Files:**
- Modify: `docs/superpowers/specs/2026-12-13-services-directory-design.md` (lines 79, 214, 315),
  `docs/superpowers/specs/2026-12-14-bot-start-check-design.md` (Status → approved),
  this plan, `docs/manuals/services-directory.ru.md`, `README.md`,
  `tests/services-docs.test.mjs`, `docs/issues.md` (PR number row for BL-12)

- [ ] **Step 1: Write failing doc tests**

README/manual must mention the session requirement, `/start`, FLOOD_WAIT, `--method agent`,
report-only agent review and the explicit `ДЕЙСТВИЕ ТРЕБУЕТСЯ:` message with the agent prompt;
the old "never message the bot" wording must be gone.

- [ ] **Step 2: Run and verify they fail**

`npx -y node@22 --test tests/services-docs.test.mjs`

- [ ] **Step 3: Update the docs**

Amend the BL-7 lines to say bots are checked by card **and** `/start` through the existing
session, with rate limits and side effects described; add the new commands and troubleshooting
rows; document the `ДЕЙСТВИЕ ТРЕБУЕТСЯ:` line with the copy-paste prompt it prints; keep
`usage()` in `start.mjs` unchanged and confirm the README's `--no-service-check` text still
matches it.

- [ ] **Step 4: Run and verify passes**

`npx -y node@22 --test tests/services-docs.test.mjs` → PASS.

- [ ] **Step 5: Commit**

`git add docs tests/services-docs.test.mjs && git commit -m "docs(#3): describe bot start check"`

---

### Task 7: Verify, rebase and open the PR

- [ ] `npx -y node@22 scripts/run-tests.mjs` → all tests pass.
- [ ] `npm run verify` and `npm run verify:services` → pass; `git status --short` clean.
- [ ] `git fetch origin && git rebase origin/main`; push `feat/3-bot-start-check`.
- [ ] PR title `feat(#3): check bots with start through existing session`; body with
  Summary / Why / Changes / Tests and `Closes #3`.
- [ ] Wait for `test` and `pr-lint` green, squash merge, remove worktree, delete branch,
  `git status` clean on `main`.

## Handoff

- **Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\3-bot-start-check`
- **Branch:** `feat/3-bot-start-check`
- **Start with:** Task 1; merge current `main` first if it moved.
- **Commands:** `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, `npm run verify:services`.
- **Expected output:** no failing tests; registry validation clean; `SERVICES.md` in sync.
- **Human approval:** design approved 2026-12-14; nothing is open. Agent review is report-only:
  the script prints `ДЕЙСТВИЕ ТРЕБУЕТСЯ:` and the developer starts the agent themselves.
- **Files touched:** `scripts/{services-registry,telegram-client,bot-probe,check-services,mark-service,service-gate}.mjs`,
  `tests/{services-registry,bot-probe,telegram-client,check-services,service-gate,services-docs}.test.mjs`,
  `docs/superpowers/{specs,plans}/*bot-start-check*`, BL-7 spec, manual, README, `docs/issues.md`.
