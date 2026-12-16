# DONE — completed backlog features

Finished items from `BACKLOG.md`, moved here so the backlog lists only open work. Each item keeps
its `BL-*` id because the open items and the docs still refer to these ids.

An item belongs here when its acceptance criteria are met and the closure is recorded in the repo
(evidence files, tests, docs). The item is not deleted: its motivation, decisions and acceptance
criteria stay readable, so a later change can check what was actually promised.

Moved from `BACKLOG.md`: 2026-12-13.

**Frozen 2026-12-14.** New closed work is recorded in GitHub Issues and pull requests; this
file is the pre-migration archive. The pre-migration items BL-11…BL-17 are open and are
mapped to their issue numbers in [docs/issues.md](issues.md).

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
page but stays in `general-it` by user decision. Totals after that import: **372 links**, **97**
channels with the tgstat source, 5 non-job channels with a `keep` verdict. The live check's three
transient `BROKEN` rows were rechecked OK; the false-positive investigation is BL-8. The same
day's Junior Level drop (BL-2) then left **365 links** and **172** removed URLs; the tgstat source
stayed on **97** channels.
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

Twice in the BL-2 design session the agent invented a metaphor name and the user had to stop
and ask what it meant. The name did not exist anywhere in the project; it was made up on the
spot, and it cost a round trip to delete. The same risk exists in the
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
- `docs/comprehension-log.md` — the seven-column table from this item, seeded with the
  2026-12-13 invented-name event: an invented file name for invite links that cannot be read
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
  2026-12-13 invented-name event.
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

- BL-2 — the design session where the invented metaphor name appeared (2026-12-13).
- `AGENTS.md` § Style — the Russian user-facing docs rule this extends.
- `docs/manuals/` — the existing home for procedures; the skill stays out of them because it
  is invoked, not read.

---

## BL-2 — Scrape invite-only (private) channels with an MTProto user session

**Status:** done 2026-12-13. The MTProto reader is implemented and proven on the real account; Junior Level was dropped as Ukrainian, the rest read end to end (see Result).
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

### The 7 invites not read yet (measured 2026-12-13)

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

### Result

`node start.mjs --login-qr` saved a session without a phone code, and
`node start.mjs <invite> --days 7 --join` produced normal Markdown dumps for 5 of the 6
active invites not read yet (the sixth simply had no posts that week).
`+_4OZTSkAl3xhYTk6` (Junior Level) was dropped as Ukrainian and added to
`removed-channels.json`. The readable invites stay in `evidence/invites-not-read-yet.json`
(not returned to `channels.json`, so `--all` does not read them; run the invite URL
directly). An approval-gated join now reports «заявка отправлена, нужно одобрение
админа» instead of a raw error. Two wiring bugs found during the live run were fixed:
the raw client vs `createClientApi`, and `ChatInvitePeek` misclassified as a group.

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
- `docs/manuals/channel-classification.ru.md` § Ограничения при работе — invites are no longer rejected.
- BL-1 — more invite successors may appear as redirect stubs get resolved.

---

## BL-10 — Telegram does not deliver the login code for the MTProto session

**Status:** done 2026-12-13. Closed by `--login-qr`, which saved a session without a phone code; the invite run then proceeded (see BL-2).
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
  `docs/manuals/local-setup.ru.md`.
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
- Before `--login-qr`: without a session nothing else could run. QR login now sidesteps the
  phone code entirely.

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
- If in-app delivery stays broken: `node start.mjs --login-qr` — **implemented
  2026-12-13** as the fallback. It shows a QR to scan in an already signed-in Telegram app
  (Settings → Devices → Link Device), so no phone code is delivered at all. The manual-export
  fallback from the spec and a second account remain as further options.

### Acceptance criteria

- `node start.mjs --login` prints `Сессия сохранена: <path>` and the file is outside the
  repository.
- One unread invite is read with `--days 7 --join`, the dump compared field by field with a
  public channel dump, and the resume proven with `START_STOP_AFTER_PAGES`.
