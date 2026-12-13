# Backlog

Open work only. An item with `Status: done` does not belong here: when its acceptance criteria are
met, move the whole item to `docs/DONE.md` in the same commit and keep its `BL-*` id — the open items
below and the docs refer to finished work by that id. `tests/backlog.test.mjs` fails when a finished
item is left behind, so this is checked, not remembered.

## BL-6 — Follow external links inside digest posts and fetch the vacancy text

**Status:** open
**Added:** 2026-12-13

### Motivation

Some channels that do publish jobs never publish the vacancy body. They post a digest where each
vacancy is a hyperlink to an external site. `@hcareers_jobs` is the clearest case: «Подборка вакансий
для продактов и проджект-менеджеров» lists company, role, grade and city, while the description,
requirements and apply form live behind the link (hh.ru / h.careers). `start.mjs` already extracts
`links` per post (`start.mjs:413`), but nothing follows them, so the dump is a list of titles
without the vacancy text. The user asked to track this while reviewing `@hcareers_jobs`
(2026-12-13): the jobs are posted as links to other websites, and the text behind those links
should be fetchable.

### Scope

Follow the outbound vacancy links of a post and attach what is behind them (text, resolved URL,
title) to that post. Not a general-purpose crawler: only links from job posts, only one hop, and a
whitelist of known boards/ATS unless a custom career page proves worth it.

### Open questions

- **Which links:** all `http(s)` hrefs, or a whitelist (hh.ru, h.careers, LinkedIn, company ATS)?
  A whitelist is safer but misses custom career pages; a score on the URL can combine both.
- **Per post or per link:** a digest has N links, each a separate vacancy. Keep one post with a
  `linked` array, or split it into per-vacancy entries? The digest post must survive either way.
- **Depth:** one hop only; a board page that links on to the company site is a second hop and out of
  scope until a case requires it.
- **Rate limits / robots.txt / ToS:** throttle, cache the fetched text, skip login walls, record
  403/404/paywall instead of failing the post.
- **Output contract:** add a «Vacancy links» section (title, final URL, extracted text) to the
  per-post Markdown; the original post text stays untouched. Same result folders as today.
- **Text cleanup:** cap the fetched text (e.g. 20k chars), strip nav/boilerplate/footer, keep the
  apply contact.

### Acceptance criteria

- Opt-in: default scraping output is unchanged; link expansion is an explicit flag or documented
  command.
- Deterministic post → links → fetched text mapping, cached so a re-run does not re-download.
- Every failed link is reported with a reason; the run continues.
- The `@hcareers_jobs` digest is covered by a fixture/test.
- `README.md`, `usage()` in `start.mjs` and the usage/README contract tests are updated in the same
  change (see `AGENTS.md`).

### Related

- `start.mjs:413` — `links` is already extracted for every post.
- BL-1 — `@hcareers_jobs` was kept as `service` on the strength of these digest posts.
- BL-4 — post-level job filtering decides which posts are worth expanding.
- `@refer_me_it` — keeps full vacancy text in the post, so it does not need this.

## BL-8 — Live check false positives: batch `BROKEN` vs. transient Telegram `Contact` page

**Status:** open
**Added:** 2026-12-13

### Motivation

During the 2026-12-13 tgstat import, a full `check-channels.mjs` run marked `@devjobs`,
`@DevZoneGD` and `@forgamedev` as `BROKEN` with reason `username does not exist`. All three are
live job channels: the user visited them manually, and targeted rechecks
(`node scripts/check-channels.mjs --url <url>`) immediately returned `OK` / `public` with
`Telegram: View @…`. Telegram intermittently serves the generic `Telegram: Contact @<handle>`
page to a busy checker; `check-channels.mjs` treats that page as proof that the username does
not exist.

This matters because BL-1 turns a `BROKEN` row into a proposed drop. A false positive can
silently remove a good channel, and the user explicitly asked to pin the lesson: a batch
`BROKEN` is a hypothesis, not a verdict. The immediate guard is documented in
`docs/manuals/channel-review.md` and `channel-classification.md`; this item makes the checker
itself trustworthy.

### What to investigate

- Reproduce the generic Contact response: batch vs. single request, concurrency, the 800 ms
  delay, response headers, and how long the state lasts.
- Find a second signal that separates a missing username from a transient/preview-limited
  response: `og:title`/`og:description` present, a subscriber count in `tgme_page_extra`, the
  action button, or `t.me/s/<handle>`.
- Decide the detection rule: a larger retry budget with backoff, a second pass over all
  `BROKEN` rows at the end of the batch, or a distinct reason such as
  `unverified-contact` instead of `BROKEN`.
- Add fixtures/tests for the `View`, transient `Contact` and genuinely missing pages so the
  classification of a check result is pinned.

### Required behavior until the checker is fixed

- Never remove a pre-existing channel on one `BROKEN` row. Recheck with
  `node scripts/check-channels.mjs --url <url> --out <tmp>`, open the link, and present it
  to the user before removal (BL-1 human gate). Always pass `--out`: the default rewrites
  the full `evidence/channels_check.json` with the single row.
- A newly imported channel may be dropped on a failed check, but only after a recheck, and the
  reason is recorded in `removed-channels.json`.

### Acceptance criteria

- One generic Contact page is not enough to call a live channel dead; a second signal or a
  delayed recheck decides.
- Tests cover `View`, transient `Contact` and a missing username; the false-positive case is
  one of them.
- A full batch run reports rechecked failures separately, and the manuals say what to do.
- If the `status`/`reason` vocabulary changes, `README.md`, `evidence/README.md` and the
  usage/README contract tests are updated in the same change.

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

### Motivation

The public `t.me/<handle>` card proves that the username exists, not that the bot works. In the
first services review the user found two bots whose card looked fine but which never answered
(`@adtgassetsbot`, `@eth_jobs_bot`), and a third whose first message revealed a different purpose
than the channel bio suggested (`@gamedevjobBot`). A dead or unusable bot must not reach the
catalog, and the user should not be the one who discovers it.

### Open question

Seeing the first message requires the account to send `/start` through MTProto. That is messaging
a bot: it subscribes the account, may notify it, and the current spec says «never message a bot».
Options:

1. Ask the user once, then send `/start` from their session only to bots already approved for
   review, and record the reply (needs explicit consent and a way to unsubscribe).
2. Read the public card only, and use an agent to judge the description when it is empty.
3. Keep it manual: the gate asks the user, and the reason is recorded.

The user explicitly allowed the agent fallback for edge cases (2026-12-13): «в крайнем случае
можно и с помощью агента запускать, чтобы только в самых крайних случаях он читал описание,
понимал, стоит ли держать такой канал и какова его тематика».

### Acceptance criteria

- A bot entry records whether the bot answered, when, and by which method (session, agent, hand).
- A bot that does not answer is `stale`/`dead` with a reason and appears in the report, never
  silently in `SERVICES.md`.
- No message is sent to a bot without explicit consent; the default path never messages.
- Tests cover: card exists but bot silent; empty description decided by the agent fallback; an
  answered `/start` recorded.
- The manual explains the three paths and their side effects.

### Related

- BL-7 — bots are first-class services; `scripts/check-services.mjs` owns the card check.
- `docs/superpowers/specs/2026-12-13-services-directory-design.md` — «never message the bot».

## BL-13 — Follow the channel a service links to, judge its rhythm and derive the role

**Status:** open
**Added:** 2026-12-13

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
