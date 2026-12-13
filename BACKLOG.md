# Backlog

Open work only. Completed items are moved to `docs/DONE.md` and keep their `BL-*` ids; the open
items below still reference them.

## BL-2 — Scrape invite-only (private) channels with an MTProto user session

**Status:** in progress 2026-12-13 — the reader is implemented on
`feature/invite-channels-mtproto`; the real `--login`/`--join` run is the last step
**Added:** 2026-12-12

### Motivation

`channels.json` currently holds **21 private invite links** (`t.me/+…`, `telegram.me/+…`,
`joinchat/…`) out of 478. They are invisible to the scraper: `start.mjs` reads only the public web
preview `t.me/s/<channel>` (`start.mjs:914`), and its `usage()` says outright
«Работает только с каналами, у которых открыто веб-превью… Закрытые чаты не поддерживаются»
(`start.mjs:117`). So every invite channel is dead weight in the list: it is scanned, yields
nothing, and the user sees no results and no explanation.

This is not a corner case. BL-1 replacements already landed on private successors —
«Замечания и правки: вакансии в Digital, SMM и IT» (18.7k subs) and
«UI/UX Jobs | Работа | Вакансии | Удалёнка [IT MATCH]» (7.6k subs) — and more redirects will
resolve the same way. Without invite support those channels never contribute a single vacancy.

### Idea: MTProto, not a browser

The original plan (Playwright + `web.telegram.org`) was rejected after the design session:
the message list is a virtualized DOM, dates come from rendered text, deep history is the
weakest part, and selectors break on every web-client update. It reads a UI, not a protocol.

The implemented reader is a **user-session MTProto client** — `teleproto@1.237.0`, the
maintained fork of GramJS (`telegram` is archived on npm since 2026-07-14) — hidden behind
`scripts/telegram-client.mjs`. Public channels keep the `t.me/s` preview path unchanged.

- Design: `docs/superpowers/specs/2026-12-13-invite-channels-mtproto-design.md`
- Plan: `docs/superpowers/plans/2026-12-13-invite-channels-mtproto.md`

### The 7 parked invites (measured 2026-12-13)

These left `channels.json` (372 → 365 links) and are listed in
`evidence/invites-not-read-yet.json`, which is the machine-readable list; the table is the
human copy. `npm run verify` validates every entry (kind, date, duplicates, not in
`removed-channels.json`, a group never back in `channels.json`).

| Role | URL | Title | Subs |
|---|---|---|---|
| design | `https://t.me/+t0FXfu2dPWQwMGEy` | UI/UX Jobs \| Работа \| Вакансии \| Удалёнка [IT MATCH] | 7594 |
| marketing | `https://telegram.me/+5pSqok-B6RkxZjky` | Работа в Digital от 100 000 рублей или 1200 долларов | 4665 |
| marketing | `https://telegram.me/+fD0O8M65mVgxNjE6` | SEO HR, digital-вакансии, офис и удалёнка | 25324 |
| content | `https://t.me/+pK3bY69vzClkZDdi` | Замечания и правки: вакансии в Digital, SMM и IT | 18682 |
| junior | `https://t.me/+_4OZTSkAl3xhYTk6` | Junior Level: вакансії, івенти, можливості | 45971 |
| general-it | `https://t.me/+PbMkU2XV5qoxMmUy` | MilTech & IT Careers \| ITExpert | 7040 |
| general-it | `https://t.me/joinchat/M1ptF1Zse90yMjYy` | Вакансии айти IT 💻 | 27456 |

They are **not** on the denylist: they are readable as soon as a session exists. The file is
hand-maintained — the run never writes it — and group invites go there instead of being joined.

### Decisions settled during the design

- Session path outside the repo: `%LOCALAPPDATA%\auto-job-search\telegram.session`,
  override `TG_SESSION_PATH`; credentials only from `TG_API_ID`/`TG_API_HASH`.
- `--join` is the only command that changes the account; a group invite is refused before
  anything is joined.
- A waiting invite never makes `--all` exit 1: without a session or credentials it is skipped
  with «нет сессии — node start.mjs --login».
