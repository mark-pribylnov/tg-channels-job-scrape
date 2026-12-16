# Public Telegram groups via MTProto — design

**Date:** 2026-12-15
**Status:** approved 2026-12-15 by the user.
**Issue:** #31
**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\read-public-groups`
**Branch:** `feat/31-read-public-groups`
**Plan:** `docs/superpowers/plans/2026-12-15-public-groups-mtproto.md` (written after approval)

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Read only public groups addressed by a public username (`@name`, `t.me/name`); no invite-link groups | confirmed 2026-12-15 | user chose option 1 |
| Never join a group; reading uses the existing account session read-only | confirmed 2026-12-15 | user |
| Works without login: public groups are skipped with a clear reason; the rest of the batch continues | confirmed 2026-12-15 | user |
| Works after the existing QR/code login (`--login-qr` / `--login`); no new login flow or flag | confirmed 2026-12-15 | user |
| Public channels with an open web preview keep the `t.me/s` path; MTProto is not touched for them | confirmed 2026-12-15 (builder call, design approved) | — |
| Public broadcast channels without a preview stay unsupported; only megagroups are read | confirmed 2026-12-15 (builder call, design approved) | — |
| Group dumps use the same handle-based names and `t.me/<handle>/<id>` links as public channels | confirmed 2026-12-15 (builder call, design approved) | — |
| Without a session, every public handle with no web preview is skipped in `--list`/`--all` (exit 0), because a group cannot be distinguished from a dead/private name offline | confirmed 2026-12-15 (builder call, design approved) | — |
| Docs (`README.md`, `usage()`, contract tests) describe both modes: without login and after `--login-qr` | confirmed 2026-12-15 | user |

## Intent

`@front_end_jobs` is a public group with open vacancies: `t.me/front_end_jobs` shows
«3 655 members», not subscribers, and `t.me/s/front_end_jobs` has no posts. `start.mjs`
currently treats an empty web preview as a permanent error («Нет доступа: … нет открытого
веб-превью»), so the group is lost on every run.

The goal: when a public handle has no web preview, read its history through the user's
Telegram account over MTProto, without joining the group. The same command must still
work without a session, skipping such handles instead of failing the batch, and must use
the session saved by the existing `--login-qr` / `--login` path when it exists.

## Current state (2026-12-15, main @ 9d87bfc)

- `start.mjs` reads public handles only from `https://t.me/s/<handle>`; `parsePosts`
  yields no posts for a group and `scrapeChannel` throws `noPreviewMessage` on an empty
  first page (`start.mjs:1269`).
- MTProto already exists for invite-only channels: `scripts/telegram-client.mjs` wraps
  `teleproto`, `scripts/telegram-source.mjs` exposes `createInviteSource` with
  `messages.GetHistory` pagination, flood-wait retry and `mapMessages` into the exact
  post shape the preview produces.
- `runBatch` and `main` create the MTProto client lazily only when an invite reference is
  present; public references never connect. A dead session stops a batch.
- Group invites are rejected before joining: `inspectInvite` returns `group`,
  `resolveChannel` and `createInviteSource` throw «это группа — не вступаю».
- `noPreviewMessage` says such chats are only readable from an account and the script
  cannot do it.

## Goals

- A public group handle in a single-channel run, `--list`, `--all`, or `--role` reads
  end to end: all posts in the period, dates, views (when present), reactions, media
  kinds, links, hints, job flags, `--links`, checkpoints/resume, and the standard
  `results/` layout.
- Reading never changes the account: no join, no message send, no reaction.
- Public channels with a working preview behave exactly as today and never open an
  MTProto connection.
- Without keys or a session, the command still runs: public groups are skipped with a
  readable reason, other channels are processed, `--list`/`--all` exit 0 for such skips.
- After one `node start.mjs --login-qr` (or `--login`), the same command reads the public
  groups through the saved session.
- Documentation (`README.md`, `usage()` in `start.mjs`, contract tests) states both modes
  and all new reasons.

## Non-goals

- Closed/private groups, invite-link groups, joining groups.
- Public broadcast channels whose web preview is disabled (only megagroups get the new
  MTProto path).
- Reading basic group chats (`Chat`), users, or bots.
- Switching public channels with a working preview to MTProto.
- Downloading media files or tracking edits/deletes.
- New CLI flags, new login flows, new dependencies.

## Approaches considered

1. **Scrape `web.telegram.org` in a browser** — no public group preview exists there
   without login either, and the DOM approach was already rejected for invite channels.
2. **Public username via MTProto (`contacts.ResolveUsername` + `messages.GetHistory`),
   preview first, MTProto fallback only when the preview is empty** (chosen). Reuses the
   existing session and message mapping; no account changes; the cost is paid only by
   handles that currently fail.
3. **Dead/private detection before login** — impossible: without a session an empty
   preview cannot say whether the handle is a group, a private channel or a typo. The
   reason therefore names the possibility of a group and the login command.

## Design

