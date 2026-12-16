# Channel Freshness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give `channels.json` the same automatic rotation, two-strike proposal and pre-run
gate that `services.json` already has, without ever removing a channel automatically.

**Architecture:** Pure rules live in `scripts/channel-health.mjs` (no fs, no network), the
I/O shell `scripts/check-channels-health.mjs` injects `checkChannel`/`recheckRows` and writes
`channels.json` plus a local report, and `scripts/service-gate.mjs` renders services and
channels in one card. `start.mjs` passes the checker to the gate. A human applies a verdict
with `scripts/mark-channel.mjs`.

**Tech Stack:** Node 22, ESM, `node:test` / `node:assert/strict`, Node built-ins only; no new
dependency.

**Spec:** `docs/superpowers/specs/2026-12-14-channel-freshness-design.md`

**Issue / PR:** #2 (BL-11). Worktree `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\2-channel-freshness`, branch `feat/2-channel-freshness`. PR not open yet; open one when Task 7 starts.

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| Health data in a per-group `health` map; `channels` stays an array of strings | confirmed by the user 2026-12-14 | — |
| 30-day TTL, 15 checks per run, zero requests when nothing is due | confirmed by the issue | — |
| Two strikes ≥24 h apart → proposal; no automatic removal | confirmed by the issue | — |
| `UNVERIFIED` / generic Contact page never counts as a strike (BL-8) | confirmed by the issue | — |
| `start.mjs` runs the check through the gate | confirmed by the user 2026-12-14 | — |
| Report rewritten only when a check ran; strikes use UTC timestamps; `--drop` writes `kind: "dead"` | confirmed by the user 2026-12-14 | — |
| No real channel is dropped in this PR | confirmed by the issue | — |

Status values: `confirmed`, `proposed`, `open`. An `open` decision is a stop sign. There are
no open decisions; if one appears, ask before implementing past it.

## Global Constraints

- `channels.json` is the main conflict hotspot: add only the optional `health` map, never
  rewrite `channels` or `sources`.
- No destructive change to `channels.json` or `evidence/removed-channels.json` in this PR.
- Docs change with behavior: `README.md`, `usage()` in `start.mjs`, both channel-review
  manuals, `evidence/README.md`, and the contract tests in `tests/batch-list.test.mjs`.
- Russian is the language of user-facing docs; `docs/manuals/en/channel-review.en.md` is the
  English source and the Russian file is rewritten from its main points, not translated
  sentence by sentence.
- Use `npx -y node@22` for local test runs (CI pins Node 22; installed Node 23 is flaky).
- Commit/PR title: `feat(#2): <imperative summary>`; PR body contains `Closes #2`.
- No direct commits to `main`.

## Review Focus

- A channel checked today issues no request on the next routine run → Task 1 `isDue` test.
- A generic `Telegram: Contact @…` page / `UNVERIFIED` never becomes a strike → Task 1
  `applyOutcome` test.
- A `BROKEN` row flipped to `OK` by recheck clears strikes instead of adding one → Task 2
  recheck-injection test.
- Two strikes 23 h apart add no second strike; 25 h apart produce exactly one proposal →
  Task 1 `applyOutcome`/`propose` tests.
- A gate run with nothing due leaves `CHANNELS-TO-CHECK.md` untouched → Task 3 gate test.
- `--drop` with an empty reason or an unknown URL writes nothing → Task 4 test.

## Tasks

### Task 1: Pure channel-health rules

**Files:**
- Create: `scripts/channel-health.mjs`
- Test: `tests/channel-health.test.mjs`