- Result identity is the channel id (`invite_<id>`), never the invite hash; per-post links are
  `t.me/c/<id>/<postId>`.
- `--days`/`all` mean "all history the account can see"; `hidden_prehistory` is reported, not
  hidden.

### Still open

- The real run: `node start.mjs --login`, then one of the 7 with `--days 7`, compared field by
  field against a public dump. Needs the user's go-ahead and a Telegram account.
- Whether the 7 return to `channels.json` or stay parked after that run — the user's call.

### Acceptance criteria

- An invite channel can be scraped end to end, producing the same output as a public channel
  (posts, hints, media, links, resume on interrupt).
- Public-preview mode is untouched and remains the default; `--login`/`--join` are explicit.
- Login state lives outside the repo and never appears in logs, evidence or results.
- Expired/inaccessible invites are reported with a reason; the run continues (a dead session
  stops the run with an instruction to log in again).
- `README.md`, `usage()` in `start.mjs`, and the usage/README contract tests are updated in the same
  change (see `AGENTS.md`), including a troubleshooting row for every new failure.

### Related

- `usage()` in `start.mjs` — the help text now documents `--login`, `--join` and the reasons.
- `scripts/telegram-client.mjs` — the only module that touches the MTProto package.
- `docs/manuals/channel-classification.md` § Operational caveat — invites are no longer rejected.
- BL-1 — more invite successors may appear as redirect stubs get resolved.

## BL-3 — Denylist for removed channels so the harvest does not bring them back

**Status:** done 2026-12-12 — implemented as `evidence/removed-channels.json` + denylist support in
`scripts/telegram-links.mjs`
**Added:** 2026-12-12

### Motivation

The 31 dead links, the two unusable handles (`@DEJobs`, `@vmv31`) and the removed folder/redirect
stubs are now deleted from `channels.json`. But the harvest is indiscriminate: `extract-telegram-links`
still sees those `t.me` links on the source pages and will add them again as `unclassified` on the
next run. The old `dead` group was silently acting as a denylist; deleting it removed that protection.

### Plan

- Keep a small separate file, e.g. `evidence/removed-channels.json` (or a `removed` array inside `channels.json`),
  holding URLs and the reason/date they were removed.
- Make `scripts/telegram-links.mjs` (`mergePages`) drop any harvested URL that is on the denylist
  instead of appending it as `unclassified`.
- Never auto-remove entries from the denylist; it is maintained manually, like the old `dead` group.
- Record the 43 links removed in the BL-1 pass as the initial contents.

### Result

- `evidence/removed-channels.json` held **164 entries** at that point: 43 from the dead/stub/folder
  cleanup, 120 from the media/education/community review, and `@budujobs` (service, dropped the same
  day). Each has `kind`, `reason`, `removedAt`, and `replacedBy` where a successor exists. The
  2026-12-13 BL-1 review round added 7 more entries; the file now holds **171**. The
  2026-12-13 tgstat import added none: both education channels from that review
  (`@frontendInterview`, `@it_sobes`) were already listed.
- `mergePages(entries, pages, { denylist })` skips denylisted harvested links and strips
  denylisted channels (with their `sources`) from an existing list.
- `extract-telegram-links.mjs` loads `evidence/removed-channels.json` by default (override with `--denylist FILE`)
  and prints how many links were filtered.
- Documented in `README.md`, `docs/manuals/channel-classification.md` and `evidence/README.md`;
  5 new tests cover skipping, stripping, alias matching, the file format, and the no-provenance
  regression (`jobsdevby` used to be silently deleted because its `sources` array was empty).

### Acceptance criteria

- Re-running `extract-telegram-links` against the old sources does not re-add any denylisted URL.
- The denylist survives a re-scan and is documented in `evidence/README.md` and
  `docs/manuals/channel-classification.md`.
- Tests cover "harvested link on the denylist is skipped".
- `README.md`, `usage()` and the contract tests are updated if the user-visible list behavior changes.

## BL-4 — Split job posts from other posts inside mixed channels

