# tgstat IT-vacancies tag import — design

**Date:** 2026-12-13
**Status:** approved; implemented 2026-12-13 (see "Outcome" at the end).
**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\tgstat-it-vacancies`
**Branch:** `feature/tgstat-it-vacancies`
**Plan:** `docs/superpowers/plans/2026-12-13-tgstat-it-vacancies.md`

## Decisions and gates

| Decision | Status | Gate |
|---|---|---|
| Import through the existing extractor (approach A) | confirmed | — |
| The 14 kept channels and their roles | proposed | the user may override any role |
| Drop `@frontendInterview` | approved 2026-12-13 | explicit user approval in plan Task 2 |
| Drop `@it_sobes` | approved 2026-12-13 | explicit user approval in plan Task 2 |
| `@puniapple_findjob` → `other` | proposed | the user may override |

## Intent

Add the channels listed on `https://tgstat.ru/tag/it-vacancies` to the project database,
using the existing harvest pipeline instead of pasting links. The tag page is a curated
catalogue of IT job channels, so it is a good recurring source, not a one-off list.

## Current state (2026-12-13)

- `channels.json` holds **358** links in 24 role groups, each with per-channel `sources`.
- `scripts/sources.txt` already lists `https://tgstat.ru/tag/it-vacancies`, but the
  extractor finds nothing there: every card links to a tgstat channel page, not to `t.me`.
- The extractor (`scripts/extract-telegram-links.mjs`) opens a real browser, collects
  anchors matching `t.me` / `telegram.me` / `telegram.dog`, normalizes them
  (`scripts/telegram-links.mjs`), and merges pages into `channels.json`.
- New channels go to `role: unclassified`; existing channels only gain the new source.
- `docs/manuals/channel-review.ru.md` defines the keep/drop procedure and the human gate.

## What the tag page contains

Measured on 2026-12-13 with headed/headless Chromium:

- the header counts **111 «каналов и чатов»**;
- the channel tab has **99 cards**: **98 with `@username`**, 1 without
  (`tgstat.ru/channel/K_KVBCc3-KAxN2Ni`);
- the remaining **12 are chats** — out of scope, `start.mjs` reads channel previews;
- **11 cards use the `tgstat.com/ru/channel/@handle` mirror**, not `tgstat.ru`;
- **82 of the 98 usernames are already in `channels.json`**; **16 are new**.

The 16 new channels, after reading recent posts:

| Channel | Decision | Role |
|---|---|---|
| `@dev_connectablejobs` | keep | `general-it` |
| `@vacancy_it_ulbitv` | keep | `general-it` |
| `@pythonpythonjobs` | keep | `backend` |
| `@runello_jobs_java` | keep | `backend` |
| `@runello_jobs_devops` | keep | `devops` |
| `@runello_jobs_qa` | keep | `qa` |
| `@runello_jobs_analyst` | keep | `business-analysis` |
| `@runello_jobs_product` | keep | `product` |
| `@runello_jobs_erp_crm` | keep | `onec-bitrix` |
| `@runello_jobs_sales` | keep | `other` |
| `@JobBoardOtus` | keep | `general-it` |
| `@product_work` | keep | `product` |
| `@ADina_1C` | keep | `onec-bitrix` |
| `@puniapple_findjob` | keep | `other` |
| `@frontendInterview` | drop (education) | — |
| `@it_sobes` | drop (education) | — |

The two drops are proposed, not approved. They go into the denylist only after the user
confirms; if vetoed, they are imported into `other` and recorded as `keep` in
`evidence/kept-channels.json` with the veto reason.

## Goals

- Teach the extractor that a tgstat channel card means `https://t.me/<handle>`.
- Support both `tgstat.ru` and `tgstat.com/ru` (locale prefixes) forms.
- Keep provenance: every imported channel records `https://tgstat.ru/tag/it-vacancies`
  in `sources`.
- Import the 14 approved channels into their role groups.
- Refresh previews, link check, classification and audit for the whole list.
- Document the new source and the refreshed evidence counts.

## Non-goals

- Chats (`tgstat` chats, Telegram groups) — the runtime reads channel previews.
- Channels without a public `@username` — private/invite scraping is BL-2.
- Re-sorting or reordering the existing 358 links; new channels are appended, as with the
  GeekLink import.
- Post-level job/non-job filtering inside mixed channels — BL-4.
- Scraping tgstat beyond channel-card anchors (ratings, stats, post search).

## Decisions

### 1. Extend the existing normalizer, do not add a second scraper

`normalizeTelegramHref` gains one pattern:

```js
/^https?:\/\/(?:www\.)?tgstat\.(?:ru|com)\/(?:[a-z]{2}\/)?channel\/@([A-Za-z0-9_]+)(?:[/?#].*)?$/i
```

A match returns `https://t.me/<handle>`. The extractor's browser selector expands from
`a[href*="t.me"], …` to `a[href]`; the normalizer already rejects everything else.

