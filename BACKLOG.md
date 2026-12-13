# Backlog

Open work only. An item with `Status: done` does not belong here: when its acceptance criteria are
met, move the whole item to `docs/DONE.md` in the same commit and keep its `BL-*` id — the open items
below and the docs refer to finished work by that id. `tests/backlog.test.mjs` fails when a finished
item is left behind, so this is checked, not remembered.

## BL-11 — Automatic freshness for `channels.json` without manual review

**Status:** open
**Added:** 2026-12-13

### Motivation

BL-7 made services check themselves: `scripts/check-services.mjs` rotates over entries every 30
days, records a date, and only two hard failures at least 24 h apart mark a service dead. Channels
have `scripts/check-channels.mjs` and a dated snapshot, but nobody rotates it over stale rows, and
turning a failed check into a drop is still a manual review. The user asked for the same
automatic treatment for `channels.json` (2026-12-13), in a separate item because removing a
channel is destructive and needs its own policy.

### Scope

Rotate `check-channels.mjs` over channels whose check is older than the TTL; record the date and
the reason; after two failed checks at least 24 h apart propose the channel in
`removed-channels.json`; surface the proposal through the same pre-run card, end banner and
`SERVICES-TO-CHECK.md`-style report. Do not remove anything without explicit user approval
(`AGENTS.md`: destructive data changes need it).

### Acceptance criteria

- A channel is checked automatically when its last check is older than the TTL; a fresh channel
  costs no request.
- One failed check never removes a channel; two failures at least 24 h apart produce a proposal
  with the reason and the dates.
- The pre-run card and the end banner show pending channel decisions exactly like services.
- BL-8 false positives are handled: a generic Telegram `Contact` page is not a death sentence.
- `channels.json` is only changed after the user approves; the removal is recorded in
  `removed-channels.json` with the reason.
- README, the channel manual and the usage/README contract tests are updated in the same change.

### Related

- BL-7 — the services check is the reference implementation (`scripts/check-services.mjs`,
  `scripts/service-gate.mjs`).
- BL-8 — false `BROKEN` rows must not become false removals.
- `docs/manuals/channel-review.md` — the current manual procedure.

## BL-12 — Check that a bot actually answers and can be used

**Status:** open
**Added:** 2026-12-13
**Blocks:** BL-15 — the candidate review must not show dead or unusable bots to the human.

### Motivation

The public `t.me/<handle>` card proves that the username exists, not that the bot works. In the
first services review the user found two bots whose card looked fine but which never answered
(`@adtgassetsbot`, `@eth_jobs_bot`), and a third whose first message revealed a different purpose
than the channel bio suggested (`@gamedevjobBot`). A dead or unusable bot must not reach the
catalog, and the user should not be the one who discovers it.

### Decision

**Approved by the user 2026-12-13: use the existing MTProto session to press `/start`.** The
repo already logs in once with `node start.mjs --login` or `--login-qr` and keeps the session
outside the repo (`%LOCALAPPDATA%\auto-job-search\telegram.session`). The user confirmed the
session can be reused and re-created by QR if it expired, so sending `/start` from their account
is allowed. Manual checking and the agent fallback are the last resort, not the default.

Constraints:

- `/start` goes only to bots in the review queue or already approved, never to arbitrary users or
  mass-messaged; respect `FLOOD_WAIT` and the same rate limits the invite reader uses.
- The bot's first message (and what it says about posting a resume/vacancy) is stored on the
  entry with a date; a bot that does not answer after a bounded number of attempts is `stale`.
- The session is the same one the invite reader uses; no new credentials and no second login.
- `--no-service-check` still skips the whole check.
- The agent fallback stays for descriptions that say nothing at all: «в крайнем случае можно и
  с помощью агента запускать, чтобы только в самых крайних случаях он читал описание, понимал,
  стоит ли держать такой канал и какова его тематика» (user, 2026-12-13).