- BL-2 closes.

### Related

- BL-2 — the reader this blocks; plan Task 9 is the live proof.
- `docs/manuals/local-setup.ru.md` — the setup traps found while debugging this.
- `docs/superpowers/plans/2026-12-13-invite-channels-mtproto.md` — Task 9.

---

## BL-3 — Denylist for removed channels so the harvest does not bring them back

**Status:** done 2026-12-12; re-verified end to end 2026-12-13. Implemented as
`evidence/removed-channels.json` plus denylist support in `scripts/telegram-links.mjs`.
**Added:** 2026-12-12

### Motivation

The 31 dead links, the two unusable handles (`@DEJobs`, `@vmv31`) and the removed folder/redirect
stubs were deleted from `channels.json`. But the harvest is indiscriminate: `extract-telegram-links`
still sees those `t.me` links on the source pages and would add them again as `unclassified` on the
next run. The old `dead` group had been silently acting as a denylist; deleting it removed that
protection.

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
  2026-12-13 BL-1 review round added 7 more entries; the 2026-12-13 tgstat import added none
  (both education channels from that review, `@frontendInterview` and `@it_sobes`, were already
  listed); the same day's Junior Level drop (BL-2) added one. The file held **172 entries** on
  2026-12-13. The number is a snapshot, not a promise: every later removal appends one entry.
- `mergePages(entries, pages, { denylist })` skips denylisted harvested links and strips
  denylisted channels (with their `sources`) from an existing list.
- `extract-telegram-links.mjs` loads `evidence/removed-channels.json` by default (override with `--denylist FILE`)
  and prints how many links were filtered.
- Documented in `README.md`, `docs/manuals/channel-classification.ru.md` and `evidence/README.md`;
  5 new tests cover skipping, stripping, alias matching, the file format, and the no-provenance
  regression (`jobsdevby` used to be silently deleted because its `sources` array was empty).
- **Re-verified end to end 2026-12-13:** a headless harvest of a fixture page with 7 `t.me` links
  (3 denylisted, one written as a `telegram.me` alias and one an invite) filtered exactly 3; a
  denylisted channel injected into a copy of `channels.json` was stripped together with its
  `sources`; a new handle and a plain-text mention still landed in `unclassified`; no denylisted
  URL survived in the output. `tests/telegram-links.test.mjs` passed 28/28.

### Acceptance criteria

- Re-running `extract-telegram-links` against the old sources does not re-add any denylisted URL.
- The denylist survives a re-scan and is documented in `evidence/README.md` and
  `docs/manuals/channel-classification.ru.md`.
- Tests cover "harvested link on the denylist is skipped".
- `README.md`, `usage()` and the contract tests are updated if the user-visible list behavior changes.

---

## BL-4 — Split job posts from other posts inside mixed channels

**Status:** done 2026-12-13. Each post is scored as job / not job; the verdict is opt-in
(`--job-flags`, `--jobs-only`), the full text is never dropped, and no channel was removed.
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

### Result

- **Rules:** `scripts/job-filter.mjs`, version 2. Twenty-one signals with fixed weights; a post is
  a job when `job_score >= 5`, at least one strong signal matched, and no veto signal matched.
  Vetoes: `candidate_resume` and `policy_news` always; `case_study` and `service_ad` when the post
  is not a concrete vacancy. The full table, the veto list and the contextual softening for a real
  vacancy with a service ad in its footer are in `docs/manuals/job-filter.md`.
- **Output:** `--job-flags` adds `is_job`, `job_score` and `сигналы` to every card.
  `--jobs-only` adds those lines and writes two sections in the same file:
  `## Вакансии (N)` then `## Остальные посты (M)`. Every post stays in full. The single-channel
  and batch summaries print `Вакансии: X, остальные: Y`. Without flags the file and console
  output are unchanged.