**Interfaces:**
- Consumes: `STATUS` from `scripts/check-channels-core.mjs` (`OK`, `BROKEN`, `UNVERIFIED`).
- Produces: `AUTO_TTL_DAYS = 30`, `DEFAULT_LIMIT = 15`, `STRIKE_GAP_MS = 86_400_000`,
  `isoDate(now)`, `isDue(health, now, { force })`, `selectDue(groups, now, { limit, force })`
  → `[{ group, url, health }]`, `applyOutcome(health, row, now)` → new health entry (never
  mutates), `confirmable(health, now)`, `propose(groups, now)` → `{ groups, proposals }`
  (deep-cloned groups; proposals `[{ url, role, reason, dates, proposedAt }]`),
  `needsHumanRows(results)` → `[{ url, reason }]` for `UNVERIFIED`,
  `renderChannelReport({ proposals, soft })` → markdown string,
  `validateHealth(groups)` → string array,
  `runChannelHealth({ groups, check, recheck, now, limit, force, concurrency, log })` →
  `{ groups, checked, failed, soft, proposals }`.

- [ ] **Step 1: Write the failing tests**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_TTL_DAYS, STRIKE_GAP_MS, isDue, selectDue, applyOutcome,
  confirmable, propose, renderChannelReport, validateHealth, runChannelHealth,
} from '../scripts/channel-health.mjs';
import { STATUS } from '../scripts/check-channels-core.mjs';

// no health / health older than 30 days are due; today is not; force overrides.
// checkedAt = '2026-12-14', now = 2026-12-14T12:00Z -> isDue false;
// now = 2026-12-15T12:00Z -> false; now = 2027-01-14T12:00Z -> true.
// applyOutcome: OK clears failures and proposedAt; UNVERIFIED keeps failures and
// adds no strike; BROKEN with no prior strike adds one with a full ISO `at`.
// 23h after the first strike -> no second strike; 25h -> second strike.
// propose: two strikes >= 24h apart and no proposedAt -> one proposal with both
// timestamps, role, reason; proposedAt stamped; a second propose() returns [].
// validateHealth: key not in channels, bad date formats, >2 failures,
// proposedAt without two failures each produce an error; a group without
// `health` produces none.
// renderChannelReport: contains `mark-channel.mjs`, the URL, and `--drop --reason`.
// runChannelHealth: injected check returns OK/BROKEN rows; recheck is called on
// suspects; result.groups has updated health; result.proposals is as expected.
```

- [ ] **Step 2: Run them and verify they fail**

Run: `npx -y node@22 --test tests/channel-health.test.mjs`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement the rules in `scripts/channel-health.mjs`**

`isDue` = `force || !health?.checkedAt || Date.parse(health.checkedAt + 'T00:00:00Z') <= now - AUTO_TTL_DAYS*86400000`. `selectDue` dedupes URLs across groups. `applyOutcome` uses `now.toISOString()` for strike times and `isoDate(now)` for `checkedAt`; a strike is appended only when `failures.length === 0` or `now - Date.parse(last.at) >= STRIKE_GAP_MS`, capped at 2. `confirmable` requires 2 failures, ≥24 h from the first, and no `proposedAt`. `runChannelHealth` clones groups, checks due URLs with a concurrency-limited worker loop, calls `recheck(rows, { log: () => {} })` on `BROKEN`/`UNVERIFIED` rows, applies the post-recheck verdicts, then calls `propose`.

- [ ] **Step 4: Run them and verify they pass**

Run: `npx -y node@22 --test tests/channel-health.test.mjs`
Expected: PASS (all tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/channel-health.mjs tests/channel-health.test.mjs
git commit -m "feat(#2): add pure channel health rules"
```

---

### Task 2: Checker CLI

**Files:**
- Create: `scripts/check-channels-health.mjs`
- Test: `tests/check-channels-health.test.mjs`

**Interfaces:**
- Consumes: all exports of Task 1 and `checkChannel`, `recheckRows` from
  `scripts/check-channels-core.mjs`.
- Produces: `checkChannelHealth({ groupsPath = 'channels.json', reportPath = 'CHANNELS-TO-CHECK.md', check = checkChannel, recheck = recheckRows, getPage, now, limit, force, log })` → `{ checked, failed, soft, proposals, wroteGroups, wroteReport }`; `main(argv)`.

