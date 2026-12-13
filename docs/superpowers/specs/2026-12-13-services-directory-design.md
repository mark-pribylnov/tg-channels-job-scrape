# Каталог полезных сервисов (BL-7) — design

**Date:** 2026-12-13
**Status:** approved; decisions 1–4 confirmed by the user on 2026-12-13. Precision
measurement is an open gate (Task 8).
**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\bl7-services-directory`
**Branch:** `feature/bl7-services-directory`
**Plan:** `docs/superpowers/plans/2026-12-13-services-directory.md`

## Decisions and gates

| Decision | Status | Gate / owner |
|---|---|---|
| Hybrid: auto-mine candidates, human-approved registry, `SERVICES.md` generated from it | confirmed | — |
| «Useful» = fixed job-search categories; anything else goes to `other` and needs the human yes | confirmed by the user 2026-12-13 | the human yes is `status: verified` |
| Unapproved candidates never appear in `SERVICES.md` | confirmed by the user 2026-12-13 | — |
| Pinned messages: bios + downloaded posts now; a pin is entered manually as `pinned (manual)` | confirmed by the user 2026-12-13 | BL-2 pinned reader later |
| No automatic liveness/stale verdict: `checked` is the date a human opened the link; the script only warns when it is older than 90 days | confirmed by the user 2026-12-13 | — |
| Seed entries from BL-1/BL-5 and the user's own finds start as `verified` | proposed | the user may veto any seed row with one edit |
| `digitalcv` stays in BL-5 (`POST-CV-HERE.md`), not in this registry | proposed | the user may add it |
| Precision measured on a hand-labeled sample (Task 8) | open | the user labels the sample |

## Intent

Channels advertise services around job search — job boards, Telegram bots, AI
search tools, resume review, salary data, mentoring — in their bio, in a pinned post, or
inside regular posts. The scraper currently keeps the post text but throws this knowledge
away. This feature gives those services one curated home, `SERVICES.md`, backed by a
machine registry `data/services.json`. Websites and Telegram bots are equal first-class
entries: a bot is described by its handle and what it does, and needs no website behind it.

The motivating find is https://sofi-assistant.com/landing/ seen in a chat; the user wants
a place that remembers such finds. The user also explicitly asked to collect services
advertised by channels such as https://t.me/bigtechjobs.

## Current state (2026-12-13, measured in the main checkout)

- `.cache/channels-raw.json` holds **506** channel previews; **403** have a real
  description; **231** of those contain an external URL or a `@…bot` handle.
- `results/` holds **82** downloaded post dumps (5.8 MB), written by `start.mjs` in the
  documented card format.
- `start.mjs` fetches the channel page for every run but reads only `og:title`
  (`start.mjs:1079` in the BL-4 state); `tgme_channel_info_description` is present in the
  same HTML and unused.
- `scripts/fetch-channel-previews.mjs` already extracts the description into the cache, but
  only for `channels.json` and only as classifier evidence.
- BL-4 added `scripts/job-filter.mjs`, `docs/manuals/job-filter.md` and
  `evidence/job-filter-evaluation.md` — the same shape this feature follows.
- BL-5 and BL-6 are active in parallel worktrees and touch `README.md`, `evidence/README.md`,
  `BACKLOG.md` and `docs/DONE.md`. BL-7 keeps its edits to those files small.

## Scope

In scope:

- capture the channel bio without an extra request and without changing the dump format;
- mine website and bot candidates from bios and downloaded posts, with provenance;
- one cached public page fetch per candidate for a title/summary (never for liveness);
- a human review gate between `candidate` and `verified`;
- deterministic generation of `SERVICES.md` from the registry;
- documented rules, review procedure, freshness rule and the pinned gap.

Out of scope (BL-6 and BL-2 own these):

- following outbound links to vacancy text;
- reading pinned messages from Telegram;
- messaging a bot to discover what it does;
- crawling service websites beyond one page;
- adding service channels back to `channels.json`.

## Approaches considered

- **Manual list only.** Cheapest and never wrong, but services sit in 403 bios and 82
  dumps; nobody will read them by hand. Rejected.
- **Fully automatic straight into `SERVICES.md`.** Maximum coverage, but ad contacts,
  tracking short links and the channel's own links look like services; the directory would
  be noisy and wrong. Rejected.
- **Hybrid (chosen).** The script mines candidates with provenance, enriches them once,
  and the human approves; `SERVICES.md` is generated from approved entries only. This is
  the BL-1 pattern the project already uses.

## Where things live

| Path | Role |
|---|---|
| `data/services.json` | machine source of truth: categories, seed entries, mined candidates |
| `SERVICES.md` | generated directory for a human reader; verified entries only |
| `scripts/services-signals.mjs` | the rule set: normalization, exclusions, signals, dedupe, category guess |
| `scripts/find-services.mjs` | mine bios + post dumps into the registry |
| `scripts/enrich-services.mjs` | one cached page fetch per candidate (title, description, price text) |
| `scripts/services-registry.mjs` | load, validate, render `SERVICES.md` |
| `scripts/build-services.mjs` | write `SERVICES.md`, `--check` for CI |
| `scripts/verify-services.mjs` | `npm run verify:services`: schema + generated file is current |
| `docs/manuals/services-directory.md` | rules, commands, review procedure, freshness, pinned gap |
| `evidence/services-sample.json` | mined candidates with the human labels (the measured sample) |
| `evidence/services-mining.md` | rule set, sample size, precision, method limits |

`data/` is new; `results/` and `.cache/` are already git-ignored and stay so.
No `start.mjs` flag is added, so `usage()` does not change.

## Data model

```json
{
  "version": 1,
  "categories": [
    { "id": "boards", "label": "Доски и агрегаторы вакансий" },
    { "id": "ai-search", "label": "Поиск вакансий с ИИ и автоотклик" },
    { "id": "resume", "label": "Резюме: проверка и составление" },
    { "id": "salary", "label": "Зарплаты" },
    { "id": "interview", "label": "Подготовка к собеседованиям" },
    { "id": "community", "label": "Карьерные сообщества и менторинг" },
    { "id": "relocation", "label": "Релокация и визы" },
    { "id": "posting", "label": "Размещение вакансий" },
    { "id": "other", "label": "Другое" }
  ],
  "services": [
    {
      "id": "h-careers",
      "name": "h.careers",
      "kind": "website",
      "url": "https://h.careers/",
      "category": "boards",
      "what": "Доска вакансий для продактов и проджект-менеджеров; размещение — h.careers/for-business",
      "price": "",
      "language": "ru",
      "sources": [
        {
          "channel": "hcareers_jobs",
          "foundIn": "bio",
          "snippet": "Подборка вакансий… h.careers"
        }
      ],
      "checked": "2026-12-13",
      "status": "verified",
      "statusReason": null
    }
  ]
}
```

Field rules (all enforced by `validateRegistry`):

- `id` — unique slug, `^[a-z0-9][a-z0-9-]*$`, stable (the source key is not enough because
  a short link and a bare domain point to the same service).
- `kind` — `website` or `bot`. `url` is absolute `https://`. A bot URL is
  `https://t.me/<handle>` with `^[A-Za-z][A-Za-z0-9_]{3,31}$`; no website is required.
