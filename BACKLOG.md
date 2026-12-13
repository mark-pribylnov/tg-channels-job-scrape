# Backlog

## BL-1 — SORT THE CHANNELS: keep only channels that actually post jobs

**Status:** done 2026-12-13. Two review rounds covered every candidate; nothing is pending. Final
state: **358 links**, 4 non-job (`service`) channels kept with an explicit `keep` verdict in
`evidence/kept-channels.json`, **171** removed URLs in `evidence/removed-channels.json`. The review
list files (`evidence/channels-drop-candidates.*`) were deleted after closure;
`scripts/generate-drop-list.mjs` can rebuild them on demand (pre-filling the `keep` verdicts from
`kept-channels.json`), and they are git-ignored.
**Added:** 2026-12-12
**Motivation:** `channels.json` contains channels that never post vacancies. They got in because the
harvest took every `t.me` link from a source page wholesale, and nothing later checked what the
channel actually publishes. Example: `@exploitex` arrived from the dzen.ru block
(`evidence/channel-sources.json`, source `https://dzen.ru/a/ZkXR9QGMjw6UQzzl`) and is a media
channel about internet culture — it has never been a jobs channel.

### Rule

- **Keep** a channel if it publishes job posts (vacancies).
- **Keep** a channel that publishes `jobs + news` / `jobs + community` / `jobs + anything else` — mixed
  content is fine as long as vacancies are a real, recurring part of it.
- **Drop** a channel that never posts jobs: pure media, education, libraries, chats-without-vacancies,
  services, redirects, dead channels.

### Not a valid criterion on its own

`evidence/channels-by-role.json` already carries `type` and `role`, but the type is a heuristic from
the channel preview, not ground truth. Filtering on `type` alone would drop real job channels —
e.g. `javascript_jobs` is typed `community`, `qa_automation` `community`, `hcareers_jobs` `service`,
`tractor_job` `redirect`. Every candidate must be confirmed by reading recent posts.

### Scope

- `type` breakdown in the audit: 297 `vacancies`, 12 `mixed`, 175 non-job candidates
  (38 `media`, 49 `education`, 33 `community`, 12 `service`, 5 `redirect`, 3 `inactive`, 2 `folder`,
  2 `unknown`, 31 `dead`).
- Non-job candidates are listed in `evidence/channels-by-role.json` (`type` field) and summarized in
  `evidence/channels-audit.md`.

### Plan

1. Generate the candidate drop list from `evidence/channels-by-role.json`
   (`type` not in `{vacancies, mixed}`). — **Done 2026-12-12**:
   `node scripts/generate-drop-list.mjs` writes `evidence/channels-drop-candidates.md` (verdict
   column for review) and `.json`. 175 candidates out of 484: 43 mechanical
   (dead/folder/unknown/inactive/redirect) and 132 needing a content check
   (media 38, education 49, community 33, service 12). Verdicts written in the `.md`
   (or `.json`) survive regeneration, and closed `keep` verdicts are stored in
   `evidence/kept-channels.json` so they survive even after the artifact is deleted. The output is a
   working review artifact, git-ignored and deleted after closure (2026-12-13).
2. For each candidate, read the channel preview / recent posts and record the verdict:
   `keep (jobs)` / `keep (mixed)` / `drop (no jobs)`. Store the evidence next to the verdict.
3. **Human review gate — required.** Present the full proposed drop list to the user (handle,
   type, role, reason, sample post) and wait for explicit approval before anything is removed.
   The user may veto individual entries; vetoed channels are kept and the veto is recorded.
   Nothing is deleted from `channels.json` until this gate is passed.
4. Add the dropping step to the channel-list build so the output contains only job channels.
   — **Done:** `evidence/removed-channels.json` is the denylist; `mergePages()` skips and strips
   removed URLs (BL-3).
5. Produce an evidence report of dropped channels (handle, type, role, reason).
   — **Done differently:** every drop is recorded with `kind`, `reason` and `removedAt` in
   `evidence/removed-channels.json`; the review history is in this section.
6. Re-check borderline cases where `type` looks wrong but posts include vacancies.
   — **Done:** two review rounds; the four remaining non-job channels are explicitly `keep`.

### Review progress (2026-12-12)

Decisions taken from the first review pass. The review list itself was deleted when BL-1 closed
(2026-12-13); the verdicts and reasons are kept here and in `evidence/removed-channels.json`.

**Dropped** (already removed from `channels.json`, 484 → 323 links):

- `@gamedev_vakansii`, `@python_job_board`, `@tractor_job` — redirects.
- `@pravkiforyou`, `@uiux_jb` — redirect stubs, replaced by their successor channels (see below).
- `@codeforbeginners`, `@freelance_vacancy`, `@startupkitchen` — empty placeholders.
- `@DEJobs`, `@vmv31` — unresolvable username / personal account, not a channel.
- `addlist/CULqzEqRVS1iMjhi` — Telegram folder list (Remocate), replaced by its channels.
- `addlist/YlFKTKFrX9wwYjQy` — Telegram folder list «Мир Т—Ж»; the 19 chats inside are
  worthless media channels, so the folder is dropped whole (2026-12-12).
