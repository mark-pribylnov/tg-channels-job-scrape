# Automatic freshness for `channels.json` (BL-11 / issue #2) — design

**Date:** 2026-12-14
**Status:** approved 2026-12-14 by the user; implementation not started
**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\2-channel-freshness`
**Branch:** `feat/2-channel-freshness`
**Plan:** `docs/superpowers/plans/2026-12-14-channel-freshness.md`

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Keep all per-channel health data in a `health` map inside each group of `channels.json`; `channels` stays an array of URL strings | confirmed by the user 2026-12-14 | — |
| Automatic check rotates only over entries whose last check is older than 30 days; a fresh entry costs no request | confirmed by the issue | — |
| One failed check is only a strike; two hard failures at least 24 h apart produce a proposal | confirmed by the issue | — |
| `UNVERIFIED` and a generic `Telegram: Contact @…` page never count as a strike (BL-8) | confirmed by the issue | — |
| Nothing is removed automatically; a human must run `mark-channel.mjs --drop --reason` | confirmed by the issue | the user, at decision time |
| Pre-run card and end banner show channel proposals in the same box as services | confirmed by the issue | — |
| `start.mjs` passes the real checker to the gate, so the rotation actually runs; with no due entries it makes zero requests | my call, mirroring services | — |
| `CHANNELS-TO-CHECK.md` is rewritten only when a check actually ran, so transient `UNVERIFIED` rows are not lost on a later no-op gate run | my call | — |
| Strike times are full UTC timestamps so «24 h apart» is exact; `checkedAt`/`proposedAt` stay UTC dates | my call | — |
| `--drop` writes `kind: "dead"` — the existing vocabulary for a dead link in `removed-channels.json` — and puts the detail in `reason` | my call | — |
| English manual is the source; the Russian manual is rewritten from its main points | confirmed by `AGENTS.md` | — |

## Intent

Issue #2 asks for `channels.json` to get the same automatic treatment that BL-7 gave
`data/services.json`: stale rows are checked on a rotation, the date and the reason are
recorded, and a suspicious row is not thrown away on the first failure. Removing a channel
is destructive, so the automatic part stops at a *proposal*. The human stays the decision
maker, but is interrupted loudly instead of being asked to remember a maintenance routine.

**The human must not be the maintenance loop, and a machine must not be the drop
decision.** Those two rules define the whole design.

## Current state (2026-12-14, measured on `main`)

- `scripts/check-services.mjs` is the reference routine: 30-day auto TTL, two hard failures
  at least 24 h apart mark a service dead, `autoChecked` lives in the committed registry,
  failures live in `.cache/services-health.json`, and `SERVICES-TO-CHECK.md` is a local report.
- `scripts/service-gate.mjs` prints the pre-run card and the end banner and asks one
  question; `start.mjs` calls it before scraping unless `--no-service-check` is given.
- `scripts/mark-service.mjs` applies the human verdict in one command.
- `scripts/check-channels.mjs` + `scripts/check-channels-core.mjs` already check liveness.
  `checkChannel` probes a generic Contact page against `t.me/s/<handle>`; `recheckRows`
  rechecks every `BROKEN`/`UNVERIFIED` row at the end of a batch. That is the BL-8 guard and
  it is reused, not reimplemented.
- `evidence/channels_check.json` is a full snapshot overwritten by a manual pipeline. It
  has no per-row check date, and `verify-channels.mjs` fails when a `BROKEN` row is still in
  `channels.json`. The automatic check must therefore not write that snapshot.
- `channels.json` is a list of `{ role, label, channels, sources }` groups. It is the main
  merge-conflict hotspot, so edits from an automatic check stay surgical: add only a new
  optional `health` map.

## Scope

In scope:

- a `health` map per group in `channels.json`, keyed by the exact URL in `channels`;
- a routine checker that selects entries older than 30 days and checks a bounded number per
  run, with the same fetch/retry/recheck rules as the existing liveness checker;
- date + reason recorded for every check outcome, with two strikes required before a
  proposal;
- a proposal surfaced through `CHANNELS-TO-CHECK.md`, the pre-run card and the end banner;
- one human command per decision: `mark-channel.mjs <url> --keep` or
  `--drop --reason "…"`;
- validation of the new fields in `npm run verify`;
- README, `usage()`, both channel-review manuals and the contract tests in the same change.

Out of scope:

- removing or rewriting `channels.json` from the automatic checker;
- a new TTL or verdict policy for `services.json`;
- reading channel posts to judge whether a channel is still about vacancies — that stays the
  human procedure in `docs/manuals/channel-review.ru.md`;
- changing the format of `evidence/channels_check.json` or the generated role/audit files.

## Approaches considered

- **Separate committed health file** (first option offered): no churn in `channels.json`,
  but a channel's story spans two files. Rejected by the user.
- **Fields on channel objects** (`channels` becomes an array of objects): maximum locality,
  but every reader of `channels.json` must be rewritten. Rejected as too wide.
- **`health` map inside each group (chosen):** one file per channel story, `channels` stays
  an array of strings, so no existing reader breaks. Cost: an automatic check writes to the
  conflict-hotspot file, so its edit must be additive and limited to the health map.

## Data model

```json
{
  "role": "backend",
  "label": "Backend",
  "channels": ["https://t.me/php_jobs"],
  "sources": { "https://t.me/php_jobs": ["https://example.com/list"] },
  "health": {
    "https://t.me/php_jobs": {
      "checkedAt": "2026-12-14",
      "failures": [{ "at": "2026-12-13T09:12:00Z", "reason": "username does not exist" }],
      "proposedAt": null
    }
  }
}
```

- `health` and every field in it are optional; a channel with no `health` is due for a check.
- `checkedAt` — last automatic check (UTC date). It suppresses another request for 30 days.
- `failures` — at most two entries `{ at, reason }`, where `at` is a full UTC timestamp so
  the 24 h rule is exact rather than «previous calendar day». A second strike is recorded
  only when the first one is already at least 24 h old, so two close-together failures can
  never become a proposal. A successful check clears the list.
- `proposedAt` — UTC date the two strikes were surfaced to the human. A proposed entry is
  not checked again until the human decides; `--force` overrides both rules.

`verify-channels.mjs` checks that every health key is a live channel, `checkedAt` and
`proposedAt` are `YYYY-MM-DD`, `failures[].at` is a UTC timestamp, `failures` has at most two
entries with a reason, and `proposedAt` only exists on an entry with two strikes. It does not
require `health` to exist.

## Behavior

1. **Rotation.** Flatten groups into `{ group, url, health }`. An entry is due when it has
   no `checkedAt`, or `checkedAt` is at least 30 days old. Process at most 15 due entries per
   run (`--limit N`, `--force` checks every live entry).
2. **Check.** Use `checkChannel` from `check-channels-core.mjs` with the existing fetch and
   retry settings. Run `recheckRows` on the suspect results before recording anything, so a
   transient Contact page cannot become a strike.
3. **Verdicts.** `OK` → set `checkedAt` to today, clear `failures` and `proposedAt`.
   `UNVERIFIED` → set `checkedAt` only; it is a soft signal that goes into the human report
   but never adds a strike. `BROKEN` after recheck → set `checkedAt` and append one
   `{ at, reason }` strike only when there is no strike yet or the existing one is at least
   24 h old.
4. **Proposal.** An entry with two strikes and no `proposedAt` gets `proposedAt = today` and
   appears in the proposal list. It is never checked again until decided. The proposal
   carries URL, reason, both timestamps and role.
5. **Report.** `CHANNELS-TO-CHECK.md` (git-ignored) lists proposals with the exact
   `mark-channel.mjs` commands, then soft `UNVERIFIED` rows with the link to open. The file
   is rewritten only when a check ran; a later gate run with nothing due leaves it as is.
6. **Gate.** `service-gate.mjs` accepts an optional channel check. `start.mjs` passes the
   real checker, so the rotation runs before scraping; when nothing is due the checker
   returns without a single request. `runGate` runs both checks, writes both reports, and
   prints one card and one banner with a services section and a channels section. With no
   channel check supplied the output is byte-for-byte the old card, so existing callers and
   tests are unchanged. `--no-service-check` disables both routines for unattended runs.
7. **Human decision.** `mark-channel.mjs <url> --keep` clears strikes and stamps today.
   `--drop --reason "…"` requires a reason, appends `{ url, kind: "dead", reason,
   removedAt }` to `evidence/removed-channels.json`, removes the URL from `channels`,
   `sources` and `health`, and prints the pipeline/verify commands the operator must run
   afterwards. The checker itself never calls this command.

## Where things live

| Path | Role |
|---|---|
| `channels.json` | live list plus the optional per-group `health` map |
| `scripts/channel-health.mjs` | pure rules: due selection, strikes, proposal, report text |
| `scripts/check-channels-health.mjs` | I/O shell and CLI; uses `checkChannel`/`recheckRows` |
| `scripts/mark-channel.mjs` | human verdict `--keep` / `--drop --reason` |
| `scripts/service-gate.mjs` | combined pre-run card, end banner, one question |
| `start.mjs` | calls the combined gate; `--no-service-check` disables both |
| `CHANNELS-TO-CHECK.md` | generated, local (git-ignored) decision list |
| `tests/channel-health.test.mjs` | rules, BL-8 cases, proposal text |
| `tests/channel-gate.test.mjs` | combined card/banner and report writing |
| `tests/mark-channel.test.mjs` | drop/keep on temp files |
| `docs/manuals/en/channel-review.en.md` | English source of the review procedure |
| `docs/manuals/channel-review.ru.md` | Russian manual, written from the English main points |
| `README.md`, `usage()` | user-facing commands and limits |

## Constraints

- No new dependency: Node built-ins only.
- `start.mjs` must not wait for input when stdin is not a TTY (existing gate rule).
- No destructive change to `channels.json` or `evidence/removed-channels.json` in this PR;
  the tooling is shipped but no real channel is dropped as part of implementation.
- Docs change in the same commit as behavior: README, `usage()`, contract tests, both
  manuals, and `evidence/README.md` where the new health map is described.
- Use `npx -y node@22` for local tests (CI pins Node 22).

## Review focus

- A channel checked today issues no request on the next routine run.
- A generic Contact page, even twice, stays `UNVERIFIED` and produces no proposal.
- A `BROKEN` row that the recheck flips to `OK` clears strikes instead of adding one.
- Two strikes 23 h apart produce no second strike; 25 h apart produce exactly one proposal.
- A gate run with nothing due does not overwrite `CHANNELS-TO-CHECK.md`.
- `--drop` refuses an empty reason and never edits `channels.json` on a missing URL.
- The combined gate prints no channel section when no channel check is supplied.
