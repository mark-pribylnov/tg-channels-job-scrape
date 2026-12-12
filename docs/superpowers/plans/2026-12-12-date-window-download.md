# Date-window download Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let `start.mjs` dump every post published in the last N days (`--days`) or since a date (`--since`), for one channel or for every channel in `channels.json` (`--all`), instead of a fixed post count.

**Architecture:** A window is resolved once per invocation into `{ key, cutoffMs, label }` and passed down. `scrapeChannel` pages backwards as today, but stops when the newest post on a page is older than the cutoff, and filters the merged (checkpoint + fetched) posts by date before writing. Checkpoints record the window so an interrupted dump keeps its original cutoff.

**Tech Stack:** Node.js 18+ (tested on v23), ESM, `node:test`, no dependencies.

**Spec:** `docs/superpowers/specs/2026-12-12-date-window-download-design.md`

## Global Constraints

- No new dependencies; `package.json` stays as is.
- All user-facing text is Russian, matching the existing tone and `ты`-less phrasing.
- `start.mjs` stays the single implementation file; tests live in `tests/`.
- Run tests with `node --test tests/batch-list.test.mjs tests/telegram-links.test.mjs tests/date-window.test.mjs` (a bare `node --test tests/` fails on this Node on Windows).
- Baseline before this work: 44 pass, 1 fail — a stale assertion that `.gitignore` lists `channels.json`. `channels.json` is tracked in this repo on purpose, so Task 0 fixes the assertion; every later task must finish with a fully green suite.

## Review Focus

- Window with zero matching posts (e.g. `--since` in the future) must return an empty result reported as `@канал — нет постов <период>.`, not page forever and not fail → Task 2, test `window with no matching posts returns an empty result`.
- `--days` longer than the channel's lifetime must page to the archive end and return everything, not loop → Task 2, test `no data-before ends the run`.
- An old pinned post on page 1 must not stop the run → Task 2, test `old pinned post on page 1 does not stop paging`.
- A post with no `datetime` must be kept and counted → Task 2, test `post without a timestamp is kept and counted`.
- `--all` with no `channels.json` must fail with a hint before creating any folder → Task 3, test `runBatch --all missing channels.json gives a hint`.

---

### Task 0: Accept that `channels.json` is tracked

**Files:**
- Modify: `tests/batch-list.test.mjs:354-366`
- Modify: `README.md` (files table, `channels.json` row)

**Interfaces:**
- Consumes: nothing.
- Produces: a green baseline; no code change.

- [ ] **Step 1: Flip the stale assertion and the README claim**

In `tests/batch-list.test.mjs`, the test `readme and the example JSON tell a new user what to run` currently asserts `assert.match(ignore, /^channels\.json$/m)`. Replace it with:

```js
assert.doesNotMatch(ignore, /^channels\.json$/m);
```

In `README.md` section 10, change the `channels.json` row comment from `(не коммитится)` to `лежит в репозитории`.

- [ ] **Step 2: Run the suite**

Run: `node --test tests/batch-list.test.mjs tests/telegram-links.test.mjs`
Expected: PASS, 45/45.

- [ ] **Step 3: Commit**

```bash
git add tests/batch-list.test.mjs README.md
git commit -m "test: channels.json is tracked, not ignored"
```

---

### Task 1: CLI selectors and `--all`

**Files:**
- Modify: `start.mjs` (`parseArgs`, exports at the bottom)
- Modify: `tests/batch-list.test.mjs:105-110` (the `--list … --all` expectation)
- Test: `tests/date-window.test.mjs` (create)

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `parseArgs(argv)` returns the old fields plus `days: number|null`, `since: string|null`, `allChannels: boolean`. `--all` sets `allChannels = true` and `listPath = 'channels.json'`.
  - `resolveWindow({ days, since }, nowMs = Date.now())` returns `{ key: string, cutoffMs: number, label: string } | null`.

- [ ] **Step 1: Write the failing tests**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, resolveWindow } from '../start.mjs';

