# Channel classification methodology

This document explains **how `channels.json` was produced**, how to re-run the
classification, and why the evidence files exist. It is written for maintainers
and future agents; `start.mjs` does not need any of it.

Whether a channel should stay in the list at all — the keep/drop decision, its
evidence and the human review gate — is covered in `channel-review.en.md`.

## Pipeline

```text
channels.json
  -> scripts/fetch-channel-previews.mjs   (cache public previews)
  -> scripts/check-channels.mjs           (live link health -> evidence/channels_check.json)
  -> scripts/classify-channels.mjs        (roles -> evidence/channels-by-role.json)
  -> scripts/audit-channels.mjs           (verification -> evidence/channels-audit.md)
```

Optional, on demand (BL-1 review is closed):

```text
scripts/generate-drop-list.mjs             (non-job candidates -> evidence/channels-drop-candidates.*, git-ignored;
                                            keep verdicts pre-filled from evidence/kept-channels.json)
```

Commands:

```powershell
node scripts/fetch-channel-previews.mjs
node scripts/check-channels.mjs
node scripts/classify-channels.mjs
node scripts/audit-channels.mjs
```

The preview cache lives in `.cache/channels-raw.json` and is git-ignored. The
evidence outputs are committed under `evidence/`.

Useful options:

- `check-channels.mjs`: `--limit N`, `--url URL`, `--out FILE`, `--concurrency N`, `--delay MS`.
  Defaults are one request at a time with an 800 ms pause, because Telegram
  serves an anti-scrape `Telegram: Contact @…` page under parallel load.
  `--url` requires `--out`: the default destination is the shared
  `evidence/channels_check.json`, and a single-row run must not overwrite it. A `--url`
  that is not present in `channels.json` is an error and writes no file.
  During feature work, check only what changed (`--url <url> --out <tmp>` or
  `--limit N --out <tmp>`); without `--out`, `--limit` rewrites the shared
  `evidence/channels_check.json` with only the first N rows. Run the full refresh before
  merging or releasing. The Contact confirmation and the
  end-of-batch recheck are automatic; there is no separate flag for them.
- `classify-channels.mjs`: `--raw FILE`, `--check FILE`, `--out FILE`.
- `fetch-channel-previews.mjs`: refreshes only missing entries in `.cache/channels-raw.json`.

## Runtime vs evidence

- `channels.json` is the only runtime input for `start.mjs`.
- `start.mjs` reads each group's `channels` array. The `role` field is read
  only when `--role` is passed; `label` and `sources` are always ignored.
- `evidence/` stores proof and raw check data; it is not a runtime input.
- `scripts/` contains maintenance tooling; it is not needed to scrape.

## Role taxonomy

| Role | Meaning |
|---|---|
| `gamedev` | Game development, Unity/Unreal, game art/design, gamedev QA |
| `qa` | Manual/automated testing, QA engineering, test management |
| `business-analysis` | Business/system analysts, requirements, BPMN |
| `data-ai` | Data science, ML, AI, analytics, data engineering, SQL/BI |
| `frontend` | Frontend, JS/TS, React/Angular/Vue, HTML/CSS, web |
| `backend` | Backend and language-specific channels: Java, Python, PHP, Go, C/C++, C#, Ruby, Rust, Scala, Node |
| `mobile` | iOS, Android, Flutter/Dart, React Native, Xamarin |
| `devops` | DevOps, SRE, sysadmin, Linux, cloud, infrastructure |
| `security` | InfoSec, AppSec, pentesting, SOC, cyber security |
| `design` | UI/UX, product/graphic/motion design, 3D/CG |
| `product` | Product managers/owners, CPO, product jobs |
| `project` | Project/delivery managers, Agile/Scrum, PMO |
| `leadership` | Architects, CTO/CIO, team leads, heads of engineering |
| `hr` | HR, recruiting, talent acquisition, HR tech |
| `marketing` | Marketing, SEO, SMM, PR, ads, traffic arbitrage |
| `content` | Copywriting, editing, writing, translation, content |
| `web3` | Crypto, blockchain, Ethereum, Solidity, DeFi, Web3 |
| `onec-bitrix` | 1C, Bitrix, ERP implementation/support |
| `embedded` | Embedded, C/C++ low-level, hardware/electronics |
| `junior` | Cross-role junior/intern/trainee channels |
| `relocation` | Relocation, emigration, expat life, jobs abroad |
| `career-services` | Career support, resumes, referrals, job platforms |
| `general-it` | Broad IT/digital or company-wide tech jobs |
| `other` | Sales, general jobs, engineering/science, non-IT |
| `unknown` | Private invites/folder lists with no usable metadata |

