# DONE — completed backlog features

Finished items from `BACKLOG.md`, moved here so the backlog lists only open work. Each item keeps
its `BL-*` id because the open items and the docs still refer to these ids.

An item belongs here when its acceptance criteria are met and the closure is recorded in the repo
(evidence files, tests, docs). The item is not deleted: its motivation, decisions and acceptance
criteria stay readable, so a later change can check what was actually promised.

Moved from `BACKLOG.md`: 2026-12-13.

---

## BL-1 — SORT THE CHANNELS: keep only channels that actually post jobs

**Status:** done 2026-12-13. Two review rounds covered every candidate; nothing is pending. Final
state: **358 links**, 4 non-job (`service`) channels kept with an explicit `keep` verdict in
`evidence/kept-channels.json`, **171** removed URLs in `evidence/removed-channels.json`. The review
list files (`evidence/channels-drop-candidates.*`) were deleted after closure;
`scripts/generate-drop-list.mjs` can rebuild them on demand (pre-filling the `keep` verdicts from
`kept-channels.json`), and they are git-ignored.
**Added:** 2026-12-12

**Post-closure tgstat import (2026-12-13):** 14 channels from
`https://tgstat.ru/tag/it-vacancies` were added to their roles (`general-it` 3, `backend` 2,
`devops` 1, `qa` 1, `business-analysis` 1, `product` 2, `onec-bitrix` 2, `other` 2). The scan
matched 82 already-listed channels (65 gained the source, 17 already had it) and found 14 new
ones; the 2 education channels (`@frontendInterview`, `@it_sobes`) were already on the denylist,
so `removed-channels.json` still holds **171** entries. `@WebWorkerr` is no longer on the tag
page but stays in `general-it` by user decision. Current totals: **372 links**, **97** channels
with the tgstat source, 5 non-job channels with a `keep` verdict. The live check's three
transient `BROKEN` rows were rechecked OK; the false-positive investigation is BL-8.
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
- Mixed job/non-job channels that must be kept (e.g. `@careerspace`) need post-level sorting -
  see BL-4.

---

## BL-9 — Learn from every "I don't understand": a skill that logs jargon, not a lecture

**Status:** done 2026-12-13. Implemented as the `explain-plainly` skill plus a one-row-per-event
log; nothing loads until the user says they did not understand.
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

### Result

- `.opencode/skills/explain-plainly/SKILL.md` — 40 lines. Its description fires only on an
  explicit misunderstanding («не понял», «не понимаю», «что это?», «это что значит»,
  «переведи», "what is …?") and says not to fire on every technical term. The skill answers
  plainly, redoes the work with the clearer wording, appends one row, and reads only the last
  few rows of the log.
- `docs/comprehension-log.md` — the seven-column table from this item, seeded with
  «parked-invites» (2026-12-13): an invented file name for invite links that cannot be read
  yet but must not be lost; the replacement is `evidence/invites-not-read-yet.json`, and the
  lesson is «name a file after what it does, not after a metaphor».
- `AGENTS.md` § Style — the Russian-docs rule now also settles English terms, plus three new
  bullets (net +4 lines), ending in a pointer to the skill; the log format stays in the skill,
  not in AGENTS.md. The log is never loaded automatically.
- `tests/comprehension-log.test.mjs` — 5 tests pin the contract: the skill exists and is
  ≤ 60 lines, the description carries every explicit trigger plus the "only" guard, AGENTS.md
  names the skill, the log parses as dated 7-cell rows, the seed event is present, and rows
  carry no invite tokens or phone numbers.
- `README.md` § 10 gained a row for the log. No CLI, output format or `usage()` change, so no
  README/usage contract test changed.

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