test('parseArgs accepts --days with a channel', () => {
  const a = parseArgs(['progjob', '--days', '90']);
  assert.equal(a.days, 90);
  assert.equal(a.since, null);
  assert.equal(a.count, null);
  assert.equal(a.listPath, null);
  assert.equal(a.allChannels, false);
});

test('parseArgs accepts --since with --list', () => {
  const a = parseArgs(['--list', 'channels.json', '--since', '2026-09-13']);
  assert.equal(a.since, '2026-09-13');
  assert.equal(a.listPath, 'channels.json');
});

test('parseArgs turns --all into a channels.json batch', () => {
  const a = parseArgs(['--all', '--days', '90']);
  assert.equal(a.allChannels, true);
  assert.equal(a.listPath, 'channels.json');
  assert.equal(a.days, 90);
  assert.equal(a.count, null);
  assert.equal(parseArgs(['--all', '500']).count, 500);
});

test('parseArgs rejects bad windows and conflicts', () => {
  assert.throws(() => parseArgs(['progjob', '--days', '0']), /--days/);
  assert.throws(() => parseArgs(['progjob', '--days', '1.5']), /--days/);
  assert.throws(() => parseArgs(['progjob', '--since', '2026-02-30']), /--since/);
  assert.throws(() => parseArgs(['progjob', '--since', '13.09.2026']), /--since/);
  assert.throws(() => parseArgs(['progjob', '--days', '90', '--since', '2026-09-13']), /один период/);
  assert.throws(() => parseArgs(['progjob', '--days', '90', '5']), /заменяют/);
  assert.throws(() => parseArgs(['progjob', '--since', '2026-09-13', 'all']), /заменяют/);
  assert.throws(() => parseArgs(['--all', 'workvc']), /--all означает все каналы/);
  assert.throws(() => parseArgs(['--all', '--list', 'x.json']), /--all уже/);
});