Channels are grouped by **primary role**. Secondary signals are kept in `tags`
in `evidence/channels-by-role.json`; they are not used for grouping.

## Matching rules

The classifier looks at the channel handle, title and description (URLs and
`@mentions` are stripped first). The handle is normalized before matching:

- `_` and `-` become spaces: `php_jobs` -> `php jobs`.
- letter-to-digit boundaries get a space: `jobs1c` -> `jobs 1c`.
- This is why `php_jobs` matches `php` and `jobs1c` matches `1c`.
- The digit-to-letter boundary is **not** split, because that would turn
  `jobs1c` into `jobs 1 c` and break the `1c` token.

Checks run in priority order, from more specific to more general: gamedev,
web3, 1C/Bitrix, QA, business analysis, data/AI, frontend, mobile, DevOps,
security, design, product, project, leadership, HR, marketing, content,
backend, embedded, junior, relocation, career services, general IT.

Explicit overrides exist for mixed or misleading channels. Examples:

- `gogetajob` -> `backend` (Go jobs, not career services)
- `supapro` -> `backend` (C++ chat)
- `jobforukrainians` -> `other` (broad jobs, not only relocation)
- `remocatedevs` -> `general-it` (dev vacancies, despite "инфраструктура" in the description)
- `digitaltender` -> `general-it` (freelance/gig board across design, copy and marketing, despite
  "digital" in the handle; the heuristic would put it in `marketing`)

Overrides for channels that have since been removed stay in the code but are harmless; the
`evidence/removed-channels.json` entry is the source of truth for why a channel is gone.

Publisher boilerplate is stripped from the description before matching. The GeekLink network
(`*_job_geeklink` and friends) repeats «Разместить вакансию/резюме через бот …» in every
channel; left in, «резюме» sent all of them to `career-services`, whatever they actually post.
Their titles also enumerate several roles («… разработчиков, аналитиков, дизайнеров»), so the
ordered heuristics pick the first match — each one has an explicit override mirroring the group
it was imported into in `channels.json`.

## Confidence

- `high` — the role is supported by the title/description, or by an explicit
  handle token such as `php` in `php_jobs`.
- `medium` — little public data: handle/title only, or a short/ambiguous
  description.
- `low` — no usable public metadata, empty placeholder, or a personal account.

The audit lists every medium/low-confidence assignment under "Assignments without lexical
support"; treat those roles as hypotheses.

## Dead links

The live check reports one of three statuses:

- `OK` — the channel is alive: a View profile with a subscriber count (`public`), a View
  profile without a visible count (`public (preview-limited)`), a Contact page confirmed by
  the public preview or by a later recheck (`public (contact page, …)`), a private invite,
  or a folder.
- `BROKEN` — `username does not exist` or `invalid/expired invite link`.
- `UNVERIFIED` — Telegram gave no usable answer: `unverified-contact`, `fetch failed: …`,
  `http <status>` or `unexpected page`.

A generic `Telegram: Contact @<handle>` page on `t.me/<handle>` is a hypothesis, not a
verdict. The checker confirms it against the public post feed `t.me/s/<handle>`: a page
with `tgme_channel_info` or a `… – Telegram` title (or a redirect back to a View profile)
means the channel is alive, a Contact page means the handle is missing, and anything else
is an error. After the batch the checker waits 5 s and rechecks every `BROKEN` and
`UNVERIFIED` row once, 1 s apart, and stores the second verdict in the row's `recheck`
field. There is no separate flag: the confirmation and the recheck are always on.

