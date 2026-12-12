# Empty-Period Reporting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An empty date period is reported as a normal per-channel line (`@channel — нет постов за <период>.`), never as an error, and the user-facing term «окно» becomes «период».

**Architecture:** `scrapeChannel` returns `empty: true` instead of throwing when the filter leaves nothing; `main` and `runBatch` print the status line, clear the checkpoint, and skip file output. `resolveWindow` gains a `phrase` field used by the report lines. The batch summary gains a single extra line when every channel was empty. All other failure paths are unchanged.

**Tech Stack:** Node.js (ESM, no deps), `node:test` + `node:assert/strict`.

**Spec:** `docs/superpowers/specs/2026-12-13-empty-period-reporting-design.md`

## Global Constraints

- All user-facing text is Russian, in the existing README/`usage()` voice.
- The word «ошибка» must not appear in messages that report an empty period. It may remain for real failures (bad list, JSON, network).
- User-facing «окно» is replaced by «период» everywhere: `start.mjs` strings, `usage()`, README, tests, the 2026-12-12 spec and plan.
- Internal identifiers and checkpoint formats stay unchanged (`window`, `windowKey`, `cutoffMs`, `*.state.json`).
- No new exit codes. An empty period does not change the exit code; real failures keep the current codes.
- Docs (`README.md`, `usage()`, tests that pin them) are updated in the same change.
- Tests run with `node --test tests/`.

## Review Focus

- A mixed batch (empty + real failure): the empty channel must not appear under `Ошибки:`, and the exit code must come only from real failures.
- All channels empty: no run folder, and exactly one short summary line after `Готово:`.
- A channel whose posts are all undated must NOT be reported as empty (undated posts are kept).
- `--since` phrasing: `нет постов с 2026-09-13.` (no «за»), and plural forms `1 день` / `2 дня` / `5 дней`.
- Empty period while resuming from a checkpoint: checkpoint is cleared, so the next run does not resume a finished period.

---

### Task 1: `scrapeChannel` returns an empty result instead of throwing

**Files:**
- Modify: `start.mjs:1007-1040` (`scrapeChannel` tail)
- Test: `tests/date-window.test.mjs:136-149`

**Interfaces:**
- Consumes: nothing new.
- Produces: `scrapeChannel(...)` result gains `empty: boolean`. With a period and zero matching posts it resolves to `{ stopped: false, title, posts: [], mode, paths, undatedCount: 0, empty: true }`. Without a period it still rejects with `Не удалось прочитать ни одного сообщения @<channel>.`

- [ ] **Step 1: Rewrite the test**

Replace `test('window with no matching posts throws', ...)` with:

```js
test('window with no matching posts returns an empty result', async () => {
  const base = 'https://t.me/s/test';
  const pages = {
    [base]: htmlPost(99, '2026-11-01T00:00:00+00:00') + htmlPost(100, '2026-11-02T00:00:00+00:00'),
  };
  const outDir = await mkdtemp(join(tmpdir(), 'window-'));
  const result = await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:10', cutoffMs: Date.parse('2026-12-02T00:00:00Z'), label: 'последние 10 дней' }, outDir, delay: 0, fresh: true },
    { fetchPage: pagesFetcher(pages) },
  );
  assert.equal(result.empty, true);
  assert.deepEqual(result.posts, []);
  assert.equal(result.undatedCount, 0);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/date-window.test.mjs`
Expected: FAIL — the call rejects with `Сообщений не найдено.`

- [ ] **Step 3: Implement the empty result**

In `start.mjs`, delete only the `console.log('  Страница старее окна — останавливаюсь.');` line at 1013; keep the `break`.

Replace the throw at 1038 with:

```js
if (raw.length === 0) {
  if (cutoffMs === null) throw new Error(`Не удалось прочитать ни одного сообщения @${channel}.`);
  return { stopped: false, title, posts: [], mode, paths, undatedCount: 0, empty: true };
}
```

and add `empty: false` to the normal return.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/date-window.test.mjs`
Expected: PASS (all tests in the file).

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/date-window.test.mjs
git commit -m "fix: empty date period is not an error in scrapeChannel"
```

---

### Task 2: Report the empty period on the CLI and in the batch summary

**Files:**
- Modify: `start.mjs:250-266` (`resolveWindow`), `start.mjs:1043-1143` (`runBatch`), `start.mjs:1166-1230` (`main`)
- Test: `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: `scrapeChannel` result `empty` and `paths` from Task 1.
- Produces: `resolveWindow(...)` returns `phrase` — `за последние N дней` for `--days`, `с YYYY-MM-DD` for `--since`. `runBatch(...)` return value gains `empty: number` (count of empty channels).

- [ ] **Step 1: Write the failing tests**

Add to `tests/batch-list.test.mjs` (next to `sampleResult`, add a helper):

```js
function emptyResult(channel) {
  return {
    stopped: false,
    title: 'Канал',
    posts: [],
    mode: '',
    paths: checkpointPaths('results', channel, 'batch'),
    undatedCount: 0,
    empty: true,
  };
}
```

Then two tests:

```js
test('runBatch reports an empty period on the channel line and does not fail', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-empty-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['empty', 'good']), 'utf8');
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  const result = await runBatch(batchArgs(dir, listPath, { count: null, days: 1 }), {
    scrapeChannel: async ({ channel }) => (channel === 'empty' ? emptyResult(channel) : sampleResult(channel)),
  });
  console.log = original;
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.failures, []);
  assert.equal(result.empty, 1);
  assert.ok(logs.some((line) => line.includes('@empty — нет постов за последние 1 день.')));
  assert.deepEqual(await readdir(result.runFolder), ['good.md']);
});