Regional subdomains such as `by.tgstat.com` are deliberately **not** matched: a tgstat
channel page also renders "similar channels", and scanning `by.tgstat.com/channel/@x`
would import that sidebar. Only the canonical `tgstat.ru` / `tgstat.com` catalogue pages
are sources.

`%40` is decoded before matching (the existing code already decodes non-`t.me` hrefs), so
encoded handles work too.

### 2. Scan only the tag URL during this import

Run the extractor with the tag URL as an argument, not `--file scripts/sources.txt`.
Scanning the whole file would re-scan 14 unrelated pages and could change their source
maps. The tag URL is already in `sources.txt` for future full refreshes.

### 3. Provenance and role assignment

`mergePages` records the tag URL as a source for all 98 found usernames (82 existing + 16
new) and puts the new ones in `unclassified`. The two drops are denylisted first, so the
extractor skips them and only 14 new channels remain. Those 14 are moved into the role
groups from the table above with a one-off, uncommitted Node command; `sources` move with
them and the empty `unclassified` group is removed.

### 4. Review and evidence

- After classification, any new channel typed outside `{vacancies, mixed}` gets a `keep`
  verdict in `evidence/kept-channels.json`, so a future `generate-drop-list` run does not
  flag it again.
- `generate-drop-list.mjs` is run once as a check; its git-ignored output is deleted.
- A full `check-channels.mjs` refresh may reveal dead pre-existing channels. Per BL-1,
  those are presented to the user before removal; nothing is silently dropped. New
  channels that are dead are removed and denylisted in the same pass.

## Constraints

- `start.mjs` and the runtime format do not change.
- Headed Chromium is the default; tgstat served a Cloudflare challenge to headless
  Chromium twice on 2026-12-13. If the browser hits a challenge, wait and retry; the
  browser must load cards before extraction.
- The denylist (`evidence/removed-channels.json`) is append-only.
- Role order and link order stay as they are; new channels are appended to their group.
- Docs are updated in the same commits (AGENTS.md).

## Risks

- **Cloudflare** may block the extraction. Mitigation: headed run, retry, and stop rather
  than hand-editing `channels.json`.
- **Card markup changes** (e.g. a new mirror domain). Mitigation: tests pin the two known
  forms; a zero-result run is a failure signal, not an empty import.
- **Source pruning**: a scanned page that yields no links can remove channels whose only
  source was that page. The original "risk is nil" claim was wrong — 18 base channels
  (including `@WebWorkerr`) already had the tag page as their only source. The extractor now
  ignores zero-link pages and exits non-zero, so a failed tgstat scan cannot prune them; the
  last-source rule still applies to pages that yield some links.
- **Case differences** (`@JobBoardOtus`, `@ADina_1C`) must dedupe against existing
  `t.me` links; the dedupe key already lowercases.

## Acceptance criteria

- The normalizer maps both tgstat forms to `t.me` and ignores non-username cards,
  tag pages and regional subdomains; tests cover all three.
- The extractor reports 98 found, 2 skipped by the denylist, 14 appended, 82 updated.
- `channels.json` has **372** links, no `unclassified` group, and **96** channels whose
  `sources` include `https://tgstat.ru/tag/it-vacancies`.
- `evidence/removed-channels.json` has the 2 approved drops (or none, if vetoed) and
  remains duplicate-free.
- `evidence/channels_check.json`, `channels-by-role.json` and `channels-audit.md` are
  regenerated for 372 links; the audit hash matches.
- Every new channel has a role from the table and a preview; none is a dead link.
- Docs updated: classification manual (tgstat mapping), review manual (worked example),
  README §4, `evidence/README.md` counts/date, `docs/DONE.md` BL-1 note.
- `node --test "tests/*.test.mjs"` passes.

## Outcome (2026-12-13)

- Decision 1's `a[href]` selector was too broad: canonical tgstat pages also link to the site's
  own bots and channels in the footer, which the normalizer accepts as `t.me` links.
  `anchorSelector(source)` now scopes canonical tgstat hosts to `a[href*="/channel/"]` and keeps
  the `t.me` selectors for every other source.
- The tag page yielded 98 usernames: 2 denylisted, 14 new, 82 already listed. Of the 82, 65
  gained the source and 17 already had it.
- Plain-text `t.me` mentions are also suppressed on canonical tgstat hosts
  (`allowTextMentions`), so the "cards only" guarantee holds for both anchors and body text.
- A zero-link page is now skipped instead of merged: it cannot prune its channels. This
  corrects the risk assessment above at 18 base + 14 new channels with this sole source.
- `@WebWorkerr` was no longer on the tag page (its only source), but it is alive and the user
  chose to keep it in `general-it`. Final totals: **372 links**, **97** channels with the tgstat
  source, no `unclassified` group.
- Both education drops were already on `evidence/removed-channels.json` from the earlier BL-1
  review, so the denylist stays at **171** entries; nothing was appended.
- The full live check marked `@devjobs`, `@DevZoneGD` and `@forgamedev` `BROKEN` transiently;
  targeted rechecks and manual visits were `OK`, all 372 rows are `OK`, and the false-positive
  investigation is BL-8.
