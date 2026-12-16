# Invite-only channels via MTProto — design

**Date:** 2026-12-13
**Status:** approved 2026-12-13 by the user. The implementation plan is
`docs/superpowers/plans/2026-12-13-invite-channels-mtproto.md`.
**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\invite-channels-mtproto`
**Branch:** `feature/invite-channels-mtproto`
**Plan:** `docs/superpowers/plans/2026-12-13-invite-channels-mtproto.md` (to be written after approval)

## Decisions and gates

| Decision | Status | Gate |
|---|---|---|
| Read invites with an MTProto user client (`teleproto`), not the browser | confirmed 2026-12-13 | — |
| Public channels keep the `t.me/s` preview path | confirmed | — |
| New dependency `teleproto@1.237.0` (maintained GramJS fork), pinned | confirmed 2026-12-13 | — |
| Session file lives outside the repo, path override by env | confirmed 2026-12-13 | — |
| Joining an invite is opt-in (`--join`) | confirmed 2026-12-13 | — |
| `--list` reads invites automatically when a session exists | confirmed 2026-12-13 | — |
| Remove the 7 invite URLs from `channels.json`, record them in BL-2 | approved 2026-12-13 | — |
| Do not denylist those 7 URLs (not read yet, not rejected) | confirmed 2026-12-13 | — |
| Output links use `t.me/c/<channelId>`, never the invite hash | confirmed 2026-12-13 (builder call) | — |
| GramJS-compatible client is a normal dependency; `npm install` is expected | confirmed 2026-12-13 | — |
| An invite not read yet and without a session is skipped (exit 0), not a failure | confirmed 2026-12-13 (builder call) | — |
| Group/chat invites are refused before joining | approved 2026-12-13 | — |
| Group and pending invite links live in `evidence/invites-not-read-yet.json` | approved 2026-12-13 | — |
| MTProto package: GramJS (`telegram`) or the maintained fork `teleproto` | confirmed 2026-12-13 by the user: `teleproto@1.237.0` | — |

## Intent

`channels.json` holds 7 invite-only channels (`t.me/+…`, `telegram.me/+…`,
`t.me/joinchat/…`) — all live, all job channels, ≈137k subscribers together, including
«Junior Level» (46k), «Вакансии айти IT» (27k) and «SEO HR» (25k). The runtime cannot read
one message from any of them:

- `t.me/s/<handle>` does not exist for a channel without a public username;
- the invite page shows only title, description and member count (`hasPosts: false`,
  verified 2026-12-13 on all 7);
- `start.mjs` turns `t.me/+hash` into the error «Не похоже на имя канала» and turns
  `t.me/joinchat/hash` into the channel name `joinchat`, then downloads a bogus channel.

The goal: an invite URL in the list is scraped end to end, producing exactly the same
result folders, per-post Markdown, hints, checkpoint/resume and period semantics as a
public channel.

## Current state (2026-12-13, main @ 69cf65f)

- `start.mjs:927` — the only data source is `https://t.me/s/${channel}`; `scrapeChannel`
  loops pages by the `data-before` cursor and stores `{id, iso, text, views, reactions,
  media, links}`.
- `start.mjs:403` — `parsePosts` builds those fields from preview HTML; `decorate()` adds
  the hint block; `buildMarkdown` renders it.
- `start.mjs:123` — `normalizeChannel` accepts `@name`, `name`, `t.me/name`, `t.me/s/name`
  and reduces anything after a second slash, which is what mangles `joinchat`.
- `start.mjs:193-219` — `readChannelList` rejects non-username entries as failures and
  continues the batch.
- `checkpointPaths` keys results and progress by the channel name, so an invite needs a
  stable, filesystem-safe key.
- `usage()` and README both promise public previews only, and `AGENTS.md` requires the
  docs to change in the same commit as the behavior.
- `playwright-core` is the only dependency; no MTProto library is installed.

## Goals

- Read an invite-only channel end to end: posts, dates, views, reactions, media kinds,
  links, hints, then the same Markdown and the same `results/` layout.
