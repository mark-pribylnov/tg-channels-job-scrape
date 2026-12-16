# Bot `/start` health check (BL-12 / issue #3) — design

**Date:** 2026-12-14
**Status:** approved (2026-12-14)
**Issue:** [#3](https://github.com/mark-pribylnov/tg-channels-job-scrape/issues/3) (BL-12)
**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\3-bot-start-check`
**Branch:** `feat/3-bot-start-check`
**Plan:** `docs/superpowers/plans/2026-12-14-bot-start-check.md`

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Use the existing MTProto session to send `/start`; no second login, no new credentials | confirmed | the user approved 2026-12-13 in issue #3 |
| `/start` only to bots in the review queue (`candidate`) or already approved (`verified`, `stale`); never to `rejected`/`dead`, even with `--force` | confirmed | issue #3 constraints |
| A bot that does not answer after a bounded number of attempts becomes `stale` with a reason for public entries; a silent candidate stays a candidate and goes to the report | confirmed | issue #3 acceptance criteria; `validateRegistry` forbids `stale` without `checked` and `what` |
| FLOOD_WAIT is waited out with the invite reader's 3-retry budget and `sleep(seconds * 1000)` | confirmed | issue #3 constraints |
| `--no-service-check` still skips the whole check (including bot probing) | confirmed | issue #3 constraints |
| The "agent fallback" is **report-only**: no LLM, no in-code agent. An empty description is flagged in `SERVICES-TO-CHECK.md`, and the human decides when to ask an agent | confirmed by the user 2026-12-14 | method `agent` is recorded through `mark-service.mjs --method agent` when the human/agent resolves the row |
| When agent review is required, the CLI output, the gate card/banner and the report must print an explicit `ДЕЙСТВИЕ ТРЕБУЕТСЯ:` line with a copy-paste prompt telling the developer to open the project with an agent | confirmed by the user 2026-12-14 | the prompt says what to read, what to decide, and which `mark-service.mjs --method agent` command to run |
| Record the check method on the entry (`session` for an automatic `/start` reply, `agent` or `hand` for a verdict) | confirmed by the user 2026-12-14 | — |
| Store the new data in an optional nested `botCheck` object on each service entry; do **not** change `data/services.json` in this PR (no real bot is messaged during implementation) | my call | — |
| Reuse `AUTO_TTL_DAYS` (30 days) as the bot re-check interval; keep bot probes sequential | my call | — |
| Detect resume/vacancy capability by keyword over the stored reply text, keep the reply (≤200 chars) so an agent can judge it later; `unknown` when there is no reply | my call | — |

## Intent

The public `t.me/<handle>` card proves only that a username exists. In the first services review
the user found two bots whose card looked fine but which never answered (`@adtgassetsbot`,
`@eth_jobs_bot`) and a third whose first message revealed a different purpose than the card
suggested (`@gamedevjobBot`). A dead or unusable bot must not reach the catalog, and the user
must not be the one who discovers it. The check must use the same Telegram session the invite
reader already uses; it must not create new credentials or message arbitrary users.

## Goals

- Send `/start` to eligible bots and store the first reply, its date and what it says about
  posting a resume or a vacancy.
- Record whether the bot answered, when, and by which method (`session`, `agent`, `hand`).
- Move silent public bots to `stale` with a reason, and surface every unresolved bot in
  `SERVICES-TO-CHECK.md` — never silently in `SERVICES.md`.
- Keep the missing/expired-session case as a documented reason, not a crash.
- Supersede BL-7's "never message the bot" rule in the spec and the manual in this same change.

## Non-goals / anti-goals

- No LLM call, no agent process, no new dependency or credential. The agent is a person/an
  external session the user invokes themselves; the CLI only records the outcome.
- No messaging of arbitrary users, groups, channels, or `rejected`/`dead` bot entries. No mass
  messaging: eligible bots are probed one at a time.
- No change to `data/services.json` in this change and no real `/start` sent during development
  or CI. Sending messages has side effects on the user's account and is done by the user.

## Constraints

- Session at `%LOCALAPPDATA%\auto-job-search\telegram.session` (`TG_SESSION_PATH` overrides);
  `TG_API_ID`/`TG_API_HASH` from the environment only.
- `FLOOD_WAIT` uses `.seconds` from `toError`, retried at most 3 times with the invite reader's
  pattern; an unrecoverable flood becomes a readable reason in the report.
- The registry must still pass `validateRegistry()` before anything is saved; a candidate
  cannot become `stale`/`dead` without `checked` and `what`.
- The report and `SERVICES.md` are generated from the registry; `--no-service-check` still
  bypasses the gate.

## Approaches considered

1. **Extend `checkServices` with an injected `botProbe` (chosen).** `checkServices` already
   injects `fetchText`, the FLOOD_WAIT pattern already exists in `telegram-source.mjs`, and
   `telegram-client.mjs` already owns the session. One entry path, one report, one registry
   write; tests stay pure by passing a fake probe.
2. **A separate `check-bots.mjs` script.** Rejected: it would need a second registry write and a
   second report, and would let bots drift past the single 30-day check. It also duplicates the
   gate logic that `--no-service-check` already owns.

## Design

### Data shape

An optional `botCheck` object on a service entry:

```json
"botCheck": {
  "at": "2026-12-14",
  "answered": true,
  "method": "session",
  "reply": "Пришлите резюме…",
  "replyAt": "2026-12-14",
  "canPost": "resume"
}
```

`answered` is a boolean or `null` (unknown); `method` is `session`, `agent` or `hand`; `reply`
is ≤200 characters; `canPost` is `resume`, `vacancy`, `both`, `none` or `unknown`; `reason` is a
readable string (≤200) when the bot was silent, unprobeable, or needs agent review. All fields
are optional so existing entries stay valid. `validateRegistry()` checks the shape; the field is
not rendered into `SERVICES.md` (the status/reason already is).

### Modules

- `scripts/telegram-client.mjs`: add `sendStart(client, handle, { sleep, timeoutMs, pollMs })`,
  which sends `/start`, then polls `getMessages` for a new incoming message dated at or after
  the sent message, capped at `timeoutMs`; wrap errors with `toError()`. Bind it as
  `api.sendStart` in `createClientApi()`.
- `scripts/bot-probe.mjs` (new): `createBotProbe({ api, sleep, maxRetries = 3, maxAttempts = 2,
  timeoutMs, pollMs })` → `{ probe(handle) }`. Retries FLOOD_WAIT with `sleep(seconds * 1000)`
  (3 retries), makes at most 2 `/start` attempts, and returns `{ answered, method: 'session',
  reply, replyAt }` or `{ answered: false, method: 'session', reason }`. Also exports
  `createSessionBotProbe({ env })` → `{ probe, close }`, which never throws: missing session,
  missing credentials or a failed `connect()` becomes a `probe()` result with a documented
  `reason`, so the caller only records it.
- `scripts/check-services.mjs`: `checkServices({..., botProbe = null})`. For eligible bots
  (`candidate`, `verified`, `stale`; due by `botCheck.at` older than 30 days) call `botProbe`
  sequentially and write `botCheck`. A silent public bot becomes `stale` with
  `statusReason: 'автопроверка: бот не ответил на /start'`; a silent candidate, an empty
  description or an unprobeable session adds a `needsHuman` row instead. A reply backfills an
  empty `what`. `needsHuman` rows carry `botCheck`, and `renderCheckReport()` shows the reply,
  the method and a `--method agent` command when agent review is needed. Exported
  `agentActionFor(item)` returns a `ДЕЙСТВИЕ ТРЕБУЕТСЯ:` line with a copy-paste prompt (open the
  project with an agent, read the card and the reply, decide whether to keep the entry, then run
  `mark-service.mjs … --method agent`) or `null`; the CLI output, `buildGateCard` and
  `buildEndBanner` all print it. `markService()` gains `method` (`session|agent|hand`, default
  `hand`) and records it in `botCheck`.
- Call sites `check-services.mjs main()` and `service-gate.mjs runGate()` create the session
  probe via `createSessionBotProbe()` and close it in `finally`, so a pre-run gate also checks
  bots but `--no-service-check` still skips everything. Tests inject their own probe and never
  touch the session.

### Side effects to document

Sending `/start` posts a message from the user's own account and the bot may reply; this happens
at most once per eligible bot every 30 days. A missing/expired session never changes a status —
it only adds a line to the report with the reason `node start.mjs --login` (or `--login-qr`).

## Tests

- `tests/bot-probe.test.mjs` (new): a reply is captured with its date; FLOOD_WAIT is waited out
  (spy on `sleep`) and retried; 2 silent attempts yield `answered: false`; a missing session
  result has a reason and never throws.
- `tests/check-services.test.mjs`: card OK but bot silent → `stale` + report for a public entry;
  candidate silent → still `candidate` + report; answered `/start` → `botCheck.reply`, `replyAt`,
  `canPost`, `what` backfilled; empty description → agent-review row in the report; missing
  session → `needsHuman` reason, no crash, status unchanged; `rejected`/`dead` never probed even
  with `force`; `markService --method agent` records the method; `agentActionFor()` returns the
  explicit action line with the copy-paste agent prompt, and gate card/banner and CLI output print it.
- `tests/services-registry.test.mjs`: `botCheck` accepted when valid, rejected when `method` or
  `canPost` is unknown or `reply` is too long.
- `tests/services-docs.test.mjs` and `tests/service-gate.test.mjs`: updated doc strings and the
  gate passing `botProbe` through.

## Docs in the same change

- Supersede the BL-7 "never message the bot" line in
  `docs/superpowers/specs/2026-12-13-services-directory-design.md` (lines 79, 214, 315) and point
  at this spec / issue #3.
- `docs/manuals/services-directory.ru.md`: session requirement, `/start` check, rate limits,
  side effects, `botCheck`, report-only agent fallback, `--method`.
- `README.md`: the services section, troubleshooting rows (missing session, FLOOD_WAIT), and the
  command table for `check-services.mjs` / `mark-service.mjs --method`. `usage()` in `start.mjs`
  is unchanged because no `start.mjs` flag changes; keep the README's `--no-service-check`
  wording in sync with it.

## What is left to the builder

Everything in the plan. The one human decision left is approval of this document; no open
`Status: open` decision blocks implementation.