This supersedes the BL-7 spec line «never message the bot» when BL-12 is implemented; the spec
and the manual must be updated in the same change.

### Acceptance criteria

- The checker sends `/start` through the existing session and records the reply, its date and
  whether the bot allows posting a resume/vacancy.
- A bot entry records whether the bot answered, when, and by which method (session, agent, hand).
- A bot that does not answer is `stale`/`dead` with a reason and appears in the report, never
  silently in `SERVICES.md`.
- Rate limits are respected; a `FLOOD_WAIT` is waited out like the invite reader does.
- Tests cover: card exists but bot silent; an answered `/start` recorded; the agent fallback for
  an empty description; a session that is missing or expired (documented reason, no crash).
- The manual explains the session requirement, the reply check and the side effects.

### Related

- BL-7 — bots are first-class services; `scripts/check-services.mjs` owns the card check.
- `docs/superpowers/specs/2026-12-13-services-directory-design.md` — the BL-7 line «never
  message the bot», superseded by this item.

## BL-13 — Follow the channel a service links to, judge its rhythm and derive the role

**Status:** open
**Added:** 2026-12-13
**Blocks:** BL-15 — a silent or off-topic service must be filtered before the human sample.

### Motivation

A bot or site often links to its channel, and that channel tells more than the card: whether it
posts at all, how often, and what it is about. Two review findings: `@FastCodeIM_Bot` lives next
to a channel that posts once every two weeks and does not let a candidate post a vacancy;
`@find_dream_offer_bot` points to a channel with no posts for a year, which means the service is
dead. The user also asked to mark a role (gamedev, embedded, design, 1C) automatically:
`@gamedevHR_bot` is clearly gamedev from its name, its description and `@gamedevjob`.

### Scope

One hop from a service to the channel named in its description or card. Record `linkedChannel`,
`lastPostAt`, `postsPerMonth`, and a `role`/tags guess. A silent channel (no posts for 30 days)
is suspect; 180 days is stale. Show the role in `SERVICES.md`. For ambiguous cases the agent
fallback from BL-12 may read the description and decide.

### Acceptance criteria

- `check-services.mjs` follows one linked channel per service, caches the result, and records the
  last post date and the cadence.
- A service whose channel is silent for 30 days goes to the human list; 180 days marks it stale.
- A role is derived from name, description and the linked channel, stored in the registry and
  shown in `SERVICES.md`; the human can override it.
- No crawling beyond the channel preview; failures are recorded, never fatal.
- Tests cover a live channel, a silent channel, a missing link and a role guess.

### Related

- BL-7 — services registry and check loop.
- BL-12 — the agent fallback for ambiguous descriptions.
- `scripts/fetch-channel-previews.mjs` — the preview fetch already exists.

## BL-14 — Language and education filter before the human gate

**Status:** open
**Added:** 2026-12-13
**Blocks:** BL-15 — courses and Ukrainian-only services must never reach the human sample.

### Motivation

The review showed two systematic misses that a human should never see in a sample:

- **Language:** an on-topic English bot was accepted (`@CryptoJobsListBot`), a Ukrainian-only bot
  was rejected («на украинском тоже не надо»). The catalog is for a Russian-speaking user who
  reads English; Ukrainian-only services are out.
- **Education:** language-learning and course platforms (`BBC Learning English`,
  `@GezelligNederlandsleren_bot`, Stanford AI courses, OpenAI Academy) are not job-search
  services and should be excluded before the sample is built. The user said: «такое надо заранее
  знать и не добавлять в список для проверки».

### Scope

Detect the language from the card/description and store it; never propose a service that is only
in Ukrainian; keep English when the service is on-topic. Exclude language-learning and general
education by keywords and category before the human gate; keep interview prep and career
education. The rules live in `scripts/services-signals.mjs` and are repeated in the manual.

### Acceptance criteria

- `language` is filled from the page/card when possible, and `uk` entries are not proposed.
- Education/language-learning candidates are filtered before the sample; a test covers a course,
  a language app and an interview-prep service.