**Status:** open
**Added:** 2026-12-12

### Motivation

Channel-level `type` is too coarse for real channels. `@careerspace` publishes roughly **50% job
posts and 50% career content** (digests, advice, case studies), so BL-1 keeps it as a mixed channel
and the scraper then saves every post — half of the result is noise. The same will happen with other
`service` and media-adjacent channels once they are reviewed. The user needs the vacancies, not a
mixed feed with a job post somewhere inside.

### Marked channels

Kept in BL-1 but needing post-level sorting (marked during the 2026-12-13 review):

- `@careerspace` — roughly 50% vacancy posts; the rest is career content (digests, advice, case
  studies).
- `@habr_career` — vacancy digests/lists mixed with articles and case studies. The channel stays;
  only the job posts are wanted.
- `@devjobs` — gamedev job posts mixed with news. The user confirmed the channel is live and
  useful during the 2026-12-13 tgstat review (the batch check had marked it `BROKEN`).
- `@DevZoneGD` — gamedev job posts mixed with news; same 2026-12-13 review and confirmation.

For all four: score each post, flag `is_job`, and expose an opt-in jobs-only view. Do **not** drop
the channel and do not delete posts — the full text stays available.

### Goal

Classify **each post** as job / not job, per channel, without deleting anything. The full text stays
the source of truth; the flag only helps downstream sorting and filtering.

### Plan

1. Collect a signal set from existing result dumps: explicit markers («вакансия», «ищем», «в поиске»,
   `job`, `vacancy`, «найм», «отклик»), salary patterns (numbers + валюты/вилки), format/grade/stack
   blocks, apply links or recruiter contacts, company names, forwarded-from-job-board markers.
2. Score and structure the post: header line, salary line, location/format, requirements, apply
   contact. A post with a salary + role + apply path is a strong job; a post that is only advice or
   news is not.
3. Validate on a hand-labeled sample (start with ~200 posts from `careerspace` and 2–3 other mixed
   channels). Measure precision/recall; false positives are worse than misses, target high precision
   on `is_job`.
4. Persist the verdict per post: `is_job`, `job_score`, matched `signals` (frontmatter or a small
   section), so the decision is explainable and re-checkable.
5. Add an opt-in output mode (e.g. `--jobs-only`, or a `jobs`/`other` split per channel) and a
   per-channel summary of X job / Y other posts. Default output stays unchanged until the rules prove
   themselves.
6. Revisit the channel classifier afterwards: channels with a high job share may be typed `mixed`
   even if their preview looks like media.

### Acceptance criteria

- Deterministic: same dump in → same flags out; rules and thresholds live in one documented place.
- No text is lost: every post is still saved in full, only the flag/section changes.
- Measured precision and recall on a stored labeled sample, with the numbers written to `evidence/`.
- Opt-in filtering/summary; default scraping output stays backward-compatible.
- `README.md`, `usage()` in `start.mjs` and the usage/README contract tests are updated in the same
  change if a flag or output format is added (see `AGENTS.md`).

### Related

- BL-1 — mixed channels are kept, so post-level noise is expected by design.
- BL-1 review (2026-12-13) — `@careerspace` and `@habr_career` are the marked examples;
  `@careerspace` was the motivating case in the first review pass.
- `start.mjs` — post parsing and the per-post Markdown output live here.

## BL-5 — Find places to POST a resume (channels, chats, bots), not read vacancies

**Status:** open
**Added:** 2026-12-12

### Motivation

This project is built around reading vacancies. The opposite use case matters too: publishing your
CV where recruiters and companies look. It started with `POST-CV-HERE.md`, which currently lists
`@digitalcv` and the GeekLink bot `@it_jobs_resumes_bot`. There is no systematic list yet, and the
user explicitly wants to remember to build one — possibly its own project later.

### Scope

“Where can I put my CV” — channels, chats, bots and platforms that accept resumes from candidates.
Not a vacancy feed, and not a place to scrape.

### Plan