### 1. Detection and dispatch

For a public handle (`ref.kind === 'public'`), the first page still comes from the web
preview. If it has posts, everything proceeds exactly as today.

If the first page has zero posts and there is no checkpoint, `scrapeChannel` asks the
caller-provided `publicGroupSource(handle)` factory:

- no session or no credentials → typed skip error (see §6), no network call to Telegram;
- session and credentials → lazily connect the shared MTProto client, call
  `contacts.ResolveUsername({ username: handle })`, and inspect the returned `chats`:
  - `Channel` with `megagroup === true` → public group: use the MTProto history source
    for this and all following pages;
  - `Channel` with `megagroup !== true` (broadcast channel, preview disabled) → readable
    error: this is a channel, not a group; preview is unavailable;
  - user/bot/no chat or `USERNAME_NOT_OCCUPIED`/`USERNAME_INVALID` → readable error:
    no such public group / name not found;
  - other errors go through `friendlyError` / redaction as today.
- A dead session (`сессия недействительна`) stays fatal for the whole batch, exactly as
  for invite channels.

The preview page and the MTProto group source never mix inside one run. The returned
posts are mapped by the existing `mapMessages`, so every downstream stage is unchanged.

### 2. MTProto wrapper additions

`scripts/telegram-client.mjs`:

- `resolvePublicGroup(client, handle)` calls `Api.contacts.ResolveUsername` and returns
  `{ id, accessHash, title }` only for a megagroup `Channel`; everything else becomes a
  documented readable error.
- `createClientApi(client)` exposes `resolvePublicGroup`.
- Existing `connect`, session path, redaction and flood-wait handling are reused; no
  session string, hash, phone or API hash can appear in output.

`scripts/telegram-source.mjs`:

- Extract the shared history-page helper (resolve once, `fetchHistory`, flood-wait
  retries up to 3, `mapMessages`, dedupe, cursor `min id`) and add
  `createPublicGroupSource({ api, handle, ... })`, which resolves the handle once and
  then produces the same `{ title, posts, nextBefore, end }` pages as the invite source.
- `createInviteSource` keeps its group refusal («это группа — не вступаю»): invite-path
  behaviour does not change.

### 3. Client lifecycle

- One MTProto client per run, created lazily at the first public group (or invite),
  reused across channels, always disconnected in `finally` in both single and batch
  paths.
- The 34-channel `--role frontend,junior` run opens the client only for the handles whose
  preview is empty; all other channels pay nothing.
- Without `TG_API_ID`/`TG_API_HASH` or without a session file, no client is created and
  no Telegram request is made.

### 4. Output, names, checkpoint/resume

- Output names stay handle-based: `results/front_end_jobs_<date>.md` for a single run,
  `results/<date_time>/front_end_jobs.md` for a batch. No `invite_<id>` naming.
- Post links are `https://t.me/<handle>/<postId>`, valid for public supergroups.
- The Markdown header keeps `# t.me/<handle> — <title>` and `# Ссылка:
  https://t.me/<handle>`, and adds `# Источник: публичная группа (MTProto)` so the reader
  knows where the data came from.
- `title` comes from the resolved chat; `description` stays empty (no web preview
  metadata).
- Checkpoint state records that the handle is read as a public group
  (`source: 'public-group'`). On resume, a checkpoint with that marker starts the group
  source immediately instead of fetching the empty preview again; a checkpoint without
  the marker keeps the preview path. Checkpoints are keyed by handle as today.
- If the session disappears between runs, resuming a group is skipped/errors with the
  login reason and the checkpoint stays on disk.

### 5. Existing modes

`--days`/`--since`, count/`all`, `--job-flags`, `--jobs-only`, `--links`, `--out`,
`--delay`, `--fresh` and Ctrl+C resume work through the same loop and checkpoint code as
invite channels. Empty periods print the existing «нет постов за …» line; a group with no
posts in the window is not an error.

### 6. Outcomes, reasons, exit codes

| Situation | Single channel | `--list` / `--all` |
|---|---|---|
| Public channel with preview | unchanged, no MTProto | unchanged |
| Public group, session + keys present | read via MTProto | read via MTProto |
| Public group, no session file | error with login hint, exit 1 | skipped (not a failure), exit 0 |
| Public group, session but no `TG_API_ID`/`TG_API_HASH` | error: existing `NO_CREDENTIALS` text, exit 1 | skipped, exit 0 |
| Name resolves to a broadcast channel (no preview) | error, exit 1 | failure for that channel, batch continues |
| Name not found / user / bot | error, exit 1 | failure for that channel, batch continues |
| Dead session (`AUTH_KEY_UNREGISTERED`) | error, exit 1 | fatal, batch stops with login hint |
| Flood wait retries exhausted | error, exit 1 | failure, batch continues |

Exact user-facing reason strings (pinned by tests and docs):

- Batch skip without session:
  `@<handle> — нет веб-превью; возможно, это публичная группа. Нужен вход: node start.mjs --login-qr (или --login), затем повторите запуск.`