- All **31 verified-dead links** — the whole `dead` group is deleted, not just hidden. The `unknown`
  group disappeared with the two unusable links above.
- **120 media / education / community channels** — the whole content-check block of the first
  review (media 38, education 49, community 33). None of them publish vacancies; they are news,
  media, learning material or chats. Removed 2026-12-12; every URL is in
  `evidence/removed-channels.json` with its `kind` and reason.
- `@budujobs` — career service/platform: the vacancies live on budu.jobs, not in the channel
  (2026-12-12).

**Kept as mixed:**

- `@careerspace` — roughly 50% job posts, 50% career content. The channel stays; separating job
  posts from the rest is tracked in BL-4.

**Replaced:**

- `addlist/CULqzEqRVS1iMjhi` → `@remocatedevs` (added to `general-it`) and `@evacuatejobs`
  (already present in `relocation`; source recorded as the folder list).
- `@pravkiforyou` → `https://t.me/+pK3bY69vzClkZDdi`
  («Замечания и правки: вакансии в Digital, SMM и IT», 18.7k subs), `content` group.
- `@uiux_jb` → `https://t.me/+t0FXfu2dPWQwMGEy`
  («UI/UX Jobs | Работа | Вакансии | Удалёнка [IT MATCH]», 7.6k subs), `design` group.

Both redirects were resolved from their own public history (`t.me/s/pravkiforyou`,
`t.me/s/uiux_jb`), which posts the successor invite. The `t.me/c/...` links the user supplied are
private and cannot be read without membership, so the public redirect post was used as the source;
the new links are recorded with the old channel URL as their `sources` entry.

**Added manually:**

- `@devshr` — «DEVs HR - вакансии для разработчиков», cross-stack dev vacancies, added to
  `general-it` with source `manual:user-request-2026-12-12` (2026-12-12). `@seohr` and `@over100`
  were already in `marketing`.

**Evidence state:** `channels-by-role.json`, `channels-audit.md` and the drop-candidate list were
regenerated on 2026-12-12 for the **364-link** list (no `dead`, no `unknown`, no folders; **11 drop
candidates left — all `service`**; 341 `vacancies`, 12 `mixed`, 11 `service`).
`evidence/removed-channels.json` holds all 164 removed URLs.
`channels_check.json` and `channel-sources.json` are still the 2026-12-11 484-link snapshots and are
kept as historical proof.

**GeekLink import (2026-12-12):** 42 links from the GeekLink network
(`https://t.me/geeklink_ru/582`) were added directly to their role groups. The first classifier
pass mis-bucketed 15 of them: the shared «Разместить вакансию/резюме через бот» line made seven
look like `career-services`, and titles listing several roles landed in the wrong bucket. Fixed in
`classify-channels.mjs`: the boilerplate is stripped before matching and the ambiguous handles have
explicit role overrides. All 42 now match their `channels.json` group; the audit shows no
dead/unknown links.

**Review round 2 (2026-12-13)** — decisions on the remaining `service` candidates, marked by the
user during the review:

- **Dropped** (removed from `channels.json`; 364 → 358 after both rounds):
  - `@happymonday` — не на русском языке (украинский канал).
  - `https://telegram.me/+jw3MbIRCSMY2MjUy` (Хантфлоу) — HR-чат, вакансий нет.
  - `@jobsdevby` — мёртвый: давно нет постов.
  - `@Solvery` — менторская платформа, вакансий нет.
  - `@thegravityagency` — решение пользователя: не подходит по вакансиям.
  - `@digitalcv` — канал резюме, не вакансий; остаётся в `POST-CV-HERE.md`. Из его поста добавлены
    `@digitaltender` (`general-it`) и источник `https://t.me/digitalcv` для `@over100` и `@devshr`.
  - `@geeklink_ru` — хаб сети GeekLink, публикует новости платформы. Все 42 профильных канала сети
    остались, с источником `https://t.me/geeklink_ru/582`.
- **Kept (mixed):** `@careerspace`, `@habr_career` — публикуют и вакансии, и новости/статьи;
  разделение постов отмечено в BL-4.
- **Kept:** `@hcareers_jobs` — подборки вакансий; ссылки внутри постов вынесены в BL-6.
  `@refer_me_it` — чистые вакансии/рефералки.

Every removal is in `evidence/removed-channels.json` with `kind`, `reason` and `removedAt`
(2026-12-13). Evidence state after both rounds: **358 links**, 4 drop candidates left (all typed
`service`, every one recorded as `keep` in `evidence/kept-channels.json`), **171** removed entries.

### Acceptance criteria

- The user has explicitly approved the drop list before any channel is removed (see step 3).
- `channels.json` (and any generated list) contains only channels that publish vacancies, or
  vacancies mixed with other content.
