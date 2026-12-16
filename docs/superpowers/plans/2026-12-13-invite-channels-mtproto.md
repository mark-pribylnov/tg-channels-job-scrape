# Invite-only Channels via MTProto Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Read Telegram channels that have only an invite link (`t.me/+…`, `t.me/joinchat/…`)
with a real user session, producing the same `results/` output, hints, resume behaviour and
period semantics as the public-preview scraper.

**Architecture:** A user-session MTProto client (pinned package, wrapped in one module) supplies
an alternate "next page" source. `scrapeChannel` keeps its loop, checkpoint, window handling and
rendering; only the page source and a few rendering/identity fields become invite-aware. Nothing
joins an account unless `--join` is given, and group invites are refused before joining.

**Tech Stack:** Node.js ESM (≥18), `node:test`, `telegram`/`teleproto` (MTProto client, the only
new dependency), JSON data files. No other new packages.

**Spec:** `docs/superpowers/specs/2026-12-13-invite-channels-mtproto-design.md`

**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\invite-channels-mtproto`
**Branch:** `feature/invite-channels-mtproto` (already based on `main` @ `9d2adc5`)

## Status and Decisions

| Decision | Status | Gate / owner |
|---|---|---|
| Read invites through MTProto, not the browser | confirmed | — |
| Public channels keep the `t.me/s` preview path | confirmed | — |
| Session outside the repo, `TG_SESSION_PATH` override | confirmed | — |
| `--join` is the only command that changes the account; groups refused first | confirmed | — |
| No invite hash in results, file names, headers or per-post URLs | confirmed | — |
| The 7 invites leave `channels.json` into `evidence/invites-not-read-yet.json` | confirmed | user approved 2026-12-13 |
| Which package: `telegram` (GramJS) or `teleproto` | **resolved 2026-12-13: `teleproto@1.237.0`** | user picked the maintained fork |

> **Resolution:** the user chose `teleproto@1.237.0` on 2026-12-13. The npm registry marks
> `telegram` (GramJS, `2.26.22`) as *archived and no longer maintained* (last publish
> 2026-07-14), pointing at `teleproto`, a largely compatible fork. All package calls stay in
> `scripts/telegram-client.mjs`; where a method name differs from GramJS, only that module
> adapts.

## Global Constraints

- Node ≥ 18, ESM, `node:test`. The only new dependency is the MTProto client, pinned to an exact
  version (`npm i --save-exact <package>@<version>`).
- Public behaviour is frozen: same CLI, same output bytes, same exit codes for every non-invite
  entry. `node --test "tests/*.test.mjs"` must stay green at every commit.
- No secret ever leaves the machine's user profile: the session file lives outside the repo
  (`%LOCALAPPDATA%\auto-job-search\telegram.session`, override `TG_SESSION_PATH`), and no result,
  file name, Markdown header or log line may contain an invite hash. Per-post links are
  `https://t.me/c/<channelId>/<postId>`.
- `channels.json` keeps its role order; only the 7 invite lines disappear (372 → 365 links).
  `evidence/invites-not-read-yet.json` is hand-maintained; the scraper never writes it.
- One channel at a time, one call at a time. `FLOOD_WAIT_X` is waited out, at most 3 retries.
- Docs change in the same commit as the behaviour: `README.md`, `usage()` in `start.mjs`,
  `tests/batch-list.test.mjs`, `docs/manuals/channel-classification.ru.md` (AGENTS.md).

## Review Focus

- `t.me/joinchat/<hash>` currently becomes the channel name `joinchat` and downloads a wrong
  channel. It must resolve to the invite hash like `t.me/+<hash>` and never reach `t.me/s/`.
- `www.`/`telegram.me`/trailing slash/`?single` variants of one invite must map to the same hash.
- A message with no `views` and no reactions (normal in small private channels) must render, not
  crash on `undefined`.
- Service messages (user joined, pinned, title change) must be skipped, not turned into empty
  posts that inflate the count.
- A flood wait during a resumed run must keep the checkpoint cursor: no re-download, no lost page
  (Task 5 retries the call; Task 9 proves the resume).

---

### Task 1: Invite links are their own kind of input

**Files:**
- Create: `scripts/invites.mjs`
- Test: `tests/invites.test.mjs`