- Single-channel error without session:
  `Нет доступа: у @<handle> нет веб-превью. Возможно, это публичная группа — войдите: node start.mjs --login-qr (или --login), затем повторите команду.`
- With a session, broadcast channel:
  `@<handle> — это публичный канал, а не группа; веб-превью у него нет — такой канал пока не читается.`
- With a session, name not found:
  `@<handle> — публичная группа с таким именем не найдена.`

The log line for a scraped group says the source plainly, e.g. `Канал: @front_end_jobs |
последние 30 дней (публичная группа, MTProto)`.

### 7. Documentation

- `README.md`: new subsection under «Закрытые каналы по ссылке-приглашению» (or a sibling
  «Публичные группы без веб-превью») that explains:
  - the same command runs without login: public groups without preview are skipped with
    a reason, other channels download;
  - one-time `node start.mjs --login-qr` (or `--login`) saves the session; the same
    command then reads public groups via MTProto without joining;
  - only public groups by username are supported; closed groups, invite-link groups and
    joining are not;
  - example commands:
    `node start.mjs --role frontend,junior --days 30 --jobs-only --no-service-check`
    (without login skips `@front_end_jobs`, downloads the rest) and
    `node start.mjs front_end_jobs --days 30 --jobs-only` (after login);
  - keys `TG_API_ID`/`TG_API_HASH`, session path and `TG_SESSION_PATH` as already
    documented.
- `usage()` in `start.mjs`: mention public groups in the public-channel description,
  add one example without login and one after `--login-qr`, add the skip reason.
- Troubleshooting table rows for the new reasons.
- `tests/batch-list.test.mjs`: contract tests pin the new usage/README lines.
- `docs/manuals/local-setup.ru.md` and `en/local-setup.md`: note that public groups use the
  same keys and session, no extra setup; keep WSL warning in mind (session lives on the
  Windows side unless `TG_SESSION_PATH` is pointed at it).

## Constraints

- No new dependency; Node 22 test runner.
- No account-mutating calls: `importChatInvite`, `joinChat`, sends — never on this path.
- No secrets in stdout/stderr/tests/results; all Telegram errors go through `redact` /
  `friendlyError`.
- Existing public-channel and invite-channel behaviour and tests stay green.
- Docs change in the same PR as the behavior (`AGENTS.md`).

## Risks

- **Telegram may refuse history without joining.** If `messages.GetHistory` on a public
  megagroup the account has not joined returns a permission error, map it to a readable
  reason and stop; do not auto-join. Confirm with the saved session on `@front_end_jobs`
  before closing the issue.
- **Intermittent flood waits on many groups.** Existing flood-wait retry and `--delay`
  apply; one group at a time.
- **Session path differences (Windows vs WSL).** The session is stored on the Windows
  side by default; docs point to `TG_SESSION_PATH` for other environments.
- **Checkpoint confusion between preview and MTProto runs.** The `source` marker in the
  checkpoint state prevents reading a group through the preview path on resume.

## Testing

- Unit `resolvePublicGroup`: megagroup `Channel` accepted; broadcast channel, user,
  empty result, `USERNAME_NOT_OCCUPIED` each produce the documented reason; errors are
  redacted.
- Unit `createPublicGroupSource`: resolves once, pages by `offsetId`, dedupes repeated
  boundary posts, retries flood wait up to 3 times, maps messages through `mapMessages`.
- Unit `scrapeChannel`: preview with posts never calls the public-group factory; empty
  preview with factory returns pages and marks the result/source; empty preview without
  session throws the typed skip/error; resume from a group checkpoint uses MTProto
  without fetching the preview.
- Unit `runBatch`: without session a no-preview public handle is added to `ignored`, not
  `failures`, exit code 0, other channels still scraped; dead session stops the batch at
  the first such handle; with a session it scrapes and counts it in `succeeded`.
- Single `main` path without session prints the documented error and exits 1.
- Contract tests for `usage()` / README strings.
- Manual (documented in the plan, not CI): with the saved session,
  `node start.mjs front_end_jobs --days 30 --jobs-only` produces the standard Markdown;
  without env keys/session, the batch command skips `@front_end_jobs` and completes.

## Acceptance criteria

- `node start.mjs front_end_jobs --days 30 --jobs-only` after `--login-qr` produces a
  normal `results/` dump with posts, `t.me/front_end_jobs/<id>` urls and the public-group
  source line; the account is not added to the group.
- The same batch command without login completes, skips `@front_end_jobs` with the
  documented reason, and exits 0.
- With login, `node start.mjs --role frontend,junior --days 30 --jobs-only
  --no-service-check` reads the public group and all readable frontend/junior channels.
- Public channels with preview and invite-only channels behave exactly as before.
- All new reasons are in README troubleshooting and `usage()`; contract tests pass.
- `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, `npm run verify:services`
  pass; no secrets in output; PR closes #31.