- Every dropped channel has a written reason and evidence (no silent removals).
- Mixed channels (`jobs + news`) are preserved.
- Counts before/after are reported.
- If CLI behavior, output format, or limits change: update `README.md`, `usage()` in `start.mjs`, and
  the usage/README contract tests in `tests/batch-list.test.mjs` in the same change (see `AGENTS.md`).

### Related

- Root cause: source harvest is indiscriminate — see the dzen block at
  `evidence/channel-sources.json:300`, which contributes 144 links of mixed quality, including
  `@exploitex`, `@dataleak`, `@techrocks`, `@cisoclub`, `@nuancesprog`, `@itlenta`.
  Consider tightening source parsing (article body only) so bad links never enter the pipeline.
- Mixed job/non-job channels that must be kept (e.g. `@careerspace`) need post-level sorting —
  see BL-4.

## BL-2 — Scrape invite-only (private) channels with Playwright + Chromium

**Status:** open — deferred until the BL-1 channel review is finished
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

### Idea (from the user)

Drive a real browser with Playwright + Chromium, log in to Telegram Web once, open the invite link
(the account joins the channel), and read messages from the DOM. The dependency is already there:
`playwright-core@1.66.0`, used by `scripts/extract-telegram-links.mjs:118`
(`chromium.launch({ headless })`), so the launch pattern and headless/headed switch exist.

### Open questions to settle before coding

- **Which web client:** `web.telegram.org/a/` vs `/k/`. Selectors, virtualized message list,
  scrollback depth and stability all differ; pick one and pin it.
- **Login and session:** QR or phone login once, then persist `storageState` (and the browser
  profile) **outside the repo and git-ignored**. Never commit cookies/tokens; never log them.
- **Joining:** an invite may be valid, expired, or require admin approval. Joining changes the
  user's account, so it must be an explicit opt-in step, not a silent side effect of `--list`.
- **History depth:** `--days` / `--since` need scrollback through a virtualized list. Decide
  whether deep history is supported or only "everything currently loadable"; document the limit.
- **Rate limits / account safety:** Telegram throttles and can restrict accounts on aggressive
  automation. Throttle, one page at a time, backoff on `FLOOD_WAIT`-like errors, and resume.
- **Output contract:** must produce the same per-post Markdown + hints and the same result folders
  as the preview scraper, so downstream behavior and tests do not fork.
- **Dead invites:** expired links must be reported as dead (same treatment as the `dead` group),
  not skipped silently.
- **ToS:** personal use, the user's own account, respect Telegram limits; document the caveat.

### Acceptance criteria

- An invite channel from `channels.json` can be scraped end to end, producing the same output as a
  public channel (posts, hints, media, links, resume on interrupt).
- Public-preview mode is untouched and remains the default; browser mode is an explicit opt-in
  flag/documented command, not a surprise fallback.
- Login state lives outside the repo, is git-ignored, and never appears in logs or evidence.
- Expired/inaccessible invites are reported with a reason; the run continues.
- `README.md`, `usage()` in `start.mjs`, and the usage/README contract tests are updated in the same
  change (see `AGENTS.md`), including a troubleshooting row for login/expired-invite failures.

### Related

- `start.mjs:117` — usage text that promises only public previews.
- `start.mjs:914` — `https://t.me/s/${channel}` is the only data source today.
- `scripts/extract-telegram-links.mjs:118` — existing `chromium.launch` precedent.
- `docs/channel-classification.md` § Operational caveat — invites are rejected by the list parser.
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
  2026-12-13 BL-1 review round added 7 more entries; the file now holds **171**.
- `mergePages(entries, pages, { denylist })` skips denylisted harvested links and strips
  denylisted channels (with their `sources`) from an existing list.
- `extract-telegram-links.mjs` loads `evidence/removed-channels.json` by default (override with `--denylist FILE`)
  and prints how many links were filtered.
- Documented in `README.md`, `docs/channel-classification.md` and `evidence/README.md`;
  5 new tests cover skipping, stripping, alias matching, the file format, and the no-provenance
  regression (`jobsdevby` used to be silently deleted because its `sources` array was empty).

### Acceptance criteria

- Re-running `extract-telegram-links` against the old sources does not re-add any denylisted URL.
- The denylist survives a re-scan and is documented in `evidence/README.md` and
  `docs/channel-classification.md`.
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

For both: score each post, flag `is_job`, and expose an opt-in jobs-only view. Do **not** drop the
channel and do not delete posts — the full text stays available.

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
documents the gap; pinned extraction waits for the BL-2 browser/MTProto work, or the user enters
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
- **Pinned:** manual entry + BL-2 later, or hold the whole feature until browser mode exists?
  Recommendation: ship bio+post extraction now, pinned as a manual source.
- **Freshness:** how often to re-check `verified` entries and when to call one `dead` — a
  `checked` date is mandatory; a stale threshold (e.g. 6 months) needs a decision.

### Related

- BL-1 — service channels were removed as vacancy sources; their services belong here.
- BL-2 — pinned messages and private channels need the browser; pinned extraction depends on it.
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