A username is `BROKEN` only when the profile and the preview both showed Contact in the
round that produced the final verdict (first pass or recheck), and the recheck did not
contradict it. A single batch run can still be wrong if both pages fail the same way, so
a **pre-existing** link is removed only after a manual recheck
(`node scripts/check-channels.mjs --url <url> --out <tmp>`), opening the channel and the
user's approval (BL-1 gate). Only a newly imported channel may be dropped on a confirmed
check, and even then record the reason. `UNVERIFIED` is never removed automatically:
recheck it by hand and look at the channel. The rule, its tests and the false-positive
history are BL-8 in `docs/DONE.md`.

An invite link is **not** dead just because it exposes no channel name and no member
count: since the MTProto reader landed, a `t.me/+…` / `t.me/joinchat/…` entry is read
with the account (`node start.mjs --login`, then `--join` if the account is not a
member). An invite is dead only when Telegram answers `INVITE_HASH_EXPIRED` /
`INVITE_HASH_INVALID` — the run reports «ссылка-приглашение недействительна или
истекла» for that one channel and continues. Remove it from `channels.json` only after
a person confirms the link is gone; a group invite is not a channel and is refused.

Dead links are **removed from `channels.json`**, not kept in a `dead` group. The raw live
check stays in `evidence/channels_check.json` as proof. `classify-channels.mjs` and
`audit-channels.mjs` read only `BROKEN` rows from the check file, so `UNVERIFIED` is ignored
there and never becomes a dead record; a `dead` group in `channels.json` is still understood.
If a refresh finds new `BROKEN` links, remove those URLs from `channels.json` before running
the classifier — otherwise it rebuilds the group.

Caveat: the source harvest is indiscriminate, so a dead username that still appears
on a source page can come back on the next `extract-telegram-links` run. That is
what `evidence/removed-channels.json` prevents: every removed URL (dead, stub, folder, redirect) is
listed there with a reason, the extractor skips it and also strips it from
`channels.json` if it is already present. Keep the file append-only and maintained
by hand — do not let a re-scan prune it.

## Sources and the extractor

Each role group has a `sources` map:

```json
"sources": {
  "https://t.me/php_jobs": ["https://example.com/list"]
}
```

`sources` records where every channel was found. This lets
`scripts/extract-telegram-links.mjs`:

- update only the pages it actually scanned;
- remove a channel only when it loses its **last** source;
- keep channels found in other source lists;
- avoid duplicating a channel that appears in several lists.

New channels that cannot be matched to an existing role go into
`role: unclassified` for later manual classification. The legacy
`{ source, channels }` format is still supported.

Catalogue pages such as `https://tgstat.ru/tag/it-vacancies` are supported: a card that
links to `tgstat.ru/channel/@handle` or the `tgstat.com/ru/channel/@handle` mirror is
normalized to `https://t.me/handle`. Cards without a public username (`/channel/K_…`),
tag/channel pages themselves, and regional subdomains such as `by.tgstat.com` are
ignored. A tgstat tag counter counts channels and chats together; only channel cards
with a username become entries in `channels.json`. On canonical tgstat hosts the
extractor reads only `a[href*="/channel/"]` and does not scan plain-text `t.me` mentions:
the site footer also links to tgstat's own `t.me` bots and channels, and those are not
vacancy sources.

A selected page that yields **zero** links is skipped instead of merged: its `sources`
arrays are left untouched and the command exits with code 1. A zero-link page is a failed
harvest (anti-bot page, changed layout), not proof that the source became empty. Pages that
still yield some links keep the normal last-source rule.

Some list pages write channels as bare `@handle` text instead of `t.me` links. Run those
with `--at-mentions`; the file `scripts/sources-at-mentions.txt` holds them:

```powershell
node scripts/extract-telegram-links.mjs --file scripts/sources-at-mentions.txt --at-mentions --headless
```

The flag reads `@handle` mentions from visible page text. Handles ending in `bot` and the
site's own handle (the first part of its hostname) are skipped. Canonical tgstat pages
still ignore text mentions even with the flag.