- `category` — one of `categories[].id`. `other` is allowed; a verified `other` entry is
  the human yes.
- `what` — one sentence, required for `verified`, `stale`, `dead`; max 200 chars.
- `price` — optional free text. If it contains a price it ends with `(YYYY-MM-DD)`; prices
  change, so the date travels with them.
- `sources` — at least one `{channel: string|null, foundIn: string, snippet: string}`.
  `foundIn` is `bio`, `post #<id>`, `pinned (manual)`, `chat (manual)` or `file (manual)`.
  Mined sources have a channel handle without `@`; manual sources have `channel: null`.
- `checked` — `YYYY-MM-DD`; required for `verified`, `stale`, `dead`; `""` otherwise.
- `status` — `candidate`, `verified`, `rejected`, `stale`, `dead`.
  `rejected` keeps a veto in memory so re-mining does not nominate the service again.
  `stale` means «пора перепроверить», not «сайт лежит»; it is always a human verdict.
- `statusReason` — required and non-empty for `rejected`, `stale`, `dead`.

## Mining rules

`scripts/services-signals.mjs` is the single documented place for the rules; the manual
repeats the table for a human reader.

Candidate sources:

1. Channel bio from `.cache/channels-raw.json` and from the scraper's
   `results/.cache/channels.json`. Every non-excluded URL in a bio is a candidate; every
   `@…bot` handle in a bio is a candidate.
2. Downloaded post dumps `results/**/*.md` (files named `invite_*` are skipped). A URL is
   a candidate only when the same post matches a service phrase («разместить вакансию»,
   «бот», «сервис», «платформа», «отклик», «резюме», «подписка», «бесплатно»). A bot
   handle is always a candidate — the handle itself is the signal.
3. Exclusion list: `t.me` links (own channel, invites, folders), `clck.ru`, `bit.ly`,
   `goo.gl`, `tinyurl.com`, `cutt.ly`, `u.habr.com`, `hh.ru` vacancy/employer links, social
   profiles (`vk.com`, `instagram.com`, `youtube.com`, `youtu.be`, `facebook.com`, `x.com`,
   `twitter.com`, `linkedin.com`), `mailto:`/`tel:` and the channel's own handle.
   Tracking short links are dropped, not followed; BL-6 owns link expansion.