- Keep every existing guarantee: `--days` / `--since` / `[сколько]` / `all`, resume after
  Ctrl+C, one channel at a time, a failing channel never stops the batch.
- Make the 7 waiting channels work again the moment the session exists, with no edit to
  `channels.json`.
- Never expose credentials, session data or API hashes in output, logs or evidence.
- Report every unreadable invite with a reason (not a member, expired, admin approval
  pending, flood wait) and keep going.

## Non-goals

- Switching public channels to MTProto. It becomes cheap later; it is not this change.
- Groups and chats. The runtime reads channels; a group invite is reported as
  unsupported rather than half-read.
- Downloading media files. The `media` field stays a list of kinds, as today.
- Pinned messages (BL-7), post-level job filtering (BL-4), following outbound vacancy
  links (BL-6).
- Parallel scraping of several channels or several sessions.
- Edits and deletions of already-downloaded posts — the preview path does not track them
  either.

## Approaches considered

1. **Playwright + `web.telegram.org`** (the old BL-2 idea). No API credentials, QR login,
   `storageState`. Rejected: the message list is a virtualized DOM, dates come from
   rendered text, deep history is the weakest part, and selectors break on every web
   client update. It reads a UI, not a protocol.
2. **MTProto user client, GramJS** (chosen). `api_id`/`api_hash` from `my.telegram.org`,
   one login per account, `messages.getHistory` gives structured messages with ids,
   unix dates, views and reactions. Flood control is explicit. Pure JS, no native build.
3. **Manual export from Telegram Desktop + importer.** Zero automation risk, but not
   repeatable for 358 channels and needs a human every refresh. Kept as a fallback for
   whoever will not create an API app.

TDLib was rejected as a native build with its own update loop; `@mtproto/core` was
rejected as too low-level — both would cost more than GramJS for the same result.

## Decisions

### 1. One source abstraction, two implementations

`scrapeChannel` keeps its loop, checkpoint, window handling and summary. Only the
"give me the next page of posts plus the channel title" step becomes pluggable:

```js
// existing
const page = await previewSource({ channel, before });
// new
const page = await inviteSource({ invite, before, session, join });
// both -> { title, posts: [{id, iso, text, views, reactions, media, links}], nextBefore, end }
```

Everything downstream (`decorate`, `buildMarkdown`, `organizeChannelResults`,
`printBatchSummary`, empty-period reporting) is untouched. This is the only way to
satisfy "same output as a public channel" without forking the contract.

A channel reference becomes `{ kind: 'public', handle }` or
`{ kind: 'invite', hash, url }`. `parseArgs` and `readChannelList` produce it; the scrape
step dispatches on `kind`.

### 2. Dependency and credentials

- `npm i teleproto@<pinned>` (the maintained GramJS fork; `telegram`/GramJS itself is
  archived on npm since 2026-07-14). One module, `scripts/telegram-client.mjs`, wraps it;
  `start.mjs` imports it normally. No dynamic-import gymnastics: `npm install` becomes a
  documented, ordinary first step, and the README line claiming the project has no
  dependencies is removed. The library stays behind the wrapper, so it is replaceable.
- Credentials come from `TG_API_ID` and `TG_API_HASH`. No credential file in the repo;
  the harness's git-ignored `.opencode/opencode.json` is not read by the CLI.
- If credentials are missing when an invite is actually encountered, the reason is
  concrete: «нет TG_API_ID/TG_API_HASH — см. README, раздел про закрытые каналы».

### 3. Session

- `node start.mjs --login` runs the one-time interactive wizard: phone, code, 2FA
  password if enabled. It prints the session path and nothing else secret.
- Default path: `%LOCALAPPDATA%\auto-job-search\telegram.session`, override with
  `TG_SESSION_PATH`. **Outside the repository by construction**, so no `.gitignore` rule
  is the only line of defense.
- Stored as a GramJS `StringSession`; a test asserts the default path is outside the repo
  and that the CLI never prints the session or the hash (a log-capture test on failure
  paths).
- `--login` is the only command that prompts; every other run stays non-interactive.