**Interfaces:**
- Produces:
  - `parseInviteLink(input) -> { url, hash } | null` — accepts `t.me/+h`, `telegram.me/+h`,
    `t.me/joinchat/h` with optional `www.`, trailing slash and query.
  - `channelRefFromInput(input, notReadYet = new Map()) -> { kind:'public', handle } | { kind:'invite', hash, url, group: boolean }`
  - `inviteFolderKey(channelId) -> 'invite_' + channelId`
  - `loadNotReadYet(file) -> { why, invites: [] }` — throws `Ошибка в <file>: …` on bad shape.
  - `notReadYetIndex(doc) -> Map<url, entry>`

- [ ] **Step 1: Write the failing tests**

Create `tests/invites.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { parseInviteLink, channelRefFromInput, inviteFolderKey, loadNotReadYet, notReadYetIndex }
  from '../scripts/invites.mjs';

test('parses every invite form to the same hash', () => {
  const hash = 'pK3bY69vzClkZDdi';
  for (const input of [
    'https://t.me/+pK3bY69vzClkZDdi',
    't.me/+pK3bY69vzClkZDdi/',
    'https://www.telegram.me/+pK3bY69vzClkZDdi?single',
    'https://t.me/joinchat/pK3bY69vzClkZDdi',
  ]) {
    assert.deepEqual(parseInviteLink(input)?.hash, hash, input);
  }
});

test('joinchat links never look like a channel named joinchat', () => {
  const ref = channelRefFromInput('https://t.me/joinchat/M1ptF1Zse90yMjYy');
  assert.equal(ref.kind, 'invite');
  assert.equal(ref.hash, 'M1ptF1Zse90yMjYy');
  assert.notEqual(ref.handle, 'joinchat');
});

test('public inputs stay public', () => {
  assert.deepEqual(channelRefFromInput('@workvc'), { kind: 'public', handle: 'workvc' });
  assert.deepEqual(channelRefFromInput('https://t.me/s/progjob'), { kind: 'public', handle: 'progjob' });
  assert.equal(parseInviteLink('https://t.me/workvc'), null);
  assert.equal(parseInviteLink('https://t.me/addlist/abc'), null);
});

test('an unread group invite is marked as a group, an unread channel is not', () => {
  const index = notReadYetIndex({
    why: 'test',
    invites: [
      { url: 'https://t.me/+aaaa', kind: 'group', title: 'chat' },
      { url: 'https://t.me/+bbbb', kind: 'channel', title: 'jobs' },
    ],
  });
  assert.equal(channelRefFromInput('https://t.me/+aaaa', index).group, true);
  assert.equal(channelRefFromInput('https://t.me/+bbbb', index).group, false);
  assert.equal(channelRefFromInput('https://t.me/+cccc', index).group, false);
});

test('folder key uses the channel id, never the invite hash', () => {
  assert.equal(inviteFolderKey(1234567890), 'invite_1234567890');
});

test('loadNotReadYet rejects a file without an invites array', () => {
  const bad = fileURLToPath(new URL('./fixtures/not-read-yet-bad.json', import.meta.url));
  assert.throws(() => loadNotReadYet(bad), /invites/);
});
```

Add `tests/fixtures/not-read-yet-bad.json` containing `{"why":"broken"}`.

- [ ] **Step 2: Run it and verify it fails**

Run: `node --test tests/invites.test.mjs`
Expected: FAIL — `Cannot find module .../scripts/invites.mjs`.

- [ ] **Step 3: Implement `scripts/invites.mjs`**

One regex for the three invite forms; `channelRefFromInput` delegates public inputs to the
existing `normalizeChannel` (import it from `../start.mjs`) so handles keep today's rules.
`loadNotReadYet` reads JSON, requires `Array.isArray(invites)` and a `url`/`kind` on each entry.

- [ ] **Step 4: Run it and verify it passes**

Run: `node --test tests/invites.test.mjs`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/invites.mjs tests/invites.test.mjs tests/fixtures/not-read-yet-bad.json
git commit -m "feat: parse invite links as a separate input kind"
```

---

### Task 2: The channel list accepts invites and parks groups

**Files:**
- Modify: `start.mjs:123-221` (`readChannelList`), `start.mjs:1188-1191` (single-channel path)
- Test: `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: `channelRefFromInput`, `notReadYetIndex` from Task 1.
- Produces: `readChannelList(text, { roles, notReadYet })` returns
  `{ channels, failures, skipped, ignored }` where a channel is
  `{ kind:'public', name, raw }` or `{ kind:'invite', hash, url, raw }`.
  An unread `group` entry is not a channel: it lands in `ignored` with
  `reason: 'группа — не вступаю (evidence/invites-not-read-yet.json)'`.

- [ ] **Step 1: Write the failing tests**