4. Dedupe key: `web:<host><path>` after lowercase host, strip `www.`, query, hash and a
   trailing `/`; or `bot:<handle>` lowercased. One service keeps every source.

The snippet is the bio text around the finding, or the post line that contains it,
trimmed to 200 characters. The category is guessed from the same text with fixed keyword
rules (salary, resume, interview, relocation, mentoring/community, AI/auto-apply,
posting, boards) and falls back to `other`; a human may change it.

`find-services.mjs` only appends missing `sources` and proposes new candidates. It never
changes `status`, `checked`, `what`, `name` or `category` of an existing entry, so human
review survives every re-run.

## Enrichment

One `GET` per candidate URL, cached in `.cache/services-pages.json` keyed by URL. Record
`{ok, status, finalUrl, title, description, error}`; a 403, 404 or login wall is recorded
and the run continues. For a bot, fetch `https://t.me/<handle>` and keep `og:title` /
`og:description`; never message it. Backfill `name` and `what` only when they are empty.
No `fetchedAt` is written into `data/services.json`, so the registry does not churn.

## Human gate and review

1. `node scripts/find-services.mjs` adds candidates with `status: "candidate"`.
2. `node scripts/find-services.mjs --sample 40` prints a Markdown review table: id, name,
   URL, kind, guessed category, source channel, snippet.
3. The user answers «полезно / нет» per row. The answering agent writes the verdicts to
   `evidence/services-sample.json` and, for the approved sample entries, flips the
   registry to `verified` (with `checked` and a one-line `what`). Vetoes become
   `rejected` with a reason.
4. Only then does `SERVICES.md` show them. A candidate that is never answered stays out.

## SERVICES.md

Generated, grouped by the stable category order. A row is
`| [Сервис](url) · сайт/бот | Что делает | Источник | Проверено |`; the source cell is
`@channel, bio`, `@channel, пост #123`, `вручную, чат` or `вручную, файл`, joined with
`; `. A bot's link text is its handle. Sections with no verified entries are omitted.

The file also contains: a short intro (what gets listed, what does not), a «Как добавить»
paragraph pointing at `data/services.json` and the two commands, a «Устаревшие и
закрытые» table for `stale`/`dead` rows (status, reason, checked; never deleted), and the
pinned-message note. No dates other than `checked`, so a rebuild is byte-identical.

## Freshness

`checked` is mandatory for anything shown. The script never decides that a service is
alive: an HTTP 200 proves the page answers, not that the service works. The human opens
the link, confirms, and updates `checked`. `verify-services` and the manual warn about
entries older than 90 days; a `stale` or `dead` status is set by the human with a reason.

## Scraper change (bio capture)

`start.mjs` already has the HTML. `parseChannelMeta(html)` extracts `og:title` and
`tgme_channel_info_description` (decoded with the existing `toPlainText`). `scrapeChannel`
returns `description` for a public channel and `''` for an invite. After a successful run
(single and batch), `saveChannelMeta(outDir, channel, {title, description})` merges the
record into `results/.cache/channels.json`, keyed by `https://t.me/<channel>`. Nothing in
the per-channel `.md` changes and no flag is added.

## Non-goals

- No README service table; README gets a files-table row and one-line pointer.
- No paid or affiliate placement; no ordering by anything except id.
- No automatic approval, no bot messaging, no multi-page crawl.
- No guessing of prices; `price` stays empty unless a human sees it.

## Acceptance mapping

| Criterion | Where it is proven |
|---|---|
| `SERVICES.md` exists with intro, stable categories, table and registry link | Tasks 6–7 |
| Website and bot are equal; a bot works without a site | Task 3 seed + Task 6 render test |
| `data/services.json` validates, deduped, every entry has a source | Task 3 + `npm run verify:services` |
| Bios extracted in single and list runs without flags; dump unchanged | Task 2 tests |
| Mining measured on a hand-checked sample, numbers in `evidence/` | Task 8 (gate) |
| Human gate: only verified entries render; vetoes never return | Tasks 4, 6 tests |
| Dead/changed marked with date and reason, never deleted | Task 6 render test |
| Pinned gap documented; fixture proves bio yes / pin marker no | Task 2 fixture + Task 7 doc test |
| Docs in sync (`README`, manual, evidence README) | Task 7 |

## Risks

- Parallel BL-5/BL-6 worktrees edit the same doc files; keep README/evidence/BACKLOG edits
  to the minimum and merge `main` before finishing.
- Mining reads git-ignored data; the worktree must receive a copy of `.cache/` and
  `results/` before Task 8. Commands are in the plan handoff.
- A short link and the real domain can both be mined; the exclusion list is the first
  guard, human review the second.
