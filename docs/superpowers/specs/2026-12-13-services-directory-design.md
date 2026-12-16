# Каталог полезных сервисов (BL-7) — design

**Date:** 2026-12-13 (revised 2026-12-13: automatic health checks, pre-run gate, 180-day human recheck)
**Status:** approved; implemented 2026-12-13 (see BL-7 in `docs/DONE.md`). Candidate labeling was
the only open decision; the user labeled the 40-row sample on 2026-12-13.
**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\bl7-services-directory`
**Branch:** `feature/bl7-services-directory`
**Plan:** `docs/superpowers/plans/2026-12-13-services-directory.md`

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Hybrid: auto-mine candidates, one-time human approval, `SERVICES.md` generated from the registry | confirmed | — |
| «Useful» = fixed job-search categories; anything else goes to `other` and needs the human yes | confirmed by the user 2026-12-13 | the human yes is `status: verified` |
| Unapproved candidates never appear in `SERVICES.md` | confirmed by the user 2026-12-13 | — |
| Pinned messages: bios + downloaded posts now; a pin is entered manually as `pinned (manual)` | confirmed by the user 2026-12-13 | BL-2 pinned reader later |
| **No routine manual maintenance.** Sites and bots are health-checked automatically; the date updates itself | confirmed by the user 2026-12-13 | — |
| **The app makes the human notice.** A big pre-run card and an end-of-run banner; `SERVICES-TO-CHECK.md` lists what to open and what to compare | confirmed by the user 2026-12-13 | — |
| **Human deep recheck every 180 days**, surfaced through the same cards — not left to memory | confirmed by the user 2026-12-13 | the human answers the card |
| One-time approval of the seed/candidate list, then automatic | confirmed by the user 2026-12-13 | the user labeled the sample 2026-12-13 |
| `channels.json` gets the same automatic treatment in a separate backlog item (BL-11), not here | confirmed by the user 2026-12-13 | BL-11 |
| Seed entries from BL-1/BL-5 and the user's own finds start as `verified` | confirmed | the user reviewed every seed row |
| `digitalcv` stays in BL-5 (`POST-CV-HERE.md`), not in this registry | confirmed | — |
| Precision measured on a hand-labeled sample | measured 2026-12-13 | 6 of 40 useful (15%); `evidence/services-mining.md` |

## Intent

Channels advertise services around job search — job boards, Telegram bots, AI search tools,
resume review, salary data, mentoring — in their bio, in a pinned post, or inside regular
posts. The scraper currently keeps the post text but throws this knowledge away. This feature
gives those services one curated home, `SERVICES.md`, backed by a machine registry
`data/services.json`. Websites and Telegram bots are equal first-class entries.

The motivating find is https://sofi-assistant.com/landing/ seen in a chat; the user wants a
place that remembers such finds. The user also explicitly asked to collect services
advertised by channels such as https://t.me/bigtechjobs.

**The human must not be the maintenance loop.** A design that relies on the user remembering
to re-check a service in three or six months is broken by definition. The software checks
what it can, and when it cannot decide, it interrupts the next run loudly instead of leaving
a line in a report.

## Current state (2026-12-13, measured in the main checkout)

- `.cache/channels-raw.json` holds **506** channel previews; **403** have a real
  description; **231** of those contain an external URL or a `@…bot` handle.
- `results/` holds **82** downloaded post dumps (5.8 MB), in the documented card format.
- `start.mjs` fetches the channel page for every run but reads only `og:title`;
  `tgme_channel_info_description` is present in the same HTML and unused.
- `scripts/check-channels.mjs` already checks channel liveness; `evidence/channels_check.json`
  is a dated snapshot. BL-8 owns its false positives.
- BL-4 added `scripts/job-filter.mjs`, `docs/manuals/job-filter.md` and
  `evidence/job-filter-evaluation.md` — the same shape this feature follows.
- BL-5 and BL-6 are active in parallel worktrees and touch `README.md`, `evidence/README.md`,
  `BACKLOG.md` and `docs/DONE.md`. BL-7 keeps its edits to those files small.

## Scope

In scope:

- capture the channel bio without an extra request and without changing the dump format;
- mine website and bot candidates from bios and downloaded posts, with provenance;
- one cached public page fetch per candidate for a title/summary;
- **automatic health checks** on a 30-day rotation, updating `autoChecked`, detecting dead
  entries conservatively;
- **a pre-run gate and an end-of-run banner** that make an overdue human check impossible to
  miss, plus a generated `SERVICES-TO-CHECK.md`;
- one-time human approval of what enters the list; a human deep recheck every 180 days,
  surfaced by the gate;
- deterministic generation of `SERVICES.md` from the registry;
- documented rules, review procedure, freshness rule and the pinned gap.

Out of scope here:

- automatic maintenance of `channels.json` — BL-11, same mechanism, separate destructive policy;
- following outbound links to vacancy text (BL-6);
- reading pinned messages from Telegram (BL-2);
- bot messaging (superseded by BL-12 / issue #3 for eligible bots — see
  `docs/superpowers/specs/2026-12-14-bot-start-check-design.md`);
- crawling service websites beyond one page;
- adding service channels back to `channels.json`.

## Approaches considered

- **Manual list and manual rechecks.** What BL-7 originally proposed. It depends on memory
  and will silently rot; the user rejected it explicitly. Rejected.
- **Fully automatic publish and full crawl.** Auto-approve everything, crawl deeply, never
  ask. Noisy, expensive, and cannot answer «does it still do what it says». Rejected.
- **Hybrid with automatic health + loud gate (chosen).** The script does all routine
  checking; a human is asked only for the one question a machine cannot answer, and the
  asking is impossible to miss.

## Where things live

| Path | Role |
|---|---|
| `data/services.json` | machine source of truth: categories, seed entries, mined candidates |
| `SERVICES.md` | generated directory for a human reader; verified entries only |
| `SERVICES-TO-CHECK.md` | generated, local (git-ignored) list of entries waiting for a human |
| `scripts/services-signals.mjs` | the rule set: normalization, exclusions, signals, dedupe, category guess |
| `scripts/find-services.mjs` | mine bios + post dumps into the registry |
| `scripts/check-services.mjs` | automatic health check + page summary; updates `autoChecked`, flags dead |
| `scripts/mark-service.mjs` | one-line human verdict: `--ok` / `--dead --reason` / `--stale --reason` |
| `scripts/service-gate.mjs` | the big pre-run card, the end banner, the yes/no question |
| `scripts/services-registry.mjs` | load, validate, render `SERVICES.md` |
| `scripts/build-services.mjs` | write `SERVICES.md`, `--check` for CI |
| `scripts/verify-services.mjs` | `npm run verify:services`: schema + generated file is current |
| `docs/manuals/services-directory.ru.md` | rules, commands, review procedure, freshness, pinned gap |
| `evidence/services-sample.json` | mined candidates with the human labels (the measured sample) |
| `evidence/services-mining.md` | rule set, sample size, precision, method limits |

`data/` is new; `results/`, `.cache/` and `SERVICES-TO-CHECK.md` are git-ignored.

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
        { "channel": "hcareers_jobs", "foundIn": "bio", "snippet": "Подборка вакансий… h.careers" }
      ],
      "checked": "2026-12-13",
      "autoChecked": "2026-12-13",
      "status": "verified",
      "statusReason": null
    }
  ]
}
```