- [ ] **Step 1: Write the failing tests**

```js
// with a fake check returning OK for one URL and BROKEN for another, and a
// fake recheck that leaves them unchanged:
// temp channels.json gets health.checkedAt for both, one failure for BROKEN;
// report file contains the URL and mark-channel.mjs;
// second call with the same `now` -> checked === 0, wroteReport === false and
// the report file's mtime/content is unchanged (write a sentinel string first
// and assert it survived);
// --force equivalent with limit 0 checks every live URL.
```

- [ ] **Step 2: Run them and verify they fail**

Run: `npx -y node@22 --test tests/check-channels-health.test.mjs`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement the I/O shell**

Default `getPage` copies the fetch/timeout/UA from `scripts/check-channels.mjs:33-43`. Read
`channels.json` as UTF-8 with BOM stripped. Call `runChannelHealth`. Write `channels.json`
only when health changed (`wroteGroups`), with 2-space JSON + trailing newline. Write the
report only when `checked > 0` or `force`. CLI flags: `--groups`, `--report`, `--limit`,
`--force`, `--concurrency`, `--delay`; unknown flags error with exit code 1. Print
`проверено: N, с ошибкой: M, предложений: K`.

- [ ] **Step 4: Run them and verify they pass**

Run: `npx -y node@22 --test tests/check-channels-health.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/check-channels-health.mjs tests/check-channels-health.test.mjs
git commit -m "feat(#2): add channel health checker CLI"
```

---

### Task 3: Combined pre-run gate and `start.mjs`

**Files:**
- Modify: `scripts/service-gate.mjs`, `start.mjs`, `.gitignore`
- Test: `tests/channel-gate.test.mjs`

**Interfaces:**
- Consumes: `checkChannelHealth` from Task 2.
- Produces: `buildGateCard(needsHuman, { reportPath, channelNeeds = [] })`,
  `buildEndBanner(needsHuman, { reportPath, channelNeeds = [] })`,
  `askGate({ ..., channelNeeds = [] })`,
  `runGate({ ..., checkChannels = null, groupsPath, channelsReportPath })` →
  `{ needsHuman, channelNeeds, action }`.
  `channelNeeds` items: `{ url, reason, proposal: boolean, dates? }`.

- [ ] **Step 1: Write the failing tests**

```js
// buildGateCard(serviceHuman, { channelNeeds }) contains
// 'ПРОВЕРКА КАНАЛОВ', the URL, `mark-channel.mjs`, `--drop --reason`,
// and CHANNELS-TO-CHECK.md;
// buildGateCard(serviceHuman) with no channelNeeds still matches the old
// service-only assertions from tests/service-gate.test.mjs;
// buildEndBanner with channelNeeds repeats the count and report path;
// runGate with an injected checkChannels returning { checked: 0,
// proposals: [], soft: [...] } returns matching channelNeeds and does NOT
// overwrite the seeded CHANNELS-TO-CHECK.md;
// runGate with a check returning a proposal writes the report with the URL.
```

- [ ] **Step 2: Run them and verify they fail**

Run: `npx -y node@22 --test tests/channel-gate.test.mjs`
Expected: FAIL (exports missing).

- [ ] **Step 3: Implement the combined gate**

In `service-gate.mjs`, add an optional channels section to card/banner only when
`channelNeeds.length`, keeping the service section byte-for-byte unchanged. `runGate` runs
`checkChannels({ groupsPath, reportPath: channelsReportPath })` when supplied, maps
`proposals` to `proposal: true` and `soft` to `proposal: false`, and returns them. Catch
checker errors and report `Проверка каналов не удалась: …` without failing the scrape, like
the services branch. Add `CHANNELS-TO-CHECK.md` to `.gitignore`.

- [ ] **Step 4: Wire `start.mjs`**