test('resolveWindow computes days and since cutoffs', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const days = resolveWindow({ days: 90, since: null }, now);
  assert.equal(days.cutoffMs, now - 90 * 86400000);
  assert.equal(days.key, 'days:90');
  assert.equal(days.label, 'последние 90 дней');
  assert.equal(resolveWindow({ days: null, since: null }, now), null);
  const since = resolveWindow({ days: null, since: '2026-09-13' }, now);
  assert.equal(since.cutoffMs, Date.parse('2026-09-13T00:00:00Z'));
  assert.equal(since.key, 'since:2026-09-13');
  assert.equal(since.label, 'с 2026-09-13');
  assert.equal(resolveWindow({ days: 1, since: null }, now).label, 'последние 1 день');
  assert.equal(resolveWindow({ days: 2, since: null }, now).label, 'последние 2 дня');
  assert.equal(resolveWindow({ days: 5, since: null }, now).label, 'последние 5 дней');
  assert.equal(resolveWindow({ days: 21, since: null }, now).label, 'последние 21 день');
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/date-window.test.mjs`
Expected: FAIL — `--days` is an unknown option; `resolveWindow` is not exported.

- [ ] **Step 3: Implement parsing and `resolveWindow`**

In `parseArgs`, add `days: null`, `since: null`, `allChannels: false` to the defaults. Add the option branches:

```js
else if (a === '--all') out.allChannels = true;
else if (a === '--days') out.days = parseDays(argv[++i]);
else if (a === '--since') out.since = parseSince(argv[++i]);
```

with helpers that throw these exact messages:

- `--days требует целое число дней больше нуля. Пример: --days 90`
- `--since требует дату в формате ГГГГ-ММ-ДД. Пример: --since 2026-09-13`

`parseSince` must round-trip through `Date.parse(value + 'T00:00:00Z')` and compare the resulting `toISOString().slice(0, 10)` back to the input, so `2026-02-30` is rejected.

Replace the mode-selection block (currently `if (out.listPath) … else …`) with this order:

```js
if (out.allChannels) {
  if (out.listPath) throw new Error('--all уже означает все каналы из channels.json; --list не нужен.');
  out.listPath = 'channels.json';
  if (positional.length > 1) throw new Error(ONE_MODE_ERROR);
  if (positional.length === 1) {
    if (!/^\d+$/.test(positional[0])) {
      throw new Error('--all означает все каналы из channels.json. Для всего архива одного канала: node start.mjs <канал> all.');
    }
    out.count = Number(positional[0]);
  }
} else if (out.listPath) {
  // existing body unchanged
} else {
  // existing single-channel body unchanged
}
```

After that block, before the existing `count` check, add:

```js
if (out.days !== null && out.since !== null) throw new Error('Выберите один период: --days или --since.');
if ((out.days !== null || out.since !== null) && (out.all || out.count !== null)) {
  throw new Error('--days/--since заменяют число постов: уберите число или all.');
}
```

`resolveWindow` is a pure function: `days` → `{ key: 'days:'+N, cutoffMs: now - N*86400000, label: 'последние N ' + daysWord(N) }`; `since` → `{ key: 'since:'+s, cutoffMs: Date.parse(s+'T00:00:00Z'), label: 'с '+s }`; neither → `null`. `daysWord(n)` follows Russian plurals (`1 день`, `2 дня`, `5 дней`, `21 день`, `11 дней`). Export both `resolveWindow` and nothing else new from the bottom `export {}` block.

Also update the stale expectation at `tests/batch-list.test.mjs:108`: `parseArgs(['--list', 'channels.json', '--all'])` now throws `--all уже означает все каналы из channels.json; --list не нужен.` This moved here from Task 3 so that every task ends with a green suite.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/date-window.test.mjs`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/date-window.test.mjs
git commit -m "feat: parse --days, --since and --all"
```

---

### Task 2: Window paging in `scrapeChannel`

**Files:**
- Modify: `start.mjs` (`scrapeChannel`, checkpoint state)
- Test: `tests/date-window.test.mjs` (append)

**Interfaces:**
- Consumes: `resolveWindow` shape `{ key, cutoffMs, label }` from Task 1.
- Produces:
  - `scrapeChannel({ channel, limit, all, window, outDir, delay, fresh, checkpointKind }, deps = {})` where `window` is `{ key, cutoffMs, label } | null` and `deps.fetchPage?: (url: string) => Promise<string>`.
  - Returns the old fields plus `undatedCount: number`.
  - Checkpoint state gains `windowKey: string`, `cutoffMs: number|null`, `windowLabel: string`.

- [ ] **Step 1: Write the failing tests**

Append to `tests/date-window.test.mjs`, with this helper at the top of the additions:

```js
const htmlPost = (id, iso) =>
  `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="test/${id}">` +
  `<time datetime="${iso}"></time><div class="tgme_widget_message_text js-message_text">пост ${id}</div></div></div>`;

const pagesFetcher = (pages, seen = []) => async (url) => {
  seen.push(url);
  if (!(url in pages)) throw new Error(`unexpected url ${url}`);
  return pages[url];
};
```

Use a temp dir for `outDir` (`mkdtemp(join(tmpdir(), 'window-'))`).

```js
test('window pages back until the cutoff and trims the straddling page', async () => {
  const base = 'https://t.me/s/test';
  const pages = {
    [base]: htmlPost(103, '2026-12-10T00:00:00+00:00') + htmlPost(104, '2026-12-11T00:00:00+00:00') + '<a data-before="103"></a>',
    [`${base}?before=103`]: htmlPost(101, '2026-12-01T00:00:00+00:00') + htmlPost(102, '2026-12-09T00:00:00+00:00') + '<a data-before="101"></a>',
    [`${base}?before=101`]: htmlPost(99, '2026-11-01T00:00:00+00:00') + htmlPost(100, '2026-11-02T00:00:00+00:00') + '<a data-before="99"></a>',
  };
  const seen = [];
  const result = await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:10', cutoffMs: Date.parse('2026-12-02T00:00:00Z'), label: 'последние 10 дней' }, outDir: await mkdtemp(join(tmpdir(), 'window-')), delay: 0, fresh: true },
    { fetchPage: pagesFetcher(pages, seen) },
  );
  assert.deepEqual(result.posts.map((p) => p.id), [102, 103, 104]);
  assert.equal(result.mode, 'последние 10 дней');
  assert.equal(seen.length, 3);
});
```

Additional tests:

- `old pinned post on page 1 does not stop paging`: page 1 = post 1 dated 2020 + posts 103/104 recent; page 2 = 101/102; page 3 = 99/100 old. Same cutoff. Expect ids `[102,103,104]` and 3 fetches.
- `no data-before ends the run`: single page with 103/104 and no `data-before`; expect both posts, 1 fetch.
- `window with no matching posts throws`: single page 99/100 older than cutoff, no `data-before`; `assert.rejects(..., /Сообщений не найдено/)`.
- `post without a timestamp is kept and counted`: page `htmlPost(103, '…') + htmlPost(104, '')` with a cutoff between; expect 104 in ids and `result.undatedCount === 1`.
- `resume keeps the stored cutoff`: use the same three pages as the first test. Run once with `window = { key: 'days:90', cutoffMs: Date.parse('2026-12-01T00:00:00Z') }` and `fresh: true`; the run fetches all three pages and the checkpoint ends with posts 101–104. Run again with the same `key` but a **newer** requested cutoff `Date.parse('2026-12-10T00:00:00Z')` and `fresh: false`; the stored cutoff must win, so post 102 (Dec 9) is still returned: `assert.deepEqual(result.posts.map(p => p.id), [101, 102, 103, 104])`.
- `a different window discards the checkpoint`: seed a checkpoint using `checkpointPaths(outDir, 'test')`, `appendCheckpointPosts(paths, [post99])`, `saveCheckpointState(paths, { channel: 'test', windowKey: 'days:30', cutoffMs: 0, windowLabel: 'последние 30 дней' })`; call with `window.key = 'days:90'`, `fresh: false`, and a one-page fetcher returning 103/104 with no `data-before`. Expect ids `[103, 104]` (post 99 gone) and the base URL fetched first.

- [ ] **Step 2: Run to verify they fail**

Run: `node --test tests/date-window.test.mjs`
Expected: FAIL — `window` is ignored, `fetchPage` dep unused, `undatedCount` undefined.

- [ ] **Step 3: Implement window mode**

In `scrapeChannel`:

1. `const fetchPageFn = deps.fetchPage ?? fetchPage;` and use it everywhere inside (including the post-resume "new posts" fetch).
2. `const numericLimit = window || all ? Infinity : limit;` and `const mode = window ? window.label : all ? 'весь архив' : \`последние ${numericLimit}\`;`
3. `const requestedKey = window ? window.key : all ? 'all' : \`count:${limit}\`;`
4. After loading the checkpoint: if `checkpoint && checkpoint.state.windowKey && checkpoint.state.windowKey !== requestedKey`, call `clearCheckpoint(paths)`, set `checkpoint = null`, and log `Сохранённый прогресс относится к другому периоду (${checkpoint.state.windowLabel || checkpoint.state.windowKey}) — начинаю заново.` (read the label before clearing).
5. `let cutoffMs = window ? window.cutoffMs : null;` then, if `checkpoint?.state?.cutoffMs != null`, override with the stored value and log `Продолжаю период, начатый раньше: ${checkpoint.state.windowLabel || mode}.` when it differs from `window.cutoffMs`.
6. In the page loop, after `appendCheckpointPosts`/`saveCheckpointState` (state now includes `windowKey: requestedKey`, `cutoffMs`, `windowLabel: mode`), compute the newest timestamp among `pagePosts` that have `iso`. If `cutoffMs !== null` and that newest is `< cutoffMs`, `break` (no log line).
7. Replace the final selection:

```js
const allPosts = [...seen.values()].sort((a, b) => a.id - b.id);
let raw;
if (cutoffMs !== null) {
  raw = allPosts.filter((p) => !p.iso || Date.parse(p.iso) >= cutoffMs);
} else {
  raw = numericLimit === Infinity ? allPosts : allPosts.slice(-numericLimit);
}
const undatedCount = raw.filter((p) => !p.iso).length;
```

8. Include `undatedCount` in the return value.

- [ ] **Step 4: Run to verify they pass**

Run: `node --test tests/date-window.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/date-window.test.mjs
git commit -m "feat: page and filter posts by date window"
```

---

### Task 3: Wire windows through `main` and `runBatch`

**Files:**
- Modify: `start.mjs` (`runBatch`, `main`, exports)
- Test: `tests/date-window.test.mjs`

**Interfaces:**
- Consumes: `resolveWindow`, `scrapeChannel` with `window`/`undatedCount`.
- Produces: `runBatch(args, deps)` accepts `deps.now?: () => number`; computes `window` once and passes it to every channel.

- [ ] **Step 1: Write the failing tests**

In `tests/date-window.test.mjs`:

```js
test('runBatch --all missing channels.json gives a hint', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'window-'));
  await assert.rejects(
    () => runBatch({ listPath: join(dir, 'channels.json'), allChannels: true, outDir: dir, count: 100, delay: 0, fresh: false, days: 90, since: null }, { scrapeChannel: async () => assert.fail('must not scrape') }),
    /channels\.example\.json/,
  );
  assert.deepEqual(await readdir(dir), []);
});

test('runBatch passes one window to every channel and labels partials', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'window-'));
  const list = join(dir, 'list.json');
  await writeFile(list, JSON.stringify(['https://t.me/aachan', 'https://t.me/bbchan']));
  const calls = [];
  const result = await runBatch(
    { listPath: list, allChannels: false, outDir: dir, count: 100, delay: 0, fresh: false, days: 90, since: null },
    {
      now: () => Date.parse('2026-12-12T12:00:00Z'),
      scrapeChannel: async (opts) => {
        calls.push(opts);
        return {
          stopped: opts.channel === 'bbchan',
          title: 't',
          posts: [{ id: 1, iso: '2026-12-11T00:00:00.000Z', url: `https://t.me/${opts.channel}/1`, views: '', reactions: [], media: [], links: [], hints: { title: '', company: '', salary: '', location: '' }, contacts: { phones: [], emails: [], mentions: [] }, text: 'x' }],
          mode: opts.window.label,
          paths: null,
          undatedCount: 0,
        };
      },
    },
  );
  assert.equal(calls[0].window.key, 'days:90');
  assert.equal(calls[0].window.cutoffMs, calls[1].window.cutoffMs);
  assert.equal(result.exitCode, 130);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `node --test tests/date-window.test.mjs tests/batch-list.test.mjs`