Field rules (all enforced by `validateRegistry`):

- `id` — unique slug, `^[a-z0-9][a-z0-9-]*$`, stable.
- `kind` — `website` or `bot`. `url` is absolute `https://`. A bot URL is
  `https://t.me/<handle>`; no website is required.
- `category` — one of `categories[].id`. `other` is allowed; a verified `other` entry is the
  human yes.
- `what` — one sentence, required for `verified`, `stale`, `dead`; max 200 chars.
- `price` — optional free text. If it contains a price it ends with `(YYYY-MM-DD)`.
- `sources` — at least one `{channel, foundIn, snippet}`. `foundIn` is `bio`, `post #<id>`,
  `pinned (manual)`, `chat (manual)` or `file (manual)`. Mined sources have a channel handle;
  manual sources have `channel: null`.
- `checked` — `YYYY-MM-DD`; the last time a **human** confirmed the service still does what
  `what` says. Required for `verified`; empty for `candidate`/`rejected`.
- `autoChecked` — `YYYY-MM-DD`; the last successful **automatic** health check. Empty until
  the first check. This is the date that updates by itself.
- `status` — `candidate`, `verified`, `rejected`, `stale`, `dead`.
  `rejected` keeps a veto in memory so re-mining does not nominate the service again.
  `stale` means «человек ещё не подтвердил, что сервис прежний»; `dead` means a hard failure
  confirmed by a second check. Both are always reversible by the human.
- `statusReason` — required and non-empty for `rejected`, `stale`, `dead`.

## Mining rules

`scripts/services-signals.mjs` is the single documented place for the rules; the manual
repeats the table for a human reader.

Candidate sources:

1. Channel bio from `.cache/channels-raw.json` and from `results/.cache/channels.json`.
   Every non-excluded URL in a bio is a candidate; every `@…bot` handle is a candidate.
2. Downloaded post dumps `results/**/*.md` (files named `invite_*` are skipped). A URL is a
   candidate only when the post matches a service phrase («разместить вакансию», «бот»,
   «сервис», «платформа», «отклик», «резюме», «подписка», «бесплатно»). A bot handle is
   always a candidate.