Import `checkChannelHealth`; call `runGate({ checkChannels: checkChannelHealth })`; when
`action === 'show'` print both report paths; pass `channelNeeds: gate.channelNeeds` to
`buildEndBanner`. Update `usage()` so `--no-service-check` is documented as disabling both
checks and the three new commands are listed.

- [ ] **Step 5: Run the gate and contract tests**

Run: `npx -y node@22 --test tests/channel-gate.test.mjs tests/service-gate.test.mjs tests/batch-list.test.mjs`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add scripts/service-gate.mjs start.mjs .gitignore tests/channel-gate.test.mjs
git commit -m "feat(#2): surface channel decisions in the pre-run gate"
```

---

### Task 4: Human verdict command

**Files:**
- Create: `scripts/mark-channel.mjs`
- Test: `tests/mark-channel.test.mjs`

**Interfaces:**
- Consumes: `isoDate` from Task 1; `evidence/removed-channels.json` shape.
- Produces: `applyChannelVerdict({ groups, removed, url, verdict, reason = '', now })` →
  `{ groups, removed, entry }` (pure); `main(argv)` writing both files.

- [ ] **Step 1: Write the failing tests**

```js
// unknown URL -> throws /нет канала/; --keep with no failures stamps today;
// --drop with empty reason throws /нужен --reason/;
// --drop removes the URL from channels, sources and health and appends
// { url, kind: 'dead', reason, removedAt: 'YYYY-MM-DD' } to removed;
// --drop on an already-removed URL throws; nothing is written on any error.
```

- [ ] **Step 2: Run them and verify they fail**

Run: `npx -y node@22 --test tests/mark-channel.test.mjs`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `applyChannelVerdict` and the CLI**

`--keep` sets `health.checkedAt = isoDate(now)`, clears `failures` and `proposedAt`.
`--drop` removes the URL from `channels`, `sources` and `health`, appends the `removed`
entry with `kind: 'dead'`, and updates `removed.updatedAt`. CLI takes `<url>` plus exactly
one of `--keep` / `--drop --reason "…"` and optional `--groups` / `--removed` paths for
tests. Print the pipeline and `npm run verify` commands after a drop.

- [ ] **Step 4: Run them and verify they pass**

Run: `npx -y node@22 --test tests/mark-channel.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/mark-channel.mjs tests/mark-channel.test.mjs
git commit -m "feat(#2): add human channel verdict command"
```

---

### Task 5: Verification rule for the new data

**Files:**
- Modify: `scripts/verify-channels.mjs`, `tests/verify-channels.test.mjs`
- Consumes: `validateHealth` from Task 1.

- [ ] **Step 1: Add a failing test** asserting `verifyChannels` returns an error for each
  bad health shape and none for a group without `health`.
- [ ] **Step 2:** Run `npx -y node@22 --test tests/verify-channels.test.mjs` → FAIL.
- [ ] **Step 3:** Call `validateHealth(groups)` inside `verifyChannels` and push its errors.
  Do not require `health` on any group.
- [ ] **Step 4:** Run the same test → PASS.
- [ ] **Step 5:** Commit with `feat(#2): validate channel health data`.

---

### Task 6: Docs and contract tests

**Files:**
- Modify: `README.md`, `usage()` in `start.mjs`, `docs/manuals/channel-review.ru.md`,
  `evidence/README.md`, `tests/batch-list.test.mjs`
- Create: `docs/manuals/en/channel-review.en.md`

- [ ] **Step 1: Add failing contract test assertions** to `tests/batch-list.test.mjs`
  pinning: README documents the 30-day TTL, `CHANNELS-TO-CHECK.md`, `check-channels-health.mjs`,
  `mark-channel.mjs --drop --reason`, and that `UNVERIFIED` gives no strike; `usage()` lists
  the three new commands and says `--no-service-check` disables both checks; both manuals
  mention the same commands and the 24 h/two-strike rule.
- [ ] **Step 2:** Run `npx -y node@22 --test tests/batch-list.test.mjs` → FAIL.
- [ ] **Step 3: Write the English manual first** with sections: when to review, the auto
  rotation, what a strike is, the BL-8 guard, the proposal, the human verdict, and the
  commands. Then rewrite the Russian `channel-review.ru.md` from those main points in Russian;
  keep the same section order, commands and facts. Add a short paragraph to
  `evidence/README.md` saying health lives in `channels.json`, not in a new evidence file.
- [ ] **Step 4: Update README and `usage()`** in Russian: a new subsection near §3 with
  copy-pasteable commands, the report path, the TTL and two-strike limits, the approval
  command, and one troubleshooting row per new user-facing error (`--drop без --reason`,
  `нет канала`). No behavior not implemented in Tasks 1–5 may be documented.
- [ ] **Step 5:** Run `npx -y node@22 --test tests/batch-list.test.mjs` → PASS.
- [ ] **Step 6:** Commit with `docs(#2): document automatic channel freshness`.

---

### Task 7: Full verification and pull request

**Files:** none (workflow only). `docs/issues.md` gets the PR number in the BL-11 row.

- [ ] **Step 1: Rebase and run the full checks**

```powershell
git fetch origin
git rebase origin/main
npx -y node@22 scripts/run-tests.mjs
npm run verify
npm run verify:services
node scripts/check-pr.mjs --title "feat(#2): add automatic channel freshness" --branch "feat/2-channel-freshness" --body "Closes #2"
```

Expected: all tests PASS; `npm run verify` ends with `verify: OK`; `verify:services` ends
with its own OK line; `check-pr` prints no error. No real channel was removed.

- [ ] **Step 2: Push and open the PR** via the GitHub MCP tools. Title
  `feat(#2): add automatic channel freshness`; body with Summary / Why / Changes / Tests and
  `Closes #2`. Fill the PR number into the BL-11 row of `docs/issues.md` in a commit pushed
  to the branch.

- [ ] **Step 3: Wait for CI** (`test`, `pr-lint`) and squash-merge via the GitHub MCP merge
  tool with `merge_method: squash`. The issue closes through `Closes #2`.

- [ ] **Step 4: Cleanup**

```powershell
git switch main
git pull --ff-only
git worktree remove ..\auto-job-search-worktrees\2-channel-freshness
git branch -D feat/2-channel-freshness
git status
```

Expected: `git status` clean on `main`.

## Handoff

- **Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\2-channel-freshness` — created from `main` at `7e206e9`, check `git worktree list` before starting; only this worktree owns the branch.
- **Branch:** `feat/2-channel-freshness`, based on `7e206e9` (docs(#10) handoff). Run `git rebase origin/main` if `main` moved.
- **Issue / PR:** issue #2 (BL-11) is open; PR not open yet. Open it in Task 7.
- **Already done:** spec and this plan written; no implementation, no commits yet. The branch is clean apart from these two untracked docs.
- **Start with:** Task 1. Do not edit `channels.json` data by hand.
- **Commands:** `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, `npm run verify:services`, `node scripts/check-pr.mjs --title "feat(#2): add automatic channel freshness" --branch "feat/2-channel-freshness" --body "Closes #2"`.
- **Expected output:** full test suite PASS; `verify: OK`; services verify OK; PR lint clean.
- **Human approval:** none open. Any real `--drop` is a destructive data change and needs the user's explicit yes at that time — not part of this PR.
- **Files touched:** `scripts/channel-health.mjs`, `scripts/check-channels-health.mjs`, `scripts/mark-channel.mjs`, `scripts/service-gate.mjs`, `scripts/verify-channels.mjs`, `start.mjs`, `.gitignore`, `README.md`, `docs/manuals/en/channel-review.en.md`, `docs/manuals/channel-review.ru.md`, `evidence/README.md`, `docs/issues.md`, and the new tests.
