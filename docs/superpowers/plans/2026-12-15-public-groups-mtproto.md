# Public Telegram Groups via MTProto Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Read public Telegram groups addressed by username (e.g. `@front_end_jobs`) through the saved MTProto session without joining, while working without a session by skipping such handles.

**Architecture:** Keep the `t.me/s` preview path first and unchanged. When the first preview page is empty, a lazily created MTProto client resolves the username with `contacts.ResolveUsername`; only a megagroup `Channel` is read through a new history source built from the existing `messages.GetHistory` + `mapMessages` pipeline. The existing scrape loop, checkpoints, date windows, job flags and link expansion stay shared.

**Tech Stack:** Node 22 (`node:test`), existing `teleproto` wrapper, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-15-public-groups-mtproto-design.md`

**Issue:** #31
**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\read-public-groups`
**Branch:** `feat/31-read-public-groups`

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| Only public groups by username; no joining, no invite-link groups | confirmed 2026-12-15 | user |
| Works without login: skip such handles, batch exits 0 | confirmed 2026-12-15 | user |
| Works after existing `--login-qr` / `--login`; no new flag | confirmed 2026-12-15 | user |
| Preview first; MTProto touched only for empty preview | confirmed 2026-12-15 | — |
| Broadcast channels without preview stay unsupported | confirmed 2026-12-15 | — |
| Same handle-based output, `t.me/<handle>/<id>` links, source line in header | confirmed 2026-12-15 | — |
| Without session, every no-preview public handle is skipped in batch | confirmed 2026-12-15 | — |
| README, `usage()` and contract tests updated in this PR | confirmed 2026-12-15 | user |

## Global Constraints

- No new dependency; Node 22 test runner; run tests with `npx -y node@22 scripts/run-tests.mjs`.
- No account-mutating calls (`importChatInvite`, `joinChat`, message sends) on the public-group path.
- No secrets (session string, API hash, invite hash, phone) in stdout, stderr, results or tests.
- Public channels with a working preview and all invite-channel behavior stay unchanged.
- New user-facing strings are Russian, in the existing README voice; docs change in the same PR as behavior.
- Use the exact reason strings from the spec §6.
- Checkpoints for public groups keep the handle-based key and store `source: 'public-group'`.

## Review Focus

- Empty preview + session resolves to a broadcast `Channel`: must report the documented "это публичный канал, а не группа" error, never scrape it or call it a group.
- `USERNAME_NOT_OCCUPIED` / `USERNAME_INVALID` or a user/bot result: must report «публичная группа с таким именем не найдена», without leaking raw GramJS text.
- Flood wait during group history and dead session mid-batch: flood wait retries up to 3 then becomes `Telegram просит подождать N с`; dead session stops the whole batch instead of skipping every remaining channel.
- Resume of a public-group checkpoint: with a session it must not fetch the preview again; without a session it must skip/error and leave the checkpoint on disk.
- Repeated/boundary message ids across pages and a `--fresh`/different-window run: no duplicate posts in the dump and the group is still read via MTProto.

---

### Task 1: MTProto public-group resolver

**Files:**
- Modify: `scripts/telegram-client.mjs` (add `resolvePublicGroup`, expose in `createClientApi` and exports)
- Test: `tests/telegram-client.test.mjs`

**Interfaces:**
- Consumes: existing `Api`, `toError`, `friendlyError`, `createClientApi` in `scripts/telegram-client.mjs`.
- Produces: `async resolvePublicGroup(client, handle) -> { id, accessHash, title }`; `api.resolvePublicGroup(handle)` on `createClientApi(client)`; exported `resolvePublicGroup`.

- [ ] **Step 1: Write the failing tests**

Add to `tests/telegram-client.test.mjs`:

```js
test('resolvePublicGroup accepts a megagroup Channel', async () => {
  const seen = [];
  const client = {
    invoke: async (request) => {
      seen.push(request);
      return {
        peer: { className: 'PeerChannel', channelId: 77 },
        chats: [{ className: 'Channel', id: 77, accessHash: 9, title: 'Front-End Developer Jobs', megagroup: true }],
      };
    },
  };
  const group = await resolvePublicGroup(client, 'front_end_jobs');
  assert.equal(seen[0].className, 'contacts.ResolveUsername');
  assert.equal(seen[0].username, 'front_end_jobs');
  assert.deepEqual(group, { id: 77, accessHash: 9, title: 'Front-End Developer Jobs' });
});

test('resolvePublicGroup rejects a broadcast channel with the documented reason', async () => {
  const client = {
    invoke: async () => ({
      peer: { className: 'PeerChannel', channelId: 5 },
      chats: [{ className: 'Channel', id: 5, accessHash: 1, title: 'Channel', megagroup: false }],
    }),
  };
  await assert.rejects(() => resolvePublicGroup(client, 'some_channel'), /это публичный канал, а не группа/);
});

test('resolvePublicGroup maps an unknown username to the not-found reason', async () => {
  for (const errorMessage of ['USERNAME_NOT_OCCUPIED', 'USERNAME_INVALID']) {
    const client = {
      invoke: async () => {
        const err = new Error(errorMessage);
        err.errorMessage = errorMessage;
        throw err;
      },
    };
    await assert.rejects(() => resolvePublicGroup(client, 'missing'), /публичная группа с таким именем не найдена/);
  }
});

test('resolvePublicGroup rejects a user/bot result as not a group', async () => {
  const client = {
    invoke: async () => ({
      peer: { className: 'PeerUser', userId: 1 },
      users: [{ className: 'User', id: 1 }],
      chats: [],
    }),
  };
  await assert.rejects(() => resolvePublicGroup(client, 'some_bot'), /публичная группа с таким именем не найдена/);
});
```

Update the `createClientApi` method list test to include `resolvePublicGroup` and add an import of `resolvePublicGroup`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx -y node@22 --test tests/telegram-client.test.mjs`
Expected: FAIL because `resolvePublicGroup` is not exported.

- [ ] **Step 3: Implement `resolvePublicGroup(client, handle)` in `scripts/telegram-client.mjs`**

Call `client.invoke(new Api.contacts.ResolveUsername({ username: handle }))`. Find the chat whose `id` matches the returned channel peer (or the first `Channel` chat). Return `{ id, accessHash, title }` only when `chat.className === 'Channel' && chat.megagroup === true`. A `Channel` with `megagroup !== true` throws `@${handle} — это публичный канал, а не группа; веб-превью у него нет — такой канал пока не читается.` Any other result or `USERNAME_NOT_OCCUPIED` / `USERNAME_INVALID` throws `@${handle} — публичная группа с таким именем не найдена.` Other errors go through `toError(err)`. Add `resolvePublicGroup: (handle) => resolvePublicGroup(client, handle)` to `createClientApi`, add the function to the module exports.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx -y node@22 --test tests/telegram-client.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/telegram-client.mjs tests/telegram-client.test.mjs
git commit -m "feat(#31): resolve public groups through MTProto"
```

---

### Task 2: Public-group history source

**Files:**
- Modify: `scripts/telegram-source.mjs` (extract shared history page helper; add `createPublicGroupSource`)
- Test: `tests/telegram-source.test.mjs`

**Interfaces:**
- Consumes: `api.resolvePublicGroup(handle) -> { id, accessHash, title }` and `api.fetchHistory({ id, accessHash, offsetId, limit })` from Task 1 / existing wrapper.
- Produces: `createPublicGroupSource({ api, handle, sleep = defaultSleep } = {}) -> { page }` where `page(before)` returns `{ title, posts, nextBefore, end, hiddenPrehistory }` exactly like `createInviteSource`; exported.

- [ ] **Step 1: Write the failing tests**

Add to `tests/telegram-source.test.mjs`:

```js
test('a public group source resolves once and pages back by message id', async () => {
  let resolves = 0;
  const api = {
    resolvePublicGroup: async (handle) => {
      resolves++;
      assert.equal(handle, 'front_end_jobs');
      return { id: 77, accessHash: 9, title: 'Front-End Developer Jobs' };
    },
    fetchHistory: async ({ offsetId }) => (offsetId
      ? { messages: [{ id: 10, date: 1765000000, message: 'a' }], count: 1 }
      : { messages: [{ id: 20, date: 1765000100, message: 'b' }, { id: 21, date: 1765000200, message: 'c' }], count: 2 }),
  };
  const source = createPublicGroupSource({ api, handle: 'front_end_jobs' });
  const first = await source.page(null);
  assert.equal(resolves, 1);
  assert.equal(first.title, 'Front-End Developer Jobs');
  assert.deepEqual(first.posts.map((p) => p.id), [20, 21]);
  assert.equal(first.nextBefore, 20);
  assert.equal(first.end, false);
  const second = await source.page(20);
  assert.deepEqual(second.posts.map((p) => p.id), [10]);
  const third = await source.page(10);
  assert.deepEqual(third.posts, []);
  assert.equal(third.end, true);
  assert.equal(resolves, 1);
});

test('a public group source dedupes a repeated boundary post', async () => {
  const api = {
    resolvePublicGroup: async () => ({ id: 77, accessHash: 9, title: 'G' }),
    fetchHistory: async () => ({ messages: [{ id: 20, date: 1765000100, message: 'b' }], count: 1 }),
  };
  const source = createPublicGroupSource({ api, handle: 'g' });
  assert.equal((await source.page(null)).posts.length, 1);
  assert.deepEqual((await source.page(null)).posts, []);
});

test('a public group source waits out FLOOD_WAIT and retries', async () => {
  const waits = [];
  let calls = 0;
  const api = {
    resolvePublicGroup: async () => ({ id: 77, accessHash: 9, title: 'G' }),
    fetchHistory: async () => {
      if (calls++ === 0) { const e = new Error('FLOOD_WAIT_3'); e.seconds = 3; throw e; }
      return { messages: [], count: 0 };
    },
  };
  const source = createPublicGroupSource({ api, handle: 'g', sleep: async (ms) => waits.push(ms) });
  await source.page(null);
  assert.deepEqual(waits, [3000]);
});
```