- **Evidence:** `evidence/job-posts-labeled.json` stores 166 hand-labeled posts from the four
  marked channels: 52 `careerspace` (27 job / 25 other), 40 `habr_career` (16 / 24), 34 `devjobs`
  (19 / 15), 40 `DevZoneGD` (34 / 6) — **96 job / 70 other**. `node scripts/evaluate-job-filter.mjs`
  measured **precision 1.000, recall 1.000, F1 1.000** (TP 96, FP 0, FN 0, TN 70). This is an
  **in-sample** measurement: the rules were tuned on the same sample, so it proves the rule set
  explains these posts, not that it generalizes to every channel. The numbers, method and
  limitation are in `evidence/job-filter-evaluation.md`.
- **Dangerous cases checked:** a career-service ad that names vacancies and resumes stays `other`,
  including with a role-shaped headline, salary and «удалёнка»; a candidate resume («ищу работу»)
  stays `other` even with salary expectations and a reply contact; «Ищу в команду
  backend-разработчика» stays `job`; a case study and a news article about resumes stay `other`;
  a digest of vacancies stays `job`; a real vacancy with a service-ad footer stays `job`.
- **Live check 2026-12-13:** 15 newest posts of `@careerspace` scored 9 job / 6 other; the
  `--jobs-only` file had both sections and all 15 full texts.
- **Docs and tests:** `README.md`, `usage()`, `tests/batch-list.test.mjs`,
  `tests/job-filter.test.mjs` and `docs/manuals/job-filter.md` were updated in the same change.
  The manual-docs test fails if a signal id or the threshold is missing from the manual.
- **Step 6 not done on purpose:** channel-level `type` was not changed. The post filter is the
  smaller, reversible step; a later review can type high-job-share channels `mixed` when the
  evidence supports it.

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

---

## BL-5 — Find places to POST a resume (channels, chats, bots), not read vacancies

**Status:** done 2026-12-13. `POST-CV-HERE.md` now holds 11 checked places in five sections,
9 candidates and one paused place (`@digitalcv`); `tests/post-cv.test.mjs` pins the fields.
**Added:** 2026-12-12

### Motivation

This project is built around reading vacancies. The opposite use case matters too: publishing your
CV where recruiters and companies look. It started with `POST-CV-HERE.md`, which listed
`@digitalcv` and the GeekLink bot `@it_jobs_resumes_bot`. There was no systematic list, and the
user explicitly wanted to remember to build one — possibly its own project later.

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

### Result

The first pass produced 11 checked places: 3 channels (`@DevJobs_Resume`,
`@GameDev_and_Tech_resume`, `@youritjob`), 0 chats (a group's posts are not visible in the public
preview, so none could be proven), 3 bots (`@it_jobs_resumes_bot`, `@gamedevHR_bot`,
`@MPdesigns_bot`), 3 platforms (hh.ru, Хабр Карьера, getmatch) and 2 services (Sofi, Runello).
Nine places stay in **Кандидаты** as «не проверено» with the date of the attempt, and one place is
**paused**.

The checks that changed the list: `@digitalcv` moved to **Приостановленные** (last post 2026-02-10
says the channel is on pause and no fresh resumes appeared after it); `@uiux_jobs` no longer offers
resumes in its current bio («вакансии и аналитика»), so it moved to candidates;
`@DevJobs_Resume` and `@GameDev_and_Tech_resume` were added as checked channels; the GeekLink
pricing and moderation were recorded from `https://t.me/geeklink_ru/583` (100 ⭐ general/level,
300 ⭐ niche, up to 24 h, stars refunded if rejected).

`tests/post-cv.test.mjs` checks the text's structure, not the internet: every checked entry has the
eight labelled lines and a `Проверено` date, every candidate says «не проверено», every paused
entry states `Закрыто` and `Причина`, and the file still says these places do not go into
`channels.json`.

### Acceptance criteria

- Every entry states how to submit, price, moderation and a `checked` date.
- Closed or dead entries are flagged or removed, never left silently.
- `README.md` links `POST-CV-HERE.md`.
- No vacancy scraping is added to this track; it stays a publishing directory.