On 2026-12-16 the list was expanded from company career channels, `firstmessage.ru`,
`https://tgstat.ru/tag/6696d113330f1`, Telegram global search, `portal-tg.online`, and
cross-links in existing channel previews. Channels found by search keep an honest
provenance string in `sources`: `web-search: <query>`, `telegram-search: <query>`, a
catalogue URL, or the source channel URL (`https://t.me/<channel>`) for cross-links.
Chats and bots found on those pages are still not added. Channels with a hidden public
preview (`t.me/s` shows no feed) are checked by read-only MTProto resolve/history; the
command never joins them. A repeated check of the same tgstat tag on the same day added
three more channels and marked two abandoned ones; channels from the owner's list were
added or rejected the same day, and nine earlier kept channels were removed after the
owner revised the decisions. `evidence/channel-coverage-check.md` is a queue of channels
still awaiting a decision, not an archive. Counts, marginal yields, and remaining blind
spots are in `evidence/channel-coverage.md`.

## Operational caveat

`channels.json` no longer contains `dead` or `unknown` groups. Private invite links are
readable now: `node start.mjs --login` once, then `node start.mjs --all` reads them with
the account (`--join` joins a channel the account is not in yet). Without a session or
without `TG_API_ID`/`TG_API_HASH` the invite entries are **skipped**, not failed:
`--all` still exits 0 and prints «нет сессии — node start.mjs --login» for each of them.
Group invites are refused, never joined, and are listed in
`evidence/invites-not-read-yet.json`. Select roles by name, e.g.
`node start.mjs --role backend,qa,frontend`, when you want only the public part.

## Refreshing the evidence

1. Run `node scripts/fetch-channel-previews.mjs` to refresh `.cache/channels-raw.json`.
2. Run `node scripts/check-channels.mjs` to refresh `evidence/channels_check.json`.
3. Every `BROKEN` and `UNVERIFIED` row is rechecked automatically at the end of the batch;
   the second verdict is in `recheck`. A confirmed `BROKEN` row still needs the human gate:
   recheck it manually (`--url <url> --out <tmp>`), open the channel, and wait for approval
   before removing a pre-existing link (BL-1, BL-8). New imports that stay `BROKEN` are
   confirmed and recorded. `UNVERIFIED` rows are rechecked by hand and are never removed
   automatically. Removed URLs go to `evidence/removed-channels.json` (reason + date) — dead
   links are not kept in the list.
4. Run `node scripts/classify-channels.mjs` to refresh `evidence/channels-by-role.json`.
5. Run `node scripts/audit-channels.mjs` to refresh `evidence/channels-audit.md`.
6. If new channels need a BL-1 review, run `node scripts/generate-drop-list.mjs` on demand; its
   output (`evidence/channels-drop-candidates.md` + `.json`) is git-ignored. Reviewed `keep`
   verdicts are stored in `evidence/kept-channels.json` and are pre-filled on the next run.
7. Confirm the SHA-256 in the audit matches `evidence/channels-by-role.json`.
8. Run `npm run verify` and `npm test`.

## File map

| File | Purpose |
|---|---|
| `channels.json` | Runtime role-grouped list with per-channel `sources` |
| `evidence/removed-channels.json` | Removed channels; harvest skips them and strips them from the list |
| `evidence/kept-channels.json` | Reviewed non-job channels kept as job sources; `generate-drop-list.mjs` reads their `keep` verdicts |
| `docs/DONE.md` | Completed backlog items (BL-1, …) moved out of `BACKLOG.md` |
| `docs/manuals/channel-review.ru.md` | Keep/drop review: rule, evidence, verdicts, human gate |
| `channels.example.json` | Minimal role-grouped example |
| `evidence/channels-by-role.json` | Per-channel role, confidence, evidence, sources |
| `evidence/channels-audit.md` | Aggregate verification report |
| `evidence/channels_check.json` | Raw live link-health check |
| `evidence/channel-sources.json` | Previous source-grouped list for provenance |
| `scripts/fetch-channel-previews.mjs` | Builds the preview cache |
| `scripts/check-channels.mjs` | Writes `channels_check.json` |
| `scripts/check-channels-core.mjs` | Page parsing and the Contact/recheck rule (pure, no network) |
| `scripts/classify-channels.mjs` | Writes `channels-by-role.json` |
| `scripts/audit-channels.mjs` | Writes `channels-audit.md` |
| `scripts/generate-drop-list.mjs` | On-demand review list for the closed BL-1 pass (see `docs/DONE.md`); writes git-ignored `channels-drop-candidates.md` + `.json` |
| `scripts/verify-channels.mjs` | Pre-merge data invariants: roles, links, provenance, evidence hash, kept/removed consistency |