1. Harvest candidates from the bios and link posts of known resume channels (`@digitalcv`,
   `@geeklink_ru`), “ищу работу” hashtags, and referral/job communities.
2. Verify each one: how to submit (DM / bot / form), price, moderation, whether recent resumes
   actually appear, audience size, roles, language and region.
3. Record verified entries in `POST-CV-HERE.md` with a checked date; flag or remove stale ones.
4. Keep this list separate from `channels.json` — those channels are sources of vacancies, not
   publishing targets.
5. If the list outgrows the file, split it into a separate project/repo.

### Acceptance criteria

- Every entry states how to submit, price, moderation and a `checked` date.
- Closed or dead entries are flagged or removed, never left silently.
- `README.md` links `POST-CV-HERE.md`.
- No vacancy scraping is added to this track; it stays a publishing directory.

### Related

- `POST-CV-HERE.md` — the starting list.
- https://t.me/digitalcv/11 — submission rules for `@digitalcv`.
- https://t.me/geeklink_ru/583 — GeekLink bot submission flow and pricing.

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

## BL-7 — Collect useful job-search services (websites and bots) advertised by channels

**Status:** open
**Added:** 2026-12-13

### Motivation

Channels advertise services around job search, not only vacancies: in the channel bio, in the
pinned post (often «как разместить вакансию», «наш бот», «наша платформа»), and inside regular
posts (bot usernames, external links, promo lines). Today the scraper throws that away. `start.mjs`
parses post text and only takes `og:title` from the channel page (`start.mjs:966`, `start.mjs:995`);
the bio block `tgme_channel_info_description` is fetched with every page but never read. The
classification scripts do read descriptions (`scripts/fetch-channel-previews.mjs:49-57`,
`scripts/check-channels.mjs:51`, consumed in `scripts/classify-channels.mjs:340`), but only as
evidence for a role, never as a directory of services.

The user asked for this directly (2026-12-13): when a channel like https://t.me/bigtechjobs has a
useful service in its description, pinned message or elsewhere, that service should be collected
in a separate `SERVICES.md` directory, not inside README. **Telegram bots count as services just
like websites** — a bot handle is a first-class entry, not a link that needs a website behind it.
The user also came across https://sofi-assistant.com/landing/ in a chat, could not find the chat
again, and wants a place that remembers such finds.

Concrete yield already visible in the repo:

- `@bigtechjobs` bio: https://youngjunior.ru/ (job platform), advertising/placement contact
  `@ads_young`, phone `8415544368`, `https://clck.ru/3XFKmo`. The same Young Junior network is
  named on the Sofi landing as a vacancy source («310 Telegram-каналов платформы Young Junior»).
- `@hcareers_jobs` bio: https://h.careers/ (product/project-manager board),
  https://h.careers/for-business, bot `@h4companies_bot`, tracking link.
- `@habr_career` bio: `u.habr.com/...` links and `@habrcareer_bot`.
- Bots already seen in the repo: `@h4companies_bot` (vacancy posting), `@habrcareer_bot`,
  `@refer_me_it_bot` (referrals), `@it_jobs_resumes_bot` (GeekLink resumes) — all count as
  services, with their handle as the entry URL.
- The live check of the 484-link snapshot stored in `.cache/check-full.json`: **289** channels have
  a real description, and **133** of those mention at least one non-`t.me` URL, `@…bot` or domain.
  Most are ad/short links, so filtering is the actual work, not finding candidates.
- BL-1 dropped several `service` channels (`@budujobs` → budu.jobs, `@Solvery`, `@digitalcv`,
  `@geeklink_ru` and its bot). Their services are still useful to a job seeker; this track captures
  them instead of losing them.

### Non-goals

- Do not re-add service channels to `channels.json` as vacancy sources.
- Do not turn `SERVICES.md` into an unfiltered link farm or an ad board; no paid/affiliate
  placement.
- Do not crawl the services themselves beyond one summary page (title, meta description, price
  if visible). This is not a service scraper; a bot is described from what its bio/landing says,
  not by messaging it.
- Do not silently publish auto-detected candidates as verified services.