### Related

- `POST-CV-HERE.md` — the directory.
- `tests/post-cv.test.mjs` — the structure contract.
- `docs/superpowers/specs/2026-12-13-post-cv-here-design.md` and
  `docs/superpowers/plans/2026-12-13-post-cv-here.md` — the design and the plan.
- https://t.me/digitalcv/11 — submission rules for `@digitalcv` (paused).
- https://t.me/geeklink_ru/583 — GeekLink bot submission flow and pricing.

---

## BL-6 — Follow external links inside digest posts and fetch the vacancy text

**Status:** done 2026-12-13. Shipped as the opt-in `--links` flag: the outbound vacancy
links of a post are followed once, the pages are cached under `.cache/post-links/`, and the
cleaned text is appended to the same post card. Without the flag the dump is unchanged.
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

### Result

Decisions, all confirmed in the design spec
(`docs/superpowers/specs/2026-12-13-post-link-expansion-design.md`):

- **Opt-in flag, not a separate script.** `node start.mjs <канал> 100 --links` and
  `node start.mjs --list channels.json 100 --links` enrich the cards in place;
  `--links-fresh` ignores the cache and requires `--links`. Without the flag `parseArgs`,
  `buildMarkdown` and every result file are unchanged.
- **Whitelist plus a job-signal score.** Known boards and ATS are followed by host + path
  (`hh.ru/vacancy/<id>`, `h.careers/job/<id>`, Lever, Greenhouse, Ashby, Workable, SmartRecruiters,
  Teamtailor, Recruitee, LinkedIn `/jobs/view/`, Indeed, Glassdoor, youngjunior, budu.jobs,
  getmatch, geekjob, rabota/zarplata, superjob). An unknown host is followed only at score ≥ 3
  (+2 path, +1 host, +1 anchor, +1 post text). `t.me`, shorteners, social profiles and board
  index/search pages are skipped. There is no per-post link limit: a big digest
  simply takes longer, one request at a time.
- **Same card, not a sidecar.** One section `Ссылки-вакансии` after the post text: title, original
  and final URL, company, city, cleaned page text; failed links are shown with their reason.
- **One hop, no crawler, no login walls.** A fetched page is never rescanned; 403/404, non-HTML and
  timeouts are recorded as values, never thrown, and never change the exit code.
- **Cache.** One JSON file per canonical URL under `.cache/post-links/` (git-ignored), success or
  failure; a re-run touches no network, `--links-fresh` rewrites the entry.
- **Text extraction.** JSON-LD `JobPosting` first (covers h.careers and hh.ru), then
  `main`/`article`/`body` with nav, header, footer and scripts removed; capped at 20 000 characters
  with `[…обрезано: показаны первые 20000 символов]`.

Code and docs: `scripts/post-links.mjs`, `start.mjs` (`--links`, `--links-fresh`, the card
section, the per-channel summary), `docs/manuals/post-links.ru.md`, `README.md` §4, §6, §8, §9, §10,
`usage()`. Tests: `tests/post-links.test.mjs` (18 tests, including the stored `@hcareers_jobs`
digest fixture and the two real job pages) and the `--links` contract tests in
`tests/batch-list.test.mjs`.

**Precision was not measured.** BL-6 does not require it; the selection rules were checked against
the real `@hcareers_jobs` digest (4 concrete vacancies selected, `/search` and `/jobs` skipped) and
the unit tests, not against a labelled sample of many channels.

### Acceptance criteria

- **Met.** Opt-in: default scraping output is unchanged; link expansion is the explicit `--links`
  flag, and `buildMarkdown` renders no section without it (test
  `buildMarkdown adds the section only when links is on`).
- **Met.** Deterministic post → links → fetched text mapping, cached so a re-run does not
  re-download (`the first run downloads and the second run is served from cache`; the canonical
  URL is the cache key).