Expected: FAIL — `runBatch` ignores `days`.

- [ ] **Step 3: Implement**

`runBatch`: `const now = deps.now ?? Date.now; const window = resolveWindow(args, now());` once, before the channel loop; pass `window` into every `scrape({...})` call. Use `result.mode` for the success `mode`. Partial text:

```js
const mode = result.stopped
  ? window
    ? `частично: ${result.posts.length} постов, остановлено пользователем`
    : `частично: ${result.posts.length} из ${limit}, остановлено пользователем`
  : result.mode;
```

When `statFn(args.listPath)` fails and `args.allChannels` is true, throw `Файл channels.json не найден. Скопируйте channels.example.json в channels.json или укажите --list <файл>.` instead of the generic message.

`main`: `const window = resolveWindow(args, Date.now());`, pass it to `scrapeChannel`, and use the same partial-text rule for the single-channel `_partial` snapshot. Both `main` and `runBatch` log `Постов без даты: N (оставлены, проверить период нельзя).` when `result.undatedCount > 0`.

- [ ] **Step 4: Run to verify they pass**

Run: `node --test tests/date-window.test.mjs tests/batch-list.test.mjs`
Expected: PASS (all tests green).

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/date-window.test.mjs
git commit -m "feat: run date windows for single and batch dumps"
```

---

### Task 4: Usage and README

**Files:**
- Modify: `start.mjs` (`usage`), `README.md`
- Test: `tests/date-window.test.mjs`

**Interfaces:**
- Consumes: final CLI shape from Tasks 1–3.
- Produces: documentation only.

- [ ] **Step 1: Write the failing assertions**

```js
import { usage } from '../start.mjs';