- English on-topic services still pass.
- The rules and the exclusion list are documented; the sample never shows an education row
  again.
- `npm run verify:services` still passes; no new dependency.

### Related

- BL-7 — the review that produced the rules.
- `docs/manuals/services-directory.md` — where the language rule is stated.

## BL-15 — Review the remaining service candidates in batches

**Status:** open (blocked by BL-12, BL-13, BL-14)
**Added:** 2026-12-13
**Blocked by:** BL-12, BL-13, BL-14. They **must** be done first, not optionally: each removes
candidates the human should never see (dead bots, silent or off-topic channels, courses and
Ukrainian-only services). Reviewing the queue before them would spend the human's attention on
rows the miner itself should have dropped.

### Motivation

BL-7 shipped with the registry, `SERVICES.md`, the automatic check, the gate and the denylist,
but only the first 40-row sample was reviewed. `data/services.json` still holds **246
`candidate` entries** (213 websites, 33 bots; 134 found only in channel bios, 108 only in posts,
4 in both). None of them is published, and a candidate is not a promise: 122 have the guessed
category `other`, and none has a `what` or an `autoChecked` date after the last rebuild. They are
a queue, and the queue needs the same one-time human yes the first 40 got.

The precision measured so far — 6 of 40, 15% — belongs to the rules **before** the vacancy veto.
The current rules have not been measured at all. Leaving 246 entries unlabelled means the next
person cannot tell whether the miner improved or just moved the noise.

### Scope

Start only after BL-12, BL-13 and BL-14 have landed and the queue has been re-mined with their
filters. Then drain the queue in batches of 40, one batch per review session:

1. `node scripts/check-services.mjs --limit 40` — fill names and page descriptions.
2. `node scripts/find-services.mjs --sample 40 --out evidence/services-sample-2.md` — the next
   batch. The sample is the first 40 `candidate` entries in `id` order, so reviewed and rejected
   rows leave the front of the queue.
3. For every non-bot link, fetch the page and write what it actually is next to the row (the
   agent does this; the human does not open 40 links blind). For bots, read the `t.me` card, and
   use BL-12 when it is empty.
4. The human answers «полезно / нет» per row, in the file, with a comment.
5. Useful rows become `verified` with a one-line `what`, `checked` and `autoChecked`; rejected
   rows get `status: "rejected"` with the reason from the comment, and a host/bot entry in
   `evidence/removed-services.json`.
6. Rebuild `SERVICES.md` and update the precision numbers in `evidence/services-mining.md`.

Repeat until the queue is empty or explicitly deferred. A batch that cannot be reviewed now
stays `candidate`; nothing is published without the human yes.

### Acceptance criteria

- BL-12, BL-13 and BL-14 are done, and their filters are applied to the queue before the first
  sample is taken.
- Every batch has a committed sample file with the human verdicts, and the corresponding
  `evidence/services-sample*.json` with `useful` / `not-useful` labels.
- Precision is measured on the current rule set and written to `evidence/services-mining.md`
  together with the batch date and the in-sample limitation.
- Approved rows are `verified` with `what`, `checked`, `autoChecked` and a source; `SERVICES.md`
  is rebuilt and `npm run verify:services` is green.
- Rejected rows never come back: `status: "rejected"` plus the host/bot in
  `evidence/removed-services.json`.
- The queue count in `README.md`/`evidence/` is updated; no stale "246" once the queue changes.
- No network or human action is required for a candidate that has already been decided.

### Related

- BL-7 — the implementation this queue came from (`docs/DONE.md`).
- BL-12 — the `/start` check for bots with an empty card.
- BL-13 — the linked-channel check that may remove some candidates before the human sees them.
- BL-14 — the language/education filter that should shrink the queue first.
- `evidence/services-sample.md`, `evidence/services-mining.md` — the first batch and its numbers.