- **Met.** Every failed link is reported with a reason and the run continues
  (`a failed link is reported with a reason and does not stop the others`, `a non-HTML response is
  recorded, not extracted`, `a cached failure is reported again without a retry`).
- **Met.** The `@hcareers_jobs` digest is covered by a fixture and tests
  (`tests/fixtures/hcareers_jobs.html`, `the @hcareers_jobs digest selects only concrete vacancy
  links`, `parsePosts keeps the anchor text next to every link`).
- **Met.** `README.md`, `usage()` in `start.mjs` and the usage/README contract tests are updated in
  the same change (see `AGENTS.md`): `tests/batch-list.test.mjs` pins `--links`, `--links-fresh`,
  `.cache/post-links`, `до 20 000 символов` and `один переход`.

### Related

- `start.mjs:413` — `links` is already extracted for every post.
- BL-1 — `@hcareers_jobs` was kept as `service` on the strength of these digest posts.
- BL-4 — post-level job filtering decides which posts are worth expanding.
- `@refer_me_it` — keeps full vacancy text in the post, so it does not need this.
- Spec: `docs/superpowers/specs/2026-12-13-post-link-expansion-design.md`.
- Plan: `docs/superpowers/plans/2026-12-13-post-link-expansion.md`.
- Manual: `docs/manuals/post-links.ru.md`.

---

## BL-8 — Live check false positives: batch `BROKEN` vs. transient Telegram `Contact` page

**Status:** done 2026-12-13. A Contact page is no longer a verdict: `t.me/s/<handle>` confirms the
channel, every `BROKEN`/`UNVERIFIED` row is rechecked at the end of the batch, and the new
`UNVERIFIED` status covers the cases where Telegram gave no usable answer. The 2026-12-13 full
batch: **365 links, 365 OK, 0 BROKEN, 0 UNVERIFIED**; `tests/check-channels.test.mjs` (20 tests)
pins the rule on stored HTML fixtures.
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
`docs/manuals/channel-review.ru.md` and `docs/manuals/channel-classification.ru.md`; this item makes the checker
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

### Result

The rule lives in `scripts/check-channels-core.mjs` (parsing and decisions, no network) and
`scripts/check-channels.mjs` (the only file that touches the network, `channels.json` and the
evidence file). A profile that answers with the generic `Telegram: Contact @…` page is no longer
a verdict:

- the public feed `t.me/s/<handle>` is the second signal: `tgme_channel_info` or a
  `… – Telegram` title means the channel exists — `OK` with reason
  `public (contact page, preview confirms)`; a Contact page on the feed means the username is
  missing;
- after the whole batch, every `BROKEN` and `UNVERIFIED` row is checked again — 5 s pause before
  the first recheck, 1 s between rows. A row that turns into View is
  `OK` / `public (contact page, recheck confirms)`, and the second verdict is recorded in
  `recheck`;
- a username is `BROKEN` / `username does not exist` when the profile and the feed both say
  Contact in the round that produced the final verdict (the first pass or the recheck) and the
  recheck does not contradict it. Invites and folders keep their old rules;
- `UNVERIFIED` is the new third status: `unverified-contact` (Contact page, no clear answer from
  the feed and the recheck), `fetch failed: …` (the profile never loaded after the retries),
  `http <status>` and `unexpected page` (a redirect to `telegram.org`, or a public page that is
  neither View nor Contact). `npm run verify` warns on such a row instead of failing, and
  `classify-channels.mjs` and `audit-channels.mjs` still read only `BROKEN`, so `UNVERIFIED` never
  lands in the `dead` group;
- `--url` refuses to run without `--out`, so a targeted recheck cannot overwrite the shared
  `evidence/channels_check.json` with one row.