### Approaches considered

- **Manual list only.** Cheapest, no false positives, but does not scale and defeats the point:
  services sit in 289 bios and thousands of posts; nobody will read them by hand.
- **Fully automatic extraction straight into `SERVICES.md`.** Maximum coverage, but the signal is
  noisy: short links, ad contacts and tracking URLs look like services. The file would churn and
  be wrong.
- **Hybrid (recommended): auto-mine candidates, human-gated registry, `SERVICES.md` generated from
  the registry.** Descriptions and posts produce candidates with provenance; the user approves
  what counts as a useful service; only approved entries reach `SERVICES.md`. Same gate BL-1 used.

### Where the list lives

`SERVICES.md` is the deliverable — a standalone directory in the style of `POST-CV-HERE.md`;
README only links to it (files table + a one-line pointer). No README table.

- `data/services.json` — machine source of truth. One entry per service: `name`, `kind`
  (`website` / `bot`), `url` (for a bot, `https://t.me/<handle>`), `category`, `what`, `price`,
  `language`, `sources[{channel, foundIn, note}]`, `checked`, `status`
  (`verified` / `candidate` / `dead`), `evidence` (the bio/post snippet that named it).
- `SERVICES.md` — generated from the verified entries: short intro (what gets listed and how), a
  table grouped by category, one row per service with a link, a one-line purpose, the source
  channel and a `checked` date. Long details stay in the JSON. A bot entry is complete with just
  its handle and what it does; it does not need a website.
- Categories to settle once and keep stable: job boards/aggregators (websites), Telegram bots
  (search, vacancy posting, resume, auto-apply), AI search/auto-apply (websites/apps), resume
  review and writing, salary data, interview prep, career communities/mentoring,
  relocation/visa job services, other. Bots are not an appendix — they get the same weight as
  websites.

### Pinned messages: known limitation

Verified 2026-12-13 on `t.me/s/durov`, `t.me/s/telegram`, `t.me/s/careerspace`,
`t.me/s/hcareers_jobs` and the `t.me/hcareers_jobs` card: the preview HTML has **no pinned-message
marker** (`pinned` / `is_pinned` — 0 matches), and page 1 contains only the newest 15-20 posts in
ascending id order. Pinned content can still appear in an `all` dump as a regular post, but it
cannot be identified as pinned from the public preview. Options: v1 reads bios and posts only and
documents the gap; pinned extraction waits for the BL-2 MTProto work, or the user enters
pins manually and the entry is marked `foundIn: "pinned (manual)"`. Never claim pinned coverage
that does not exist.

### Plan

1. Parse the bio once per channel: `tgme_channel_info_description` (already in the fetched HTML),
   decoded with the existing `toPlainText`/`decodeEntities` helpers. Keep it out of the per-post
   cards; it is channel-level metadata for the services pass.
2. Mine candidates from (a) the bio, (b) all downloaded post texts and `links`, (c) bot mentions
   (`@…bot`). Signals: non-`t.me` domains, bot usernames, and phrases like «разместить вакансию»,
   «бот», «сервис», «платформа», «отклик», «резюме», «подписка», «бесплатно». Exclude the
   channel's own links, hh vacancy links, social/contact noise and ad/tracking short links
   (`clck.ru` and friends) unless the landing target is itself a service.
3. Dedupe by normalized domain/handle. One service can have many sources; keep every source
   channel, the place it was found (bio / post id / pinned-manual) and the snippet.
4. Enrich each candidate with one cached public page fetch — for a website, `<title>`, meta
   description, visible price, language, reachable/dead, final URL; for a bot, its `t.me` card
   (name, bio). Throttle and cache like BL-6; 403/404/paywall is recorded, never fatal. Never
   message a bot to find out what it does.
5. Human review gate (BL-1 precedent): present the candidate table with URL, claimed purpose,
   source channel and snippet; the user approves or vetoes. Nothing becomes `verified` without it.
   Candidates live in `data/services.json` with `status: "candidate"` until then.