Append to `tests/batch-list.test.mjs`:

```js
test('a list with an invite keeps it as an invite entry', () => {
  const parsed = readChannelList(JSON.stringify([{ role: 'x', channels: ['@workvc', 'https://t.me/+aaaa'] }]));
  assert.deepEqual(parsed.channels, [
    { kind: 'public', name: 'workvc', raw: '@workvc' },
    { kind: 'invite', hash: 'aaaa', url: 'https://t.me/+aaaa', raw: 'https://t.me/+aaaa' },
  ]);
  assert.deepEqual(parsed.failures, []);
});

test('a joinchat invite is not parsed as a channel and not a failure', () => {
  const parsed = readChannelList(JSON.stringify(['https://t.me/joinchat/M1ptF1Zse90yMjYy']));
  assert.equal(parsed.channels.length, 1);
  assert.equal(parsed.channels[0].kind, 'invite');
  assert.equal(parsed.channels[0].hash, 'M1ptF1Zse90yMjYy');
  assert.deepEqual(parsed.failures, []);
});

test('an unread group invite is ignored with a reason, an unread channel is kept', () => {
  const notReadYet = new Map([
    ['https://t.me/+group1', { url: 'https://t.me/+group1', kind: 'group' }],
    ['https://t.me/+chan1', { url: 'https://t.me/+chan1', kind: 'channel' }],
  ]);
  const parsed = readChannelList(
    JSON.stringify(['https://t.me/+group1', 'https://t.me/+chan1']),
    { notReadYet },
  );
  assert.equal(parsed.channels.length, 1);
  assert.equal(parsed.channels[0].hash, 'chan1');
  assert.deepEqual(parsed.ignored.map((i) => i.raw), ['https://t.me/+group1']);
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `node --test tests/batch-list.test.mjs`
Expected: FAIL — invite entries are reported as `Не похоже на имя канала`.

- [ ] **Step 3: Change `readChannelList` to build refs**

Replace the `normalizeChannel` block (lines ~207-218) with `channelRefFromInput`, keeping the
duplicate-key rule (`kind:hash` and `kind:handle`, lowercased). Update `main()` (line ~1188) to
throw the existing «Не похоже на имя канала» only when `channelRefFromInput` yields neither kind.

- [ ] **Step 4: Run it and verify it passes**

Run: `node --test "tests/*.test.mjs"`
Expected: PASS, no existing test changed except the new ones.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "feat: accept invite entries in the channel list"
```

---

### Task 3: The MTProto client wrapper and `--login`

**Files:**
- Modify: `package.json` (dependency), `package-lock.json`
- Create: `scripts/telegram-client.mjs`
- Create: `tests/telegram-client.test.mjs`
- Modify: `start.mjs:281-296` (`parseArgs`), `start.mjs:1172-1177` (`main`)

**Interfaces:**
- Produces:
  - `sessionPath(env = process.env) -> string` — default
    `%LOCALAPPDATA%\auto-job-search\telegram.session`, else `$XDG_DATA_HOME/auto-job-search/`,
    else `~/.local/share/auto-job-search/`; `TG_SESSION_PATH` wins.
  - `hasSession(env) -> boolean`, `credentials(env) -> { apiId, apiHash } | null`
    (from `TG_API_ID` / `TG_API_HASH`).
  - `redact(err) -> string` — never contains the session string, `api_hash` or an invite hash.
  - `connect({ env }) -> client`, `login({ env, prompt }) -> { sessionPath }`.
  - `inspectInvite(client, hash) -> { type: 'channel'|'group'|'already', title, subscribers }`
  - `joinInvite(client, hash) -> { status: 'joined'|'request' }`
  - `resolveChannel(client, { hash, channelId, cache }) -> { id, accessHash, title, hiddenPrehistory }`
  - `fetchHistory(client, { id, accessHash, offsetId, limit = 100 }) -> { messages, count }`
  - `cachePath(env) -> string` (`…/auto-job-search/invites.json`), `readCache`, `writeCache`.

- [ ] **Step 1: Ask the user which package, then install it**

Ask: GramJS `telegram@2.26.22` (archived) or `teleproto@1.237.0` (maintained fork, compatible
API). Record the answer in the spec and plan tables, then:

```bash
npm i --save-exact <package>@<version>
```

- [ ] **Step 2: Write the failing tests**

`tests/telegram-client.test.mjs`:

```js
test('the session lives outside the repository', () => {
  const p = sessionPath({ LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' });
  assert.equal(p, 'C:\\Users\\u\\AppData\\Local\\auto-job-search\\telegram.session');
  assert.ok(!p.startsWith(process.cwd()));
  assert.equal(sessionPath({ TG_SESSION_PATH: 'D:\\keys\\tg.session' }), 'D:\\keys\\tg.session');
});

test('credentials come only from the environment', () => {
  assert.deepEqual(credentials({ TG_API_ID: '123', TG_API_HASH: 'abc' }), { apiId: 123, apiHash: 'abc' });
  assert.equal(credentials({}), null);
});

test('redact strips sessions, api hashes and invite hashes', () => {
  const msg = redact(new Error('AUTH_KEY pK3bY69vzClkZDdi api_hash=deadbeef 1A2B3C4D5E6F'));
  assert.ok(!msg.includes('pK3bY69vzClkZDdi'));
  assert.ok(!msg.includes('deadbeef'));
});
```

- [ ] **Step 3: Run it and verify it fails**

Run: `node --test tests/telegram-client.test.mjs`
Expected: FAIL — module not found.

- [ ] **Step 4: Implement the wrapper and `--login`**

Keep every package call in `scripts/telegram-client.mjs`. `--login` is parsed in `parseArgs`
(`login: true`) and handled in `main()` before the channel/list branch: prompt phone, code, 2FA
password via `node:readline/promises`, `client.start({ phoneNumber, phoneCode, password })`,
save `StringSession`, print only the path. Exit 0. Verify method names against the installed
package's `index.d.ts`; if a name differs, adapt **inside this module only** and note it in the
commit message.

- [ ] **Step 5: Run it and verify it passes**

Run: `node --test "tests/*.test.mjs"`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json scripts/telegram-client.mjs tests/telegram-client.test.mjs start.mjs
git commit -m "feat: add MTProto session wrapper and --login"
```

---

### Task 4: Message → post mapping that matches the preview dump

**Files:**
- Create: `scripts/telegram-map.mjs`
- Create: `tests/fixtures/telegram-messages.json`
- Test: `tests/telegram-map.test.mjs`

**Interfaces:**
- Produces: `mapMessages(messages, { channelId }) -> posts[]` where each post is exactly
  `{ id, iso, text, views, reactions, media, links }` — the same shape `parsePosts` returns.
  Helpers `mediaKinds(message)`, `collectLinks(message)`, `reactionSummary(message)`.
  Service messages (`message.action`) are filtered out before mapping.

- [ ] **Step 1: Write the failing tests**

Fixtures cover: text-only with no views, photo, poll, forward, service message, entity link plus a
bare URL, two identical reaction groups.

```js
test('maps a plain text message without views', () => {
  const [post] = mapMessages([{ id: 7, date: 1765000000, message: 'Ищем QA' }], { channelId: 42 });
  assert.deepEqual(post, {
    id: 7, iso: new Date(1765000000 * 1000).toISOString(), text: 'Ищем QA',
    views: '', reactions: [], media: [], links: [],
  });
});

test('service messages never become posts', () => {
  assert.deepEqual(mapMessages([
    { id: 1, date: 1765000000, message: '', action: { className: 'MessageActionChatEditTitle' } },
    { id: 2, date: 1765000001, message: 'Вакансия' },
  ], { channelId: 42 }).map((p) => p.id), [2]);
});