### 4. Joining is opt-in, reading is automatic

- Reading an invite requires membership. If the account is not a member and `--join` is
  absent, the channel fails with «не участник — добавьте --join или вступите вручную»
  and the batch continues.
- `--join` imports the invite (`messages.importChatInvite`). Outcomes:
  - joined → read immediately;
  - `INVITE_REQUEST_SENT` → reported as «заявка отправлена, нужно одобрение админа»,
    channel skipped, next run reads it if approved;
  - `INVITE_HASH_EXPIRED` / `INVITE_HASH_INVALID` → dead invite reason, no retry;
  - `USERS_TOO_MUCH` / `CHANNELS_TOO_MUCH` → account limit reason.
- `--list` uses the session automatically for invite entries when it exists. Reading is
  read-only and changes nothing about the account, so this is not gated behind a flag;
  joining still is. Without a session, an invite entry fails with
  «нет сессии — node start.mjs --login» instead of today's «Не похоже на имя канала».

### 5. Message → post mapping

| Post field | MTProto source |
|---|---|
| `id` | `message.id` |
| `iso` | `new Date(message.date * 1000).toISOString()` |
| `text` | `message.message` (already plain text) |
| `views` | `message.views` (channels only), empty string when absent |
| `reactions` | sum of `message.reactions.results[].count` per `reaction` |
| `media` | `photo`, `video`, `document`, `voice`, `audio`, `sticker`, `poll`, `location` — mapped from `MessageMedia*`, web-page previews ignored |
| `links` | `MessageEntityUrl` + `MessageEntityTextUrl` + bare URLs in text, normalized, filtered by `^(https?:\|tg:)` as today |

Deliberate drops to stay compatible: forwards, reply context, edit dates, service
messages (preview never shows them), album grouping (`grouped_id`; each message stays its
own post, as the preview does).

### 6. Identity, checkpoints, output paths

- Resolve the invite once, then key everything on the **channel id**, never on the invite
  hash: folder and file name `invite_<channelId>` (e.g. `invite_1234567890`), checkpoint
  key the same. The hash is an access token; it must not end up in `results/`, in a file
  name or in the Markdown header.
- `buildMarkdown` for an invite writes `# <Title>` (no `t.me/<handle>` line, there is no
  handle), `# Источник: закрытый канал (MTProto)` and `# Ссылка: t.me/c/<channelId>`
  instead of `https://t.me/<channel>`.
- `decorate` for an invite writes `url: https://t.me/c/<channelId>/<postId>`. That link
  opens for a member and resolves to nothing for everyone else: clickable, not a token.
- `nextBefore` holds the oldest message id fetched; resume sends it as `offsetId`. The
  existing stop conditions (`seen.size >= limit`, empty page, no cursor) work unchanged.
- The channel title in `buildMarkdown` comes from the chat object, not `og:title`.
- A small resolved-invite cache lives **next to the session**, outside the repo:
  `{ "<inviteHash>": { id, accessHash, title, resolvedAt } }`. It is the fallback when
  the invite itself was revoked but the account is still a member, and it is what makes
  `invite_<channelId>` stable across runs. Same trust boundary as the session; never
  printed.