6. Write `SERVICES.md` from the verified entries, grouped by category. Regeneration must be
   deterministic (stable order, no timestamps inside the table except `checked`).
7. Seed the registry with what is already known, so this backlog item does not lose it:
   - **Софи / Sofi** — https://sofi-assistant.com/landing/. AI job-search assistant: finds
     vacancies (hh.ru, company career sites, Telegram, 310 Young Junior channels), writes a cover
     letter per vacancy, auto-applies, scores/rewrites the resume, drafts recruiter replies.
     3-day trial, then paid (from 245 ₽/week at the time of checking; plans and prices change).
     Source: user's chat, chat not recorded → `foundIn: "chat (manual)"`, checked 2026-12-13.
   - **Young Junior** — https://youngjunior.ru/. Job platform; source `@bigtechjobs` bio.
   - **h.careers** — https://h.careers/. Product/project-manager job board, posting via
     h.careers/for-business, bot `@h4companies_bot`; source `@hcareers_jobs` bio.
   - **Bots** — `@h4companies_bot` (vacancy posting, `@hcareers_jobs`), `@habrcareer_bot`
     (`@habr_career`), `@refer_me_it_bot` (`@refer_me_it`), `@it_jobs_resumes_bot` (GeekLink
     resumes) — each a `kind: "bot"` entry with the handle as URL.
   - Services from BL-1 dropped channels (budu.jobs, Solvery, digitalcv) — include only if they
     are useful for finding/applying, with their source channel as provenance.
8. Add a way to re-run the mining: prefer `scripts/find-services.mjs` that reads existing dumps +
   the preview cache and prints candidates, so the scraper contract stays untouched. A CLI flag on
   `start.mjs` (`--services`) only if the script proves insufficient; then README, `usage()` and
   the contract tests change in the same commit.

### Acceptance criteria

- `SERVICES.md` exists with: what gets listed, a stable category list, a table with service,
  purpose, source and `checked` date, and a link to the machine-readable registry. README only
  links to it (files table + one-line pointer).
- Both kinds are first-class: a website entry needs a URL; a bot entry needs its handle and works
  with no external site. Bots get the same categories and the same verification as websites.
- `data/services.json` validates, is deduped, and every entry carries at least one source with
  channel + where found + snippet, or an explicit `manual` source when the origin is unknown.
- Descriptions are extracted for every public channel in both single-channel and `--list` runs
  without extra flags; the default dump format stays unchanged.
- Candidate mining is measured on a hand-checked sample: precision and the rule set are written to
  `evidence/`, like BL-4 requires for job flags.
- Human gate: only approved entries are `verified` and visible in `SERVICES.md`; vetoed or
  unverified candidates never appear there.
- Dead or changed services are marked with a date and reason, never silently deleted; prices carry
  a `checked` date because they change.
- The pinned-message gap is documented in `SERVICES.md` and in this item; no output claims pinned
  coverage. A fixture asserts what the preview really contains (bio yes, pin marker no).
- If any CLI flag or output field is added: `README.md`, `usage()` in `start.mjs` and the
  usage/README contract tests are updated in the same change (see `AGENTS.md`).

### Open questions

- **Scope of «useful»:** only job-search tooling, or adjacent things (courses, mock interviews,
  relocation/visa help, salary analytics)? Recommendation: fixed categories above, anything else
  goes to `other` and needs a human yes. Bots and websites are already settled as equal kinds.
- **Gate strength:** recommendation is human approval for `verified`; auto-detected entries stay
  `candidate`. Should a candidate ever be shown in `SERVICES.md` (e.g. a collapsed «unverified»
  list)?
- **Pinned:** manual entry + BL-2 later, or hold the whole feature until the pinned reader exists?
  Recommendation: ship bio+post extraction now, pinned as a manual source.
- **Freshness:** how often to re-check `verified` entries and when to call one `dead` — a
  `checked` date is mandatory; a stale threshold (e.g. 6 months) needs a decision.

### Related

- BL-1 — service channels were removed as vacancy sources; their services belong here.
- BL-2 — private channels are read through the MTProto session now; pinned messages still need
  their own reader, so pinned extraction depends on it.