test('runBatch prints one summary line when every channel is empty', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-all-empty-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['a', 'b']), 'utf8');
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  const result = await runBatch(batchArgs(dir, listPath, { count: null, days: 1 }), {
    scrapeChannel: async ({ channel }) => emptyResult(channel),
  });
  console.log = original;
  assert.equal(result.exitCode, 0);
  assert.equal(result.runFolder, null);
  assert.equal(result.empty, 2);
  assert.deepEqual(await readdir(dir), ['channels.json']);
  assert.ok(logs.some((line) => line === 'Итог: за последние 1 день постов не было ни в одном из 2 каналов.'));
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/batch-list.test.mjs`
Expected: FAIL — `resolveWindow` has no `phrase`, the empty channel writes `empty.md`, `result.empty` is undefined.

- [ ] **Step 3: Implement**

In `resolveWindow`, add to the `--days` branch:

```js
phrase: `за последние ${days} ${daysWord(days)}`,
```

and to the `--since` branch:

```js
phrase: `с ${since}`,
```

In `runBatch`, add `let emptyCount = 0;` next to `succeeded`. After `const result = await scrape(...)`:

```js
if (result.empty) {
  console.log(`  @${name} — нет постов ${window.phrase}.`);
  emptyCount++;
  succeeded++;
  await clearCheckpoint(paths);
  continue;
}
```

Add `empty: emptyCount` to every `return` object in `runBatch`. After the final `printBatchSummary(...)`, before `return`:

```js
if (emptyCount > 0 && emptyCount === succeeded && failures.length === 0) {
  console.log(`Итог: ${window.phrase} постов не было ни в одном из ${succeeded} каналов.`);
}
```

In `main`, right after `const result = await scrapeChannel(...)`:

```js
if (result.empty) {
  console.log(`@${channel} — нет постов ${window.phrase}.`);
  await clearCheckpoint(result.paths);
  await rmdir(result.paths.dir).catch(() => {});
  return;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "feat: report empty date period as a channel status line"
```

---

### Task 3: Rename «окно» → «период» and clarify the no-access message

**Files:**
- Modify: `start.mjs` (strings at 96, 111, 349, 742-745, 926, 932, 1107, 1181), `README.md` (189, 257, 349-354, 458-462, 471-490), `tests/date-window.test.mjs:51`
- Amend: `docs/superpowers/specs/2026-12-12-date-window-download-design.md:47`, `docs/superpowers/plans/2026-12-12-date-window-download.md:23,114,184,281`

**Interfaces:**
- Consumes: `resolveWindow(...)` `phrase` from Task 2.
- Produces: no new code interface; exact user-facing strings below.

- [ ] **Step 1: Write the failing test**

In `tests/date-window.test.mjs`, change line 51 to:

```js
assert.throws(() => parseArgs(['progjob', '--days', '90', '--since', '2026-09-13']), /один период/);
```

Add a no-access test next to the empty-window test:

```js
test('a page without posts reports no access', async () => {
  const base = 'https://t.me/s/test';
  const outDir = await mkdtemp(join(tmpdir(), 'window-'));
  await assert.rejects(
    () => scrapeChannel(
      { channel: 'test', limit: 100, all: false, window: null, outDir, delay: 0, fresh: true },
      { fetchPage: async () => '<html></html>' },
    ),
    /Нет доступа: у канала @test нет открытого веб-превью/,
  );
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/date-window.test.mjs`
Expected: FAIL — the parser says `одно окно`, the preview message starts with `У канала`.

- [ ] **Step 3: Implement the strings**

- `Выберите один период: --days или --since.`
- `usage()`: `--days N ... (период от момента запуска)`; `... продолжает тот же период; если поменять период, канал начнётся заново.` Add after the `--days/--since` paragraph: `Если в выбранном периоде постов нет, печатается "@канал — нет постов за <период>." и запуск продолжается.`
- `Сохранённый прогресс относится к другому периоду (...) — начинаю заново.`
- `Продолжаю период, начатый раньше: ...`
- `Постов без даты: N (оставлены, проверить период нельзя).`
- `noPreviewMessage` becomes:

```js
const noPreviewMessage = (channel) =>
  `Нет доступа: у канала @${channel} нет открытого веб-превью.\n` +
  'Приватный канал/группа, неверное имя или превью отключено.\n' +
  'Такие чаты читаются только со своего аккаунта (MTProto) — скрипт так не умеет.';
```

- README: replace «окно» with «период» in the heading at 349, in 257, 352-354, 458-462; update the error row at 482 to `Выберите один период: --days или --since.`; replace the «нет доступного веб-превью» row with `«Нет доступа: ...»`; add rows for `@канал — нет постов за <период>` (не сбой, расширить период или убрать `--days/--since`) and keep the existing row about one failed channel.
- Amend the 2026-12-12 spec line 47 to say an empty window returns an empty result reported as `@канал — нет постов <период>.`; in the 2026-12-12 plan update the old regex/error text and the sentence about the removed log line.

- [ ] **Step 4: Run all tests**

Run: `node --test tests/`
Expected: PASS.

- [ ] **Step 5: Verify the help text**

Run: `node start.mjs --help`
Expected: no occurrence of «окно»; the empty-period sentence is present.

- [ ] **Step 6: Commit**

```bash
git add start.mjs README.md tests/date-window.test.mjs docs/superpowers/specs/2026-12-12-date-window-download-design.md docs/superpowers/plans/2026-12-12-date-window-download.md
git commit -m "docs: rename date window to period and clarify no-access message"
```