3. Exclusions: `t.me` links (own channel, invites, folders), `clck.ru`, `bit.ly`, `goo.gl`,
   `tinyurl.com`, `cutt.ly`, `u.habr.com`, `hh.ru` vacancy/employer links, social profiles
   (`vk.com`, `instagram.com`, `youtube.com`, `youtu.be`, `facebook.com`, `x.com`,
   `twitter.com`, `linkedin.com`), `mailto:`/`tel:`, the channel's own handle. Short links are
   dropped, not followed; BL-6 owns link expansion.
4. Dedupe key: `web:<host><path>` after lowercase host, strip `www.`, query, hash and a
   trailing `/`; or `bot:<handle>` lowercased. One service keeps every source.

The snippet is the bio text around the finding, or the post line that contains it, trimmed
to 200 characters. The category is guessed from the same text with fixed keyword rules and
falls back to `other`; a human may change it.

`find-services.mjs` only appends missing `sources` and proposes new candidates. It never
changes `status`, `checked`, `autoChecked`, `what`, `name` or `category` of an existing
entry, so human decisions and automatic dates survive every re-run.

## Automatic health checks

`scripts/check-services.mjs` is the only routine maintenance; it runs before every scrape
(unless `--no-service-check`) and on demand.

- **Due:** `autoChecked` is empty or older than `AUTO_TTL_DAYS = 30`. Fresh entries cost no
  request. Cap per run (`--limit`, default 15; concurrency 3) and a 10 s timeout.
- **Website:** `GET` with redirects. Success = final page 2xx and a non-empty title and not
  a soft-404 (`404|not found|domain for sale|parked`). On success set `autoChecked` to today,
  clear failures, and backfill an empty `name`/`what` from the page.
- **Bot:** `GET https://t.me/<handle>` proves the card exists: success = a channel/bot card
  with a title and not the generic `Telegram: Contact @…` page (the BL-8 lesson). BL-12 /
  issue #3 supersedes the old "never message the bot" rule: bots in the review queue or already
  approved are also sent `/start` through the existing MTProto session, with FLOOD_WAIT retries,
  and the reply/date/capability are stored in `botCheck`; a silent public bot becomes `stale` and
  every unresolved row goes to `SERVICES-TO-CHECK.md`. See
  `docs/superpowers/specs/2026-12-14-bot-start-check-design.md`.
- **Hard failure:** 404/410/451 counts toward `dead`; DNS/TLS/timeout is recorded, goes to
  the human list, and never counts toward `dead`. Recorded in
  `.cache/services-health.json` with a date and reason. A second 404/410/451 at least 24 h
  after the first sets `status: dead` with `statusReason: "автопроверка: <reason> (2 проверки)"`.
  One bad run never kills an entry.
- **Suspect:** the page answers but looks wrong (soft-404, generic Contact, empty card).
  `autoChecked` is **not** updated; the entry goes to the human list.
- **Human list:** suspect entries, entries dead-but-not-yet-confirmed, and every `verified`
  entry whose `checked` is older than `HUMAN_TTL_DAYS = 180`. `dead` and `rejected` are not
  checked again unless `--force`.
- Offline run: nothing is marked dead; the gate says the check could not run and scraping
  continues.

`SERVICES-TO-CHECK.md` is written from the human list: service, URL, why, and the exact
one-line command or field to change. It is local and regenerated, never committed.

## The gate and the banner

This is the part that replaces memory. Both are rendered by `scripts/service-gate.mjs`.

**Pre-run card** (before scraping, only when the human list is non-empty):

```
============================================================
  ПРОВЕРКА СЕРВИСОВ: 3 записи ждут человека
============================================================
  1. h.careers  https://h.careers/
     почему: 191 день с ручной проверки
     что сделать: открой ссылку и убедись, что это всё ещё доска вакансий.
     Если да:  node scripts/mark-service.mjs h-careers --ok
     Если нет: node scripts/mark-service.mjs h-careers --dead --reason "..."
  ...
  Подробно: SERVICES-TO-CHECK.md
  [1] проверю сейчас — выйти   [2] продолжить без проверки (Enter)
============================================================
```

It is a box, not a line in the report. With `[1]` the script writes the report, prints the
path and exits without scraping. `[2]` or Enter continues and repeats the banner after the
run. A non-interactive stdin (file output, CI) prints the card, does not ask, and continues;
the end banner still appears. `--no-service-check` skips both, for unattended runs.

**End banner** — the same box (short title, count, first three entries, path) printed after
the normal summary, so a long run cannot bury it.

The human answer is always the same one-liner: `mark-service.mjs <id> --ok` sets
`checked = today`; `--dead --reason "…"` sets `dead` and the reason; `--stale --reason "…"`
sets `stale`. No JSON editing is required, though editing `data/services.json` still works.

## Review and approval (one time)