- Without a session nothing can be resolved, so nothing is created: the entry is skipped
  with «нет сессии — node start.mjs --login» and the raw URL appears only in that
  one-line reason (it is the entry from the user's own file).

### 7. Flood control

- One call at a time, one channel at a time.
- `FLOOD_WAIT_X` → sleep X seconds and retry the same call, at most 3 times, then a
  readable reason «Telegram просит подождать N с».
- `--delay` keeps gating the gap between pages.
- `AUTH_KEY_UNREGISTERED` (session dead) is fatal for the whole run with «сессия
  недействительна — выполните node start.mjs --login»: every further channel would fail
  the same way, so the batch stops instead of burning the account's limits.

### 8. Outcomes and exit codes

| Situation | Single channel | `--list` / `--all` |
|---|---|---|
| No session file | error, exit 1 | skipped: «нет сессии — --login», exit 0 |
| `TG_API_ID` / `TG_API_HASH` missing | error, exit 1 | skipped, exit 0 |
| Not a member, no `--join` | error, exit 1 | failure for that channel, batch continues |
| Join request sent, admin approval pending | report, exit 0 | skipped, batch continues |
| `INVITE_HASH_EXPIRED` / `INVITE_HASH_INVALID` | error, exit 1 | failure, batch continues |
| Account limits (`USERS_TOO_MUCH`, `CHANNELS_TOO_MUCH`) | error, exit 1 | failure, batch continues |
| Group/chat invite (not a channel) | error, exit 1 | failure, batch continues |
| `FLOOD_WAIT` retries exhausted | error, exit 1 | failure, batch continues |
| `AUTH_KEY_UNREGISTERED` | error, exit 1 | fatal, run stops |

Waiting invites therefore never make a default `--all` exit 1 — the list only reports
them as skipped with the reason. That is a deliberate change from today, where the same
7 entries already make `--all` exit 1.

### 9. Groups, chats and hidden history

- `messages.checkChatInvite` runs before anything else. It returns one of `ChatInvite`
  (a non-member invite with `channel`/`broadcast`/`megagroup` flags), `ChatInvitePeek`
  (a non-member "peek" that carries the real `chat` object) or `ChatInviteAlready`
  (already a member; also carries `chat`). The kind is taken from those flags or from
  `chat`: a broadcast `Channel` (`megagroup !== true`) is readable; a megagroup or basic
  `Chat` is refused with «это группа — не вступаю» — before `importChatInvite`, so the
  account is never added to something the runtime cannot read.
- `all` and `--days` mean **all history the account can see**, not all history that ever
  existed. `channels.getFullChannel` reports `hidden_prehistory`; when true, the run
  prints one line «история до вступления скрыта — доступно с <дата>» and the Markdown
  header says the same. No claim of full coverage is made in docs or tests.
- If `--days N` finds nothing right after joining because of hidden pre-history, that is
  the existing «нет постов за период» status, not an error.

### 10. Invites not read yet: never lose a link, never join a group (approved)

One small file, `evidence/invites-not-read-yet.json`, tracked by git, for every invite we
cannot read yet but must not lose. It is **not a denylist**: the harvest may add the same
channel invite to `channels.json` again, and that is fine.

```json
{
  "why": "Invite links that are not scraped today but must not be lost.",
  "invites": [
    {
      "url": "https://t.me/+pK3bY69vzClkZDdi",
      "kind": "channel",
      "title": "Замечания и правки: вакансии в Digital, SMM и IT",
      "subscribers": 18682,
      "checkedAt": "2026-12-13",
      "reason": "reader is BL-2",
      "note": "читается, как только появится сессия"
    }
  ]
}
```

- `kind: "channel"` — wanted. Read when a session exists; skipped with «нет сессии» when
  not. This is where the 7 leave `channels.json` to.
- `kind: "group"` — never joined, never read. `--join` refuses it before
  `importChatInvite`, and `readChannelList` skips such an entry with «группа — отложено»
  instead of reporting a failure, so a group link can sit in `channels.json` without
  noise. Today's 7 are all channels; new group invites land here as they are found.
- The run never writes this file. When it meets an unknown group invite it prints
  «это группа — добавьте ссылку в evidence/invites-not-read-yet.json»; the file stays
  hand-maintained and reviewed, like the denylist.
- The three private invites already removed in BL-1 stay in `removed-channels.json`; they
  are preserved there and are not duplicated here. If groups ever become readable, moving
  them is a small, explicit follow-up.
- `scripts/verify-channels.mjs` validates the file: telegram link, `kind` is `channel` or
  `group`, no duplicates, not present in `removed-channels.json`; a `group` entry must not
  be in `channels.json`.
- The 7 rows are also written into BL-2 as a human-readable table, as agreed; the file is
  the machine source of truth.
- **No denylist entries** for any of them: not read yet, not rejected.
- Regenerate evidence counts for the new link total (`channels-by-role.json` and the audit
  hash must match the reduced `channels.json`, or `npm run verify` fails) and update
  `evidence/README.md`.
- Note the ordering hazard: `feature/tgstat-it-vacancies` also edits `channels.json` and
  is unmerged. This branch is merged first; that branch merges `main` before continuing.


## Constraints

- `channels.json` keeps its order and role groups; only the 7 invite lines disappear.
- The default run stays public-preview-only; an invite is opt-in by being in the list.
- No credentials, hashes, phone numbers or session strings in stdout, stderr, results,
  evidence or tests.
- `README.md`, `usage()` in `start.mjs` and the usage/README contract tests in
  `tests/batch-list.test.mjs` change in the same commit as the behavior (`AGENTS.md`).

## Risks

- **Account restriction.** Mitigation: disposable account (user's choice), read-only
  operation, one channel at a time, flood-wait backoff, nothing parallel.
- **Session leakage.** Mitigation: path outside the repo, redaction tests, no session in
  error messages.
- **Library churn.** Mitigation: pinned version, all GramJS calls behind one wrapper
  module, mapping tests use recorded fixtures, not the network.
- **Not a member / admin approval.** Reported as reasons, never as empty success.
- **Invite validity changes over time.** An expired invite is a per-channel reason, not a
  crash.
- **JSON checkpoint format drift.** New posts go through the existing checkpoint files,
  so a resume of a preview-based run of the same channel name is impossible by design
  (different key), which is intentional.

## Testing

- Unit: invite URL recognition (`+`, `joinchat/`, `telegram.me`), list parsing of invites,
  folder key, message→post mapping from fixtures (text/photo/poll/forward/service/
  no-views), reaction aggregation, entity→links including duplicates.
- Unit: `readChannelList` skips a not-read-yet `group` entry with a reason and still processes a
  not-read-yet `channel` entry; a group invite in `--join` is refused before `importChatInvite`.
- Unit: `verifyChannels` accepts the seed `invites-not-read-yet.json` and rejects a duplicate, a
  bad `kind`, an entry that is also in `removed-channels.json`, and a `group` entry that
  is still in `channels.json`.
- Unit: redaction — a thrown GramJS error must not print the session string or api hash.
- Contract: `usage()` text and README examples stay in sync (`tests/batch-list.test.mjs`).
- Manual/integration (documented, not in CI): `--login`, then one of the 7 channels with
  `--days 7`, compared field by field against a public channel dump shape.

## Acceptance criteria

- `node start.mjs <invite-url>` and an invite entry in `--list` produce the standard
  `results/` output: full text, hints, views, reactions, media, links.
- `--days`/`--since`/`[N]`/`all` behave exactly as for a public channel; an empty period
  prints the existing status line and the run continues.
- Ctrl+C during an invite run resumes from the saved cursor on the next run.
- Public channels behave exactly as before; without a session nothing changes for them.
- A non-member, an expired invite, a pending join request, a flood wait and a broken
  session each produce a distinct readable reason; the batch continues (except a dead
  session, which stops the run with an instruction to log in again).
- Links in invite output are `t.me/c/<channelId>/<msgId>`; no invite hash appears in any
  result file, file name or Markdown header, while `--list` without a session still exits
  0 and reports each waiting invite as skipped.
- A fresh checkout runs after the documented `npm install`; README no longer claims the
  project has no dependencies.
- A group/chat invite is refused before the account is added to anything, and the link is
  recorded in `evidence/invites-not-read-yet.json` (never auto-written by the run) so a future
  group-reading mode can find it; a channel with hidden pre-history prints the «история
  до вступления скрыта» line instead of pretending `all` is the whole archive.
- An invite revoked after a successful run still reads through the cached channel id
  while the account remains a member.
- `channels.json` has 7 fewer links, `evidence/invites-not-read-yet.json` lists all 7 as
  `kind: "channel"`, BL-2 repeats them as a table with title + count + URL, evidence
  counts are refreshed, and `npm run verify` passes.
- `npm test` passes; `README.md`, `usage()`, the contract tests and
  `docs/manuals/channel-classification.ru.md` describe the new behavior and every new
  failure mode.