- BL-5 — `POST-CV-HERE.md` is the mirror directory («where to post a resume»); same curated-list +
  `checked` date pattern and the same standalone-file shape as `SERVICES.md`. Consider one shared
  registry format.
- BL-6 — outbound-link following; a service page is just another outbound link, so caching and
  failure handling should be shared.
- `README.md` §10 — gets a `SERVICES.md` row and a one-line pointer; no service table in README.
- `scripts/fetch-channel-previews.mjs:49-57` — description extraction already exists.
- `start.mjs:966`, `start.mjs:995` — only `og:title` is read from the channel page today.
- `evidence/channels-by-role.json` — descriptions kept as classifier evidence; a ready source of
  candidate services for the first pass.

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

## BL-9 — Learn from every "I don't understand": a skill that logs jargon, not a lecture

**Status:** open
**Added:** 2026-12-13

### Motivation

Twice in the BL-2 design session the agent invented a word and the user had to stop and ask
what it meant: «what is "parked-invites"??». The word did not exist anywhere in the project;
it was made up on the spot, and it cost a round trip to delete. The same risk exists in the
other direction: English technical terms land in Russian docs untranslated, or a Russian
word is used where the user expects the English one (or the reverse), and the sentence has
to be rewritten before it can be read.

The user asked (2026-12-13) for a lightweight way to keep track of these moments — every
time they notice jargon or do not understand a translation — so that the agent learns the
user's vocabulary over time and speaks so the user understands, in both languages.

Two hard constraints from the user:

- **It must not occupy context.** No always-on instructions, no loading a log on every turn.
- **It fires only on an explicit signal.** The agent uses it when the user says they do not
  understand (or asks what a word means), not on the agent's own guess that something might
  be unclear.

### What to build

A project skill, `.opencode/skills/explain-plainly/SKILL.md` (new directory; only
`.opencode/opencode.json` exists there today and it is git-ignored, a skill folder is
tracked).

Its description must trigger on explicit misunderstanding only — phrases like «не понял»,
«что это?», «не понимаю», «what is …?», «переведи», «это что значит», not on every mention
of a technical term.

When it runs, in this order:

1. Answer in plain language first, in the language the user used: what the thing is, what
   it does, what it does not do. No new jargon in the answer; if a word is needed, define
   it in the same sentence.
2. Continue the actual work with the clearer wording, so the correction sticks.
3. Append **one line** to `docs/comprehension-log.md` (new, tracked). The log is the
   learning signal, not a transcript.

Log format, one entry per event:

| date | the phrase that failed | where it appeared | what it actually meant | plain Russian | plain English | what to say next time |
|---|---|---|---|---|---|---|

Seed it with the 2026-12-13 event: «parked-invites» — an invented file name; it meant
«invite links we cannot read yet but must not lose»; the replacement is
`evidence/invites-not-read-yet.json`, and the lesson is «do not name a file after a metaphor;
name it after what it is».

The skill must stay short (target ≤ 60 lines) and must read only the last few entries when
it appends, never the whole log.

### AGENTS.md change

Add a short section (5 lines maximum, a pointer, not a manual) under the communication /
style rules:

- Prefer a plain description over an invented metaphor; a file or flag is named after what it
  does.
- On first use of a technical term, define it in one clause.
- User-facing docs: Russian, and an English term only where it is the normal word (API, бот,
  канал), otherwise translate.
- When the user says they do not understand, use the `explain-plainly` skill.

The context budget is part of the acceptance: the pointer must not grow into a style guide.

### Acceptance criteria

- `.opencode/skills/explain-plainly/SKILL.md` exists, its description fires only on an
  explicit misunderstanding signal, and it is ≤ 60 lines.
- `docs/comprehension-log.md` exists in the table format above and is seeded with the
  `parked-invites` event (2026-12-13).
- `AGENTS.md` gains at most 5 lines and points at the skill; it does not repeat the log
  format.