test('usage documents --all, --days and --since', () => {
  const text = usage();
  assert.match(text, /--all/);
  assert.match(text, /все каналы из channels\.json/);
  assert.match(text, /--days/);
  assert.match(text, /--since/);
  assert.match(text, /последние 90 дней|--days 90/);
  assert.match(text, /node start\.mjs --all --days 90/);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `node --test tests/date-window.test.mjs`
Expected: FAIL — usage has no `--all`/`--days`.

- [ ] **Step 3: Update `usage()` and README**

`usage()` command block becomes:

```text
  node start.mjs <канал> [сколько|all] [--out папка] [--delay мс] [--fresh]
  node start.mjs <канал> --days 90 | --since 2026-09-13 [--out папка]
  node start.mjs --list <файл> [сколько] [--days N | --since ГГГГ-ММ-ДД]
  node start.mjs --all [сколько] [--days N | --since ГГГГ-ММ-ДД]
```

Add an options line: `--all  все каналы из channels.json (то же, что --list channels.json)`; `--days N  все посты за последние N суток`; `--since ГГГГ-ММ-ДД  все посты с этой даты (00:00 UTC)`. Add examples `node start.mjs --all --days 90` and `node start.mjs progjob --since 2026-09-13`. Keep the existing sentence that `all` is for one channel and note that `--all` with a channel name is a mistake with a hint.

README changes, same content:
- Section 2/3: add the `--all --days 90` quick command and state in bold that **`--all` скачивает все каналы из `channels.json`** (not `--list`).
- Section 4 command table: rows for `--days 90`, `--since 2026-09-13`, `--all`, `--all --days 90`, `--list … --days 90`.
- Section 5: one paragraph — an interrupted window run resumes the same window; changing the window starts the channel over; `--fresh` recomputes.
- Section 8: `--days` counts rolling 24 h; `--since` is 00:00 UTC; posts without a date are kept and reported; no per-channel windows.
- Section 9 errors table: bad `--days`/`--since` values, `--all` with a channel, missing `channels.json`.

- [ ] **Step 4: Run to verify it passes**

Run: `node --test tests/date-window.test.mjs tests/batch-list.test.mjs tests/telegram-links.test.mjs`
Expected: PASS, full suite green.

- [ ] **Step 5: Commit**

```bash
git add start.mjs README.md tests/date-window.test.mjs
git commit -m "docs: document date windows and --all"
```

---

### Task 5: Live smoke run

**Files:** none.

- [ ] **Step 1: One channel, small window**

Run: `node start.mjs progjob --days 2 --out tmp-smoke`
Expected: a file in `tmp-smoke/`, header `# Постов: N (последние 2 дня)`, and every card's date within the last 2 days.

- [ ] **Step 2: `--since` and the batch path**

Run: `node start.mjs --all --since 2026-12-10 --out tmp-smoke-all`
Expected: it starts with `[1/N] @front_end_dev` (first channel of `channels.json`) and writes into `tmp-smoke-all/<stamp>/`. Stop it with Ctrl+C after 2–3 channels; the printed summary must name the same window.

- [ ] **Step 3: Clean up**

`Remove-Item -Recurse -Force tmp-smoke, tmp-smoke-all` and confirm `git status --short` shows only tracked changes.

- [ ] **Step 4: Report**

Summarize counts, date ranges, and anything surprising. No commit.