`tests/check-channels.test.mjs` pins the rule on stored HTML fixtures in
`tests/fixtures/check-pages/`: `view.html` and `view-no-count.html` (a View page with and without
a count), `contact.html` and `contact-tilde.html` (a real Contact page, including the
`og:title` = `~` shape), `preview.html` and `preview-empty.html` (a public feed with posts and a
zero-post preview), `telegram-org.html` (the unexpected redirect), `invite.html` and
`folder.html` (the unchanged rules). A fake `getPage` covers the fetch-error recovery: a first
failed request followed by a View page ends `OK`, not as a confirmed contact.

The 2026-12-13 full batch: **365 links, 365 OK, 0 BROKEN, 0 UNVERIFIED**, every row
`reason: "public"`. No profile returned a Contact page in that run (no row has `contact_check`),
so nothing needed a recheck and the new path was exercised by the fixtures, not by the live run.
The five false `BROKEN` rows that started this item (`@devjobs`, `@DevZoneGD`, `@forgamedev`,
`@GameDev_and_Tech_vacancy`, `@gamedev_unity_unreal_engine_jobs`) all returned `OK` / `public`.

Docs updated in the same change: `README.md` (the `channels_check.json` row and
`check-channels-core.mjs`), `evidence/README.md` (status vocabulary, rechecks, the counts
check), `docs/manuals/channel-classification.ru.md` and `docs/manuals/channel-review.ru.md` (what to do
with `BROKEN` and `UNVERIFIED`), plus the usage/README contract assertions in
`tests/batch-list.test.mjs`.

### Required behavior before the fix

- Never remove a pre-existing channel on one `BROKEN` row. Recheck with
  `node scripts/check-channels.mjs --url <url> --out <tmp>`, open the link, and present it
  to the user before removal (BL-1 human gate). The script now refuses `--url` without
  `--out` and writes nothing.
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

### Related

- `scripts/check-channels-core.mjs`, `scripts/check-channels.mjs` — the rule and its I/O shell.
- `tests/check-channels.test.mjs`, `tests/fixtures/check-pages/` — the classification contract.
- `tests/verify-channels.test.mjs` — `verify` warns on `UNVERIFIED` and still fails on `BROKEN`.
- `docs/superpowers/specs/2026-12-13-live-check-contact-design.md` and
  `docs/superpowers/plans/2026-12-13-live-check-contact.md` — the design and the plan.

## BL-7 — Collect useful job-search services (websites and bots) advertised by channels

**Status:** done 2026-12-13. `SERVICES.md`, the registry, the automatic check and the pre-run gate are live; precision measured on a 40-row human sample.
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

### Result

`SERVICES.md` is generated from `data/services.json`: 16 services are `verified` (the nine
seed entries, six from the reviewed sample, and `@Resume_help_bot`), 34 are `rejected` with a
reason, and 246 are still `candidates`. `npm run verify:services` checks the schema, the
denylist and that the file is current.

The review measured precision on 40 rows: **6 useful (15%)**. All six came from channel bios;
none of the 18 post-derived rows was useful. That result changed the rule set in the same
branch: a link inside a post that `scripts/job-filter.mjs` calls a vacancy is no longer a
candidate, deep job/application/article pages are excluded, and rejected hosts and bots go to
`evidence/removed-services.json`, which the miner skips. A second mining run produced 273
candidates instead of 533; 246 are waiting after the reviewed rows became rejected.

Automatic freshness works as specified: `scripts/check-services.mjs` checks entries every 30
days, updates `autoChecked`, needs two 404/410/451 failures at least 24 h apart to mark
`dead`, and never kills an entry on a network error. A verified entry older than 180 days
appears in the pre-run card, the end banner and `SERVICES-TO-CHECK.md`;
`node scripts/mark-service.mjs <id> --ok` answers, `--no-service-check` turns the gate off
for unattended runs. Bots are checked through their `t.me` card, never by messaging them.

Known gaps are tracked: BL-12 (a bot card does not prove the bot answers), BL-13 (a linked
channel's posting rhythm and a service's role are not checked), BL-14 (language and education
filter before the human gate). Pinned messages remain a manual `pinned (manual)` source.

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