1. `node scripts/find-services.mjs` adds candidates with `status: "candidate"`.
2. `node scripts/check-services.mjs` gives each candidate a title/summary and a health status.
3. `node scripts/find-services.mjs --sample 40 --out evidence/services-sample.md` prints a
   review table: id, name, URL, kind, guessed category, source, snippet.
4. The user answers «полезно / нет» per row once. Approved rows become `verified` with
   `checked` and a one-line `what`; vetoed rows become `rejected` with a reason.
5. From then on, maintenance is automatic; only the 180-day human recheck and suspects bring
   the user back, through the gate.

## SERVICES.md

Generated, grouped by the stable category order. A row is
`| [Сервис](url) · сайт/бот | Что делает | Роль | Источник | Проверено человеком | Автопроверка |`;
the source cell links the channel to `https://t.me/<channel>` and a post as
`[пост: https://t.me/<channel>/<id>](...)`, while manual sources stay `вручную, чат` or
`вручную, файл`; sources are joined with `; `. A bot's link text is its handle. Sections with
no verified entries are omitted.

The file also contains: a short intro (what gets listed, what does not), a «Как добавить»
paragraph pointing at `data/services.json` and the commands, a «Устаревшие и закрытые» table
for `stale`/`dead` rows (status, reason, checked; never deleted), and the pinned-message
note. No dates other than the two check dates, so a rebuild is byte-identical.

## Freshness policy

- `autoChecked` — updated by the script every 30 days; empty until the first successful
  check. A human never edits it.
- `checked` — updated by the human on approval and on the 180-day recheck; `mark-service
  --ok` makes that one command.
- `dead` — automatic after two hard failures at least 24 h apart, with a reason. Reversible.
- `stale` — human verdict or a repeated suspect; shown separately, never deleted.
- The app cannot prove that a service still does its job. That is exactly the 180-day
  question, and the gate is how it gets asked.

## Scraper change (bio capture and the gate)

`start.mjs` already has the HTML. `parseChannelMeta(html)` extracts `og:title` and
`tgme_channel_info_description` (decoded with the existing `toPlainText`). `scrapeChannel`
returns `description` for a public channel and `''` for an invite. After a successful run
(single and batch), `saveChannelMeta(outDir, channel, {title, description})` merges the
record into `results/.cache/channels.json`. Nothing in the per-channel `.md` changes.

`main()` runs the gate before scraping and the banner after it; both are skipped with
`--no-service-check`. This adds one flag, so `README.md`, `usage()` and the usage/README
contract tests change in the same commit.

## Non-goals

- No README service table; README gets a files-table row, a pointer and the static check note.
- No paid or affiliate placement; no ordering by anything except id.
- No automatic approval of mined candidates, no multi-page crawl. Bot messaging was originally out
  of scope too; BL-12 / issue #3 added `/start` for eligible bots (review queue or already
  approved) — see `docs/superpowers/specs/2026-12-14-bot-start-check-design.md`.
- No guessing of prices; `price` stays empty unless a human sees it.
- No automatic deletion of services: `dead` stays in the registry and in the closed table.

## Acceptance mapping

| Criterion | Where it is proven |
|---|---|
| `SERVICES.md` exists with intro, stable categories, table and registry link | Tasks 6–8 |
| Website and bot are equal; a bot works without a site | Task 3 seed + Task 6 render test |
| `data/services.json` validates, deduped, every entry has a source | Task 3 + `npm run verify:services` |
| Bios extracted in single and list runs without flags; dump unchanged | Task 2 tests |
| Mining measured on a hand-checked sample, numbers in `evidence/` | Task 9 (gate) |
| One-time human gate; only approved entries render; vetoes never return | Tasks 4, 6 tests |
| Dead/changed marked with date and reason, never deleted | Task 5 + Task 6 tests |
| No routine manual maintenance: automatic checks update the date | Task 5 tests |
| The app forces attention: pre-run card, end banner, report file | Task 7 tests |
| 180-day human recheck surfaces through the gate | Task 5 + Task 7 tests |
| Pinned gap documented; fixture proves bio yes / pin marker no | Task 2 fixture + Task 8 doc test |
| Docs in sync, including the new flag | Task 7 + Task 8 |

## Risks

- Parallel BL-5/BL-6 worktrees edit the same doc files; keep README/evidence/BACKLOG edits
  minimal and merge `main` before finishing.
- Automatic checks add network calls to every scrape. Only due entries are checked, so a
  normal run makes zero requests; the cap protects a first run after months.
- A false `dead` is worse than a miss: two strikes at least 24 h apart, a recorded reason,
  and a one-line human override.
- Mining reads git-ignored data; the worktree must receive a copy of `.cache/` and `results/`
  before Task 9.
- The gate must not hang a pipe: non-TTY input never waits for an answer.