test('links come from entities and from bare text, deduped', () => {
  const [post] = mapMessages([{
    id: 3, date: 1765000000, message: 'Отклик https://hh.ru/vacancy/1',
    entities: [{ className: 'MessageEntityTextUrl', url: 'https://forms.gle/x' }],
  }], { channelId: 42 });
  assert.deepEqual(post.links, ['https://forms.gle/x', 'https://hh.ru/vacancy/1']);
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `node --test tests/telegram-map.test.mjs`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the mapping**

Media kind map: photo→`photo`, document with `voice` attribute→`voice`, document with `audio`→
`audio`, document with `stickerAttribute`→`sticker`, round video→`video`, other document→
`document`, poll→`poll`, geo/live geo→`location`. `views` is `String(message.views)` when present,
`''` otherwise. Reactions sum `results[].count` per `reaction.emoticon`/`documentId` label.

- [ ] **Step 4: Run it and verify it passes**

Run: `node --test tests/telegram-map.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/telegram-map.mjs tests/telegram-map.test.mjs tests/fixtures/telegram-messages.json
git commit -m "feat: map MTProto messages to preview-shaped posts"
```

---

### Task 5: The invite page source (membership, join, pagination, flood wait)

**Files:**
- Create: `scripts/telegram-source.mjs`
- Test: `tests/telegram-source.test.mjs`

**Interfaces:**
- Consumes: the wrapper-level API from Task 3 — `inspectInvite`, `joinInvite`, `resolveChannel`,
  `fetchHistory` — passed as one object, so tests never touch the package.
- Produces: `createInviteSource({ api, hash, channelId, join, cache, sleep }) ->
  { page(before) -> { title, posts, nextBefore, end, hiddenPrehistory } }`.
  `page(null)` resolves the channel and returns the newest batch; `page(id)` returns older
  messages with `nextBefore = min(id)`; `end: true` when a page comes back empty.
  Non-member without `join` throws `Error('не участник — добавьте --join или вступите вручную')`.
  A group throws `Error('это группа — не вступаю')` before `joinInvite` is ever called.

- [ ] **Step 1: Write the failing tests** (fake client here, no network)

```js
test('a group is refused before joining', async () => {
  const api = {
    inspectInvite: async () => ({ type: 'group', title: 'chat' }),
    joinInvite: async () => { throw new Error('must not join'); },
  };
  const source = createInviteSource({ api, hash: 'h', join: true });
  await assert.rejects(() => source.page(null), /это группа — не вступаю/);
});

test('pages walk back by message id and stop at an empty page', async () => {
  const api = {
    inspectInvite: async () => ({ type: 'already', title: 'Jobs' }),
    resolveChannel: async () => ({ id: 99, accessHash: 5, title: 'Jobs', hiddenPrehistory: false }),
    fetchHistory: async ({ offsetId }) => (offsetId
      ? { messages: [{ id: 10, date: 1765000000, message: 'a' }], count: 1 }
      : { messages: [{ id: 20, date: 1765000100, message: 'b' }, { id: 21, date: 1765000200, message: 'c' }], count: 2 }),
  };
  const source = createInviteSource({ api, hash: 'h' });
  const first = await source.page(null);
  assert.deepEqual(first.posts.map((p) => p.id), [20, 21]);
  assert.equal(first.nextBefore, 20);
  assert.equal(first.end, false);
  const second = await source.page(20);
  assert.deepEqual(second.posts.map((p) => p.id), [10]);
  assert.equal(second.end, false);
  const third = await source.page(10);
  assert.deepEqual(third.posts, []);
  assert.equal(third.end, true);
});

test('FLOOD_WAIT is waited out, then retried', async () => {
  const waits = [];
  let calls = 0;
  const api = {
    inspectInvite: async () => ({ type: 'already', title: 'Jobs' }),
    resolveChannel: async () => ({ id: 99, accessHash: 5, title: 'Jobs', hiddenPrehistory: true }),
    fetchHistory: async () => {
      if (calls++ === 0) { const e = new Error('FLOOD_WAIT_3'); e.seconds = 3; throw e; }
      return { messages: [], count: 0 };
    },
  };
  const source = createInviteSource({ api, hash: 'h', sleep: async (ms) => waits.push(ms) });
  const page = await source.page(null);
  assert.deepEqual(waits, [3000]);
  assert.equal(page.hiddenPrehistory, true);
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `node --test tests/telegram-source.test.mjs`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `createInviteSource`**

Resolve once (cache first, then `checkChatInvite`/`getFullChannel`), memoise the channel, map each
page through `mapMessages`, and retry only the failing call on `FLOOD_WAIT_*` (max 3, `sleep(ms)`).

- [ ] **Step 4: Run it and verify it passes**

Run: `node --test tests/telegram-source.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/telegram-source.mjs tests/telegram-source.test.mjs
git commit -m "feat: add paginated invite source with flood-wait retry"
```

---

### Task 6: Wire the source into `scrapeChannel`, rendering and the batch

**Files:**
- Modify: `start.mjs:697-743` (`buildMarkdown`), `start.mjs:760-767` (`decorate`),
  `start.mjs:922-1056` (`scrapeChannel`), `start.mjs:1058-1170` (`runBatch`),
  `start.mjs:1188-1240` (single-channel path), `start.mjs:1266-1268` (exports)
- Test: `tests/invite-scrape.test.mjs` (new), `tests/date-window.test.mjs` (unchanged)

**Interfaces:**
- Consumes: `createInviteSource` (Task 5), `channelRefFromInput`/`inviteFolderKey` (Task 1),
  `sessionPath`/`hasSession`/`credentials` (Task 3).
- Produces:
  - `parseArgs` gains `login: false` and `join: false` (`--login`, `--join`).
  - `scrapeChannel({ ref, channel, limit, all, window, outDir, delay, fresh, checkpointKind }, deps)`
    — `ref` optional (public when absent); `deps.inviteSource.page(before)` supplies pages when
    `ref.kind === 'invite'`; returns the same object as today plus `ref`.
  - `buildMarkdown({ ref, channel, title, posts, mode })` — invite header:
    `# <title>`, `# Источник: закрытый канал (MTProto)`, `# Ссылка: t.me/c/<id>`.
  - `decorate(posts, ref)` — invite `url: https://t.me/c/<id>/<postId>`.
  - `resolveInviteEntry(entry, { api, join, cache }) -> { channel: 'invite_<id>', ref }` — throws
    with the readable reasons from the spec table; `runBatch` maps a missing session/credentials
    to `ignored` (not a failure), and a channel-specific error to `failures`.

- [ ] **Step 1: Write the failing tests**

```js
test('an invite dump has no handle, no invite hash and t.me/c links', () => {
  const md = buildMarkdown({
    ref: { kind: 'invite', channelId: 1234567890 },
    channel: 'invite_1234567890',
    title: 'Закрытые вакансии',
    posts: decorate([{ id: 5, iso: '2026-12-13T10:00:00.000Z', text: 'QA', views: '', reactions: [], media: [], links: [] }],
      { kind: 'invite', channelId: 1234567890 }),
    mode: 'последние 100',
  });
  assert.match(md, /^# Закрытые вакансии$/m);
  assert.match(md, /t\.me\/c\/1234567890\/5/);
  assert.doesNotMatch(md, /t\.me\/invite_/);
  assert.doesNotMatch(md, /\+/);
});

test('the invite source drives the same loop, checkpoint and resume', async () => {
  const pages = [[{ id: 30, iso: '2026-12-13T10:00:00.000Z', text: 'a' }],
                 [{ id: 20, iso: '2026-12-12T10:00:00.000Z', text: 'b' }]];
  const calls = [];
  const deps = { inviteSource: { page: async (before) => {
    calls.push(before);
    const posts = pages.length ? pages.shift() : [];
    return { title: 'Jobs', posts, nextBefore: posts.at(-1)?.id ?? null, end: posts.length === 0 };
  } } };
  const result = await scrapeChannel({
    ref: { kind: 'invite', channelId: 1 }, channel: 'invite_1',
    limit: 2, outDir: mkTemp(), delay: 0, checkpointKind: 'single',
  }, deps);
  assert.deepEqual(result.posts.map((p) => p.id), [20, 30]);
  assert.equal(calls[0], null);
});

test('no session is a skip, a channel problem is a failure', async () => {
  const entry = { kind: 'invite', hash: 'aaaa', url: 'https://t.me/+aaaa', raw: 'https://t.me/+aaaa' };
  await assert.rejects(
    () => resolveInviteEntry(entry, { api: null, join: false }),
    /нет сессии — node start\.mjs --login/,
  );
  const api = { inspectInvite: async () => ({ type: 'channel' }) };
  await assert.rejects(
    () => resolveInviteEntry(entry, { api, join: false }),
    /не участник — добавьте --join/,
  );
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `node --test tests/invite-scrape.test.mjs`
Expected: FAIL — `buildMarkdown` ignores `ref`, `scrapeChannel` calls `fetchPage`.

- [ ] **Step 3: Implement the dispatch**

In `scrapeChannel`, replace the two `fetchPageFn(...)` + `parsePosts(...)` sites with one
`readPage(before)` that returns `{ title, posts, cursor, end }`: public keeps `fetchPage` +
`parsePosts` + `data-before`; invite calls `deps.inviteSource.page(before)` and uses its
`nextBefore`/`end`. `noPreviewMessage` stays public-only. In `runBatch`, resolve each invite entry
first (`resolveInviteEntry` + `inviteFolderKey`), skip it with «нет сессии — node start.mjs --login»
when `!hasSession()`, and use the resolved folder key everywhere `name` was used. Parse `--join`
into `args.join` and pass it to `resolveInviteEntry`. Export `resolveInviteEntry` next to
`scrapeChannel`; add a `mkTemp()` helper (`fs.mkdtemp` under the OS temp dir) to the new test file.

- [ ] **Step 4: Run the whole suite**

Run: `node --test "tests/*.test.mjs"`
Expected: PASS; `tests/date-window.test.mjs` unmodified.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/invite-scrape.test.mjs
git commit -m "feat: scrape invite channels through the existing loop"
```

---

### Task 7: Docs, usage and the contract tests

**Files:**
- Modify: `start.mjs:42-121` (`usage()`)
- Modify: `README.md` (§ the public-only promise, dependencies, troubleshooting table)
- Modify: `docs/manuals/channel-classification.ru.md` (invites are no longer rejected)
- Test: `tests/batch-list.test.mjs`

**Interfaces:** no new code; the strings below are the contract.

- [ ] **Step 1: Write the failing contract tests**

Assert that `usage()` contains `--login`, `--join`, «Закрытые каналы читаются с вашего
аккаунта», the session path `TG_SESSION_PATH`, and the reason strings «нет сессии», «не
участник», «заявка отправлена», «это группа — не вступаю». Assert that README no longer
contains «Ставить пакеты не нужно» and does mention `npm install`.

- [ ] **Step 2: Run it and verify it fails**

Run: `node --test tests/batch-list.test.mjs`
Expected: FAIL — strings absent.

- [ ] **Step 3: Update `usage()`, README and the manual**

Keep the Russian voice and copy-pasteable examples:

```
node start.mjs --login
node start.mjs "https://t.me/+pK3bY69vzClkZDdi" 100
node start.mjs --all --join --days 7
```

Document: first run needs `npm install`; `TG_API_ID`/`TG_API_HASH`; where the session lives; that
`--join` is the only command that changes the account; groups are refused; a link that yields
nothing is reported with its reason. Add troubleshooting rows: нет сессии / не участник / заявка
на одобрении / истёкшая ссылка / это группа / Telegram просит подождать.

- [ ] **Step 4: Run it and verify it passes**

Run: `node --test "tests/*.test.mjs"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add start.mjs README.md docs/manuals/channel-classification.ru.md tests/batch-list.test.mjs
git commit -m "docs: document closed channels, --login and --join"
```

---

### Task 8: Park the 7 invites and refresh the evidence

**Files:**
- Create: `evidence/invites-not-read-yet.json`
- Modify: `channels.json` (7 lines), `evidence/channels-by-role.json`, `evidence/channels-audit.md`,
  `evidence/channels_check.json`, `evidence/README.md`, `BACKLOG.md`, `docs/DONE.md` (if BL-2 closes)
- Modify: `scripts/verify-channels.mjs`, `tests/verify-channels.test.mjs` (or the existing
  verifier test file)

**Interfaces:**
- `verifyChannels({ …, notReadYet })` gains checks: every entry has a `t.me`/`telegram.me` URL, a
  `kind` in `{channel, group}`, a date `checkedAt`, no duplicates, no URL also in `removed`, and no
  `group` entry still in `channels.json`.

The 7 to move, with the data measured on 2026-12-13:

| Role in `channels.json` | URL | Title | Subs |
|---|---|---|---|
| design | `https://t.me/+t0FXfu2dPWQwMGEy` | UI/UX Jobs \| Работа \| Вакансии \| Удалёнка [IT MATCH] | 7594 |
| marketing | `https://telegram.me/+5pSqok-B6RkxZjky` | Работа в Digital от 100 000 рублей или 1200 долларов | 4665 |
| marketing | `https://telegram.me/+fD0O8M65mVgxNjE6` | SEO HR, digital-вакансии, офис и удалёнка | 25324 |
| content | `https://t.me/+pK3bY69vzClkZDdi` | Замечания и правки: вакансии в Digital, SMM и IT | 18682 |
| junior | `https://t.me/+_4OZTSkAl3xhYTk6` | Junior Level: вакансії, івенти, можливості | 45971 |
| general-it | `https://t.me/+PbMkU2XV5qoxMmUy` | MilTech & IT Careers \| ITExpert | 7040 |
| general-it | `https://t.me/joinchat/M1ptF1Zse90yMjYy` | Вакансии айти IT 💻 | 27456 |

- [ ] **Step 1: Write the failing verifier tests**

Accept the seed file; reject a duplicate entry, a bad `kind`, an entry also in `removed`, and a
`group` entry that is still in `channels.json`.

- [ ] **Step 2: Run it and verify it fails**

Run: `node --test tests/verify-channels.test.mjs`
Expected: FAIL — unknown property `notReadYet` / missing file.

- [ ] **Step 3: Create the file, remove the 7 lines, extend the verifier**

`evidence/invites-not-read-yet.json`:

```json
{
  "why": "Invite links that are not scraped today but must not be lost.",
  "invites": [
    { "url": "https://t.me/+pK3bY69vzClkZDdi", "kind": "channel",
      "title": "Замечания и правки: вакансии в Digital, SMM и IT", "subscribers": 18682,
      "checkedAt": "2026-12-13", "reason": "reader is BL-2",
      "note": "читается, как только появится сессия" }
  ]
}
```

Remove each URL and its `sources` key from `channels.json`; keep role order. Do **not** add
denylist entries.

- [ ] **Step 4: Refresh the evidence**

```bash
node scripts/fetch-channel-previews.mjs
node scripts/check-channels.mjs
node scripts/classify-channels.mjs
node scripts/audit-channels.mjs
npm run verify
```

Expected: `verify: OK`; the audit hash matches the new `channels-by-role.json`; 365 links.
Update the counts/date in `evidence/README.md`.

- [ ] **Step 5: Update BL-2**

Set `**Status:** in progress`, replace the Playwright idea with the MTProto design (link the spec
and plan), add the 7-row table above with `checkedAt 2026-12-13`, and note that
`evidence/invites-not-read-yet.json` is the machine list.

- [ ] **Step 6: Run everything**

Run: `node --test "tests/*.test.mjs"` and `npm run verify`
Expected: PASS, `verify: OK`.

- [ ] **Step 7: Commit**

```bash
git add channels.json evidence/ scripts/verify-channels.mjs tests/ BACKLOG.md
git commit -m "chore: park the 7 invite channels until the reader lands"
```

---

### Task 9: Real end-to-end run, then close BL-2

**Files:**
- Modify: `BACKLOG.md`, `docs/DONE.md`, `README.md` (only if the run contradicts the docs)

**Interfaces:** none; this task is proof, not code.

- [ ] **Step 1: Ask the user for a green light and the account**

This run logs in and can join a channel. It needs `TG_API_ID`/`TG_API_HASH` in the environment and
an explicit yes from the user for `--login` and for `--join` on one channel.

- [ ] **Step 2: Log in**

```bash
node start.mjs --login
```

Expected: the session path is printed, nothing else; the file exists outside the repo.

- [ ] **Step 3: Read one unread channel**

```bash
node start.mjs --all --role content --days 7 --join
```

Or, targeted:

```bash
node start.mjs "https://t.me/+pK3bY69vzClkZDdi" --days 7 --join
```

Expected: a Markdown dump with text, views, reactions, media kinds, links; header without a
handle; per-post `t.me/c/…` links; no invite hash anywhere in `results/`.

- [ ] **Step 4: Compare shapes**

Open one public channel dump and the invite dump side by side: same section order, same field
names, same hint lines. Any difference is a bug in Task 4 or 6, not a documentation gap.

- [ ] **Step 5: Resume proof**

Run with `START_STOP_AFTER_PAGES=1` (existing hook) to interrupt mid-channel, then re-run the same
command: it must continue from the saved cursor, not restart.

- [ ] **Step 6: Close BL-2**

Move BL-2 from `BACKLOG.md` to `docs/DONE.md` with the result (links now readable, the 7 back in
`channels.json` or intentionally left unread — the user's call), update the evidence counts and
`README.md` if the run revealed anything the docs got wrong.

- [ ] **Step 7: Commit and finish the branch**

```bash
node --test "tests/*.test.mjs"
npm run verify
git add BACKLOG.md docs/DONE.md README.md
git commit -m "docs: close BL-2 after the first invite run"
```

Then follow `AGENTS.md` § Before you merge: merge `main`, run tests on `main`, remove the
worktree, delete the branch.

---

## Handoff

- **Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\invite-channels-mtproto`
- **Branch:** `feature/invite-channels-mtproto`
- **Start with:** Task 1. If `main` moved, `git merge main` first (AGENTS.md).
- **Commands:** `node --test "tests/*.test.mjs"`; `npm run verify`; evidence refresh in Task 8.
- **Expected output:** all tests green; `verify: OK`; 365 links after Task 8; invite dumps with
  `t.me/c/…` links and no invite hash.
- **Open gates:** the package choice (Task 3, ask first); the real login/join run and BL-2 closure
  (Task 9, ask first).
- **Files touched:** `scripts/invites.mjs`, `scripts/telegram-client.mjs`,
  `scripts/telegram-map.mjs`, `scripts/telegram-source.mjs`, `start.mjs`, `package.json`,
  `channels.json`, `evidence/*`, `tests/*`, `README.md`, `BACKLOG.md`, `docs/DONE.md`,
  `docs/manuals/channel-classification.ru.md`.