Import `createPublicGroupSource` from `../scripts/telegram-source.mjs`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx -y node@22 --test tests/telegram-source.test.mjs`
Expected: FAIL because `createPublicGroupSource` is not exported.

- [ ] **Step 3: Implement `createPublicGroupSource` in `scripts/telegram-source.mjs`**

Factor the existing body of `createInviteSource` (resolve once, `fetchHistory` with `PAGE_LIMIT`, flood-wait retry up to `MAX_RETRIES`, `mapMessages`, `seen` dedupe, cursor `min id`, `end: posts.length === 0`) into a shared helper taking a `resolve` callback. Keep `createInviteSource` behavior identical, including the group refusal and `hiddenPrehistory` from the resolved invite. `createPublicGroupSource` resolves via `api.resolvePublicGroup(handle)` once and returns a source whose `page()` uses the shared helper; `hiddenPrehistory` is `false`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx -y node@22 --test tests/telegram-source.test.mjs`
Expected: PASS (all old invite tests plus new group tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/telegram-source.mjs tests/telegram-source.test.mjs
git commit -m "feat(#31): add public-group history source"
```

---

### Task 3: Fallback in `scrapeChannel`, single run and batch

**Files:**
- Modify: `start.mjs` (`scrapeChannel`, `buildMarkdown`, `main`, `runSingle`, `runBatch`, `writeOutputs`, error strings, exports)
- Test: `tests/date-window.test.mjs`, `tests/invite-scrape.test.mjs`, new `tests/public-group.test.mjs`

**Interfaces:**
- Consumes: `resolvePublicGroup` API from Task 1, `createPublicGroupSource({ api, handle, sleep })` from Task 2, existing `connect`, `createClientApi`, `credentials`, `hasSession`, `NO_CREDENTIALS`.
- Produces:
  - `scrapeChannel(..., deps)` accepts `deps.openPublicGroup?: (handle) => Promise<{ page }>`; result includes `publicGroup: true` when read via MTProto.
  - `runBatch(..., deps)` accepts `deps.openPublicGroup` override; real default uses the lazy shared MTProto client.
  - `buildMarkdown({ ..., publicGroup = false })` adds `# Источник: публичная группа (MTProto)` when true.
  - Skip errors carry `err.skipInBatch = <batch reason>`.
  - Exported helpers for tests: `noPreviewMessage` updated, `openPublicGroupForRun` (or equivalent exported helper) if useful; tests may inject `deps.openPublicGroup` instead.

- [ ] **Step 1: Write the failing tests**

Create `tests/public-group.test.mjs` covering:

```js
// 1. Empty preview + openPublicGroup source reads all pages and marks result.
//    fetchPage returns '<html></html>' once; source.page returns:
//    [{id:30,iso:'2026-12-13T10:00:00.000Z',text:'вакансия',views:'',reactions:[],media:[],links:[]}]
//    then []; result.publicGroup === true, posts ids [30], fetchPage called once.
// 2. Preview with posts never calls openPublicGroup.
// 3. No session skip error: openPublicGroup throws err with message
//    'Нет доступа: у @front_end_jobs нет веб-превью. Возможно, это публичная группа — войдите: node start.mjs --login-qr (или --login), затем повторите команду.'
//    and err.skipInBatch = '@front_end_jobs — нет веб-превью; возможно, это публичная группа. Нужен вход: node start.mjs --login-qr (или --login), затем повторите запуск.'
//    scrapeChannel in a batch without session adds it to ignored, not failures, exitCode 0.
// 4. Group checkpoint resume: first run writes checkpoint with source:'public-group'; second run
//    with openPublicGroup fake must not call fetchPage at all and appends new posts.
// 5. buildMarkdown with publicGroup:true contains '# Источник: публичная группа (MTProto)' and
//    t.me/front_end_jobs/30 url via decorate.
// 6. Dead session error from scrapeChannel stops runBatch at first channel (not ignored).
// 7. Broadcast channel error with session is a batch failure, batch continues.
```

Also update `tests/date-window.test.mjs` test `'a page without posts reports no access'` expectation to the new single-channel message from spec §6. Add a batch test to `tests/invite-scrape.test.mjs` or `tests/public-group.test.mjs` for the exact batch skip reason and exit 0, injected via `deps.openPublicGroup`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx -y node@22 --test tests/public-group.test.mjs tests/invite-scrape.test.mjs tests/date-window.test.mjs`
Expected: FAIL on the new fallback/message tests.

- [ ] **Step 3: Implement the fallback and batch handling in `start.mjs`**

Changes:
1. Update `noPreviewMessage` to the exact spec single-channel text; add helpers returning single/batch no-session reasons from spec §6. Add helper creating skip error (`err.skipInBatch = batchReason`).
2. In `scrapeChannel`: choose source based on `checkpoint?.state?.source === 'public-group'`:
   - If group checkpoint: call `deps.openPublicGroup(channel)` before the loop, use its `page` for all reads (including the newest-page refresh), never call `fetchPage`.
   - Otherwise use the preview `readPage`. If the first page has zero posts, no checkpoint, and `deps.openPublicGroup` exists: call it; on success switch to its `page(null)` result and use the MTProto page source for the rest of the run, set `publicGroup = true`, and write `source: 'public-group'` into the checkpoint state on every save. Errors from MTProto propagate with their readable message (do not wrap in `Не удалось открыть https://t.me/s/...`).
   - No `deps.openPublicGroup` (plain tests/other callers): keep old no-preview error behavior.
   - Mode console line adds ` (публичная группа, MTProto)` when `publicGroup` is true.
   - Result object includes `publicGroup`.
3. In `buildMarkdown`: accept `publicGroup = false`; for non-invite public-group output insert `# Источник: публичная группа (MTProto)` in the header after the `# Ссылка: https://t.me/<handle>` line. Pass `publicGroup` through `runSingle`/`runBatch` write calls (`writeOutputs` and `writeMarkdownFile` callers).
4. Real `openPublicGroup` factory used by `main` (single) and `runBatch`:
   - Check `hasSession(env)` and `credentials(env)` first: no session throws skip error with single/batch texts; missing credentials throws `NO_CREDENTIALS` with `skipInBatch = NO_CREDENTIALS`.
   - Otherwise lazily connect one shared MTProto client per run (reuse existing `connect`/`createClientApi`), return `createPublicGroupSource({ api, handle })`, and disconnect the client in `finally` in both single and batch paths.
   - Batch `inviteClient()` becomes the shared lazy client getter; it is called only when an invite entry or an empty preview needs MTProto.
5. In `runBatch` catch: after the dead-session fatal check, if `err.skipInBatch` push `{ raw: item.raw ?? name, reason: err.skipInBatch }` into `parsed.ignored` and continue without incrementing failures/succeeded; print the skip reason (the summary already lists ignored). Ensure a skip does not stop the batch and exit code stays 0.
6. Single `main`: do not create a client eagerly for public refs; pass the real `openPublicGroup` into `runSingle`/`scrapeChannel` and disconnect lazily created clients in `finally`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx -y node@22 scripts/run-tests.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/public-group.test.mjs tests/date-window.test.mjs tests/invite-scrape.test.mjs
git commit -m "feat(#31): fall back to MTProto for public groups"
```

---

### Task 4: Documentation, help text and contract tests

**Files:**
- Modify: `README.md`, `start.mjs` (`usage()`), `tests/batch-list.test.mjs`
- Modify: `docs/manuals/local-setup.ru.md`, `docs/manuals/en/local-setup.en.md`

**Interfaces:**
- Consumes: exact reason strings from spec §6 and behavior from Task 3.
- Produces: user-facing docs consistent with `usage()`; contract tests pinning the new lines.

- [ ] **Step 1: Write the failing contract tests**

Add to `tests/batch-list.test.mjs`:

```js
test('usage and readme explain public groups without and with login', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  const help = usage();
  for (const text of [readme, help]) {
    assert.match(text, /публичн\S* групп/i);
    assert.match(text, /--login-qr/);
    assert.match(text, /front_end_jobs/);
  }
  assert.match(readme, /нет веб-превью; возможно, это публичная группа/);
  assert.match(readme, /Источник: публичная группа \(MTProto\)/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx -y node@22 --test tests/batch-list.test.mjs`
Expected: FAIL until README/`usage()` contain the new text.

- [ ] **Step 3: Update the docs and `usage()`**

- `README.md`: add a sibling subsection «Публичные группы без веб-превью» near «Закрытые каналы по ссылке-приглашению»:
  - without login (`TG_API_ID`/`TG_API_HASH` + session absent) the command still runs and skips such handles with the exact batch reason; batch exits 0; single prints the single reason and exits 1;
  - after `node start.mjs --login-qr` (or `--login`) the same command reads public groups via MTProto without joining;
  - supported: public groups by username like `@front_end_jobs`; not supported: private/invite groups, joining groups, public broadcast channels without preview, basic chats;
  - copy-pasteable commands:
    ```powershell
    node start.mjs --role frontend,junior --days 30 --jobs-only --no-service-check
    node start.mjs --login-qr
    node start.mjs --role frontend,junior --days 30 --jobs-only --no-service-check
    node start.mjs front_end_jobs --days 30 --jobs-only
    ```
  - explain output: folder/file uses the handle (`front_end_jobs`), links `t.me/front_end_jobs/<id>`, header has `# Источник: публичная группа (MTProto)`;
  - add troubleshooting rows for the new messages: no-preview group without login, broadcast channel without preview, public group not found, missing `TG_API_ID`/`TG_API_HASH` (already exists — cross-reference).
  - update the command summary block `node start.mjs <канал> ...` text to mention public groups; mention `--login-qr` for public groups.
- `usage()` in `start.mjs` must match: add a public-groups block after closed channels with examples and the skip reason; update top description «публичного или закрытого» to mention public groups.
- `docs/manuals/en/local-setup.en.md` first, then `docs/manuals/local-setup.ru.md`: one short paragraph: public groups use the same keys/session; no extra setup; without keys/session they are skipped; session path override `TG_SESSION_PATH` (Windows vs WSL note stays).
- Keep all existing README/help contract tests passing (docs/reference sync tests).

- [ ] **Step 4: Run contract tests and full suite**

Run: `npx -y node@22 --test tests/batch-list.test.mjs`
Expected: PASS.
Run: `npx -y node@22 scripts/run-tests.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add README.md start.mjs tests/batch-list.test.mjs docs/manuals/local-setup.ru.md docs/manuals/en/local-setup.en.md
git commit -m "docs(#31): document public groups and login modes"
```

---

### Task 5: Manual verification with the real session and PR

**Files:**
- No code changes expected; fix only if verification exposes a bug.

- [ ] **Step 1: Verify with the saved Windows session**

In Windows PowerShell, load the existing User env values (`TG_API_ID`, `TG_API_HASH`, optional `TG_SESSION_PATH`; session normally at `%LOCALAPPDATA%\auto-job-search\telegram.session`) without printing secrets. Run:

```powershell
node start.mjs front_end_jobs --days 30 --jobs-only --no-service-check --out results-check
```

Expected: `Канал: @front_end_jobs | последние 30 дней (публичная группа, MTProto)`, pages download, result says `Готово`, folder has `front_end_jobs...md` with `# Источник: публичная группа (MTProto)` and `t.me/front_end_jobs/<id>` links. Confirm the account did not join (no join calls in code; optionally check Telegram).

- [ ] **Step 2: Verify the batch works without login**

Run with env keys/session hidden or with `TG_SESSION_PATH` pointing to a nonexistent path:

```powershell
$env:TG_SESSION_PATH = 'C:\nonexistent\telegram.session'
node start.mjs --role frontend,junior --days 30 --jobs-only --no-service-check --out results-check-nologin
```

Expected: other channels are scraped, `@front_end_jobs` is listed as skipped with the batch reason, final summary says `Готово: N каналов, 0 с ошибкой.`, exit code 0.

- [ ] **Step 3: Verify checks and open PR**

Run:

```powershell
npx -y node@22 scripts/run-tests.mjs
npm run verify
npm run verify:services
node scripts/check-pr.mjs --title "feat(#31): read public groups via MTProto" --branch "feat/31-read-public-groups" --body "Closes #31"
```

Open the PR with title `feat(#31): read public groups via MTProto`, body Summary / Why / Changes / Tests and `Closes #31`. Wait for CI (`test`, `pr-lint`) to be green, then squash merge via GitHub MCP, clean up worktree and branch after merge.

## Handoff

- **Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\read-public-groups`
- **Branch:** `feat/31-read-public-groups`
- **Start with:** Task 1; check `git status` and merge current `main` first if it moved.
- **Commands:** `npx -y node@22 scripts/run-tests.mjs`; `npm run verify`; `npm run verify:services`.
- **Expected output:** all tests pass; verify scripts exit 0; manual `front_end_jobs` run produces `Готово` and the group dump.
- **Human approval:** design approved 2026-12-15; no open decisions remain.
- **Files touched:** `scripts/telegram-client.mjs`, `scripts/telegram-source.mjs`, `start.mjs`, `README.md`, `tests/telegram-client.test.mjs`, `tests/telegram-source.test.mjs`, `tests/public-group.test.mjs`, `tests/date-window.test.mjs`, `tests/invite-scrape.test.mjs`, `tests/batch-list.test.mjs`, `docs/manuals/local-setup.ru.md`, `docs/manuals/en/local-setup.en.md`, `docs/superpowers/specs/2026-12-15-public-groups-mtproto-design.md`, `docs/superpowers/plans/2026-12-15-public-groups-mtproto.md`.