- Nothing is added to the always-on instructions that would load the log automatically.
- A small test pins the contract: the skill file exists, its description contains the
  explicit-trigger wording, `AGENTS.md` mentions the skill, and the log parses as one row
  per event with a date.
- No entry contains secrets, invite links with tokens, phone numbers or message transcripts.
- A future user-facing doc pass may reuse the log to fix recurring words, but that is not
  part of this item.

### Related

- BL-2 — the design session where the invented «parked-invites» name appeared (2026-12-13).
- `AGENTS.md` § Style — the Russian user-facing docs rule this extends.
- `docs/manuals/` — the existing home for procedures; the skill stays out of them because it
  is invoked, not read.

## BL-10 — Telegram does not deliver the login code for the MTProto session

**Status:** open (blocks Task 9 of the invite-channels plan and the closure of BL-2)
**Added:** 2026-12-13

### What happens

`node start.mjs --login` asks for the phone number, then shows
`Код из Telegram (приложение Telegram):`. No code arrives anywhere the user can see.
Entering `resend` answers `The login code cannot be resent`. The wizard ends with no
session, so every invite entry is skipped with «нет сессии — node start.mjs --login» and
no closed channel can be read.

### What was tried (2026-12-13)

- **Keys.** `TG_API_ID` (8 digits) and `TG_API_HASH` (32 hex) were written to
  `%TEMP%\opencode\tg-env.ps1` and shapes checked without printing values. The first
  attempts failed with `API ID invalid. (caused by auth.SendCode)` because the file still
  held the documentation's sample pair (`1234567` / `0123…cdef`); after replacing them
  Telegram accepts the request. This cost two full sessions — see
  `docs/manuals/local-setup.md`.
- **Phone.** `+375…` number copied from my.telegram.org for the same account. Telegram
  accepts it and names delivery «приложение Telegram», so the number is registered and the
  international format is not the problem.
- **The service chat.** The phone's chat with «Telegram» shows a message at 18:39, but it is
  a **web login code for my.telegram.org**, not the client's: the text says «log in on
  my.telegram.org». The `--login` request at ~20:06 produced no message in that chat.
- **`resend`.** Refused: teleproto throws `The login code cannot be resent` when
  `sentCode.nextType` is absent, i.e. Telegram offered no alternative delivery channel.
- **SMS and other devices.** No SMS observed. Telegram Desktop on the PC was not checked at
  the time of writing — the in-app code may be sitting in *its* service chat.
- **Input.** The masked prompt was reported as «I cannot type anything» and fixed: it now
  echoes `*` per character. That was a UI bug, not this one.

### What does not work

- In-app delivery to the phone's service chat: the code never appears there.
- `resend`: Telegram refuses it for this request.
- Any fallback inside the CLI: without a session nothing else can run.

### Hypotheses, in order

1. The code was delivered to the service chat of another signed-in session (desktop /
   second device) — in-app codes go to the active session.
2. Telegram allows only in-app delivery for this account and SMS to `+375` is blocked by
   the operator.
3. The api_id is new, so Telegram throttles delivery (`FLOOD_TEST_PHONE_WAIT`-class) and
   the code needs a longer wait before a retry.

### What would close it

- Open the service chat on **every** signed-in device right after running `--login`; the
  code is a separate message from the 18:39 web-login one. Type it, then Task 9 of
  `docs/superpowers/plans/2026-12-13-invite-channels-mtproto.md` proceeds.
- If in-app delivery stays broken: QR login (not implemented), the manual-export fallback
  from the spec, or another account.

### Acceptance criteria

- `node start.mjs --login` prints `Сессия сохранена: <path>` and the file is outside the
  repository.
- One parked invite is read with `--days 7 --join`, the dump compared field by field with a
  public channel dump, and the resume proven with `START_STOP_AFTER_PAGES`.
- BL-2 closes.

### Related

- BL-2 — the reader this blocks; plan Task 9 is the live proof.
- `docs/manuals/local-setup.md` — the setup traps found while debugging this.
- `docs/superpowers/plans/2026-12-13-invite-channels-mtproto.md` — Task 9.
