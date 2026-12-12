# Batch channel list Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Download the latest posts from every public channel in a text file with one command, and write one Markdown file per channel into a new folder.

**Architecture:** `start.mjs` stays the only tool. Pure helpers parse the list, name the run folder, and choose checkpoint files. `runBatch` walks the list and writes Markdown. The existing page loop moves into `scrapeChannel` so a single channel still writes `.md`, `.jsonl`, and `.csv`.

**Tech Stack:** Node.js 18+, no packages. Tests use the built-in `node:test` runner.

## Global Constraints

- The list is a plain text file, one channel per line. JSON is not used.
- Every channel in a batch uses the same post count. The default is 100.
- A batch writes Markdown only. It does not write `.jsonl` or `.csv`.
- Each batch run creates a new folder named with the UTC date and time.
- A channel that fails does not stop the rest of the list.
- There is no index file and no combined file. The agent reads the `.md` files in the run folder.
- A single-channel command stays as it is today, including its `.jsonl` and `.csv` files.
- User-facing docs stay in Russian, in `README.md` and in `node start.mjs --help`.
- No new dependencies.
- This folder is not a git repository. Do not run `git init`. Do not commit.

## File structure

- `start.mjs` — list parsing, run folders, batch checkpoints, scraping, Markdown output, `--help`.
- `tests/batch-list.test.mjs` — `node:test` checks for the helpers and for `runBatch` with a fake scraper.
- `channels.example.txt` — sample list a person copies to `channels.txt`. The tool only reads list files.
- `README.md` — Russian instructions, with the batch path in section 3.

---

### Task 1: List parser and `--list` arguments

**Files:**
- Create: `tests/batch-list.test.mjs`
- Modify: `start.mjs` (`parseArgs`, new `readChannelList`, exports)

**Interfaces:**
- Consumes: `normalizeChannel(input: string): string`
- Produces:
  - `readChannelList(text: string): { channels: { name: string, raw: string }[], failures: { raw: string, reason: string }[], skipped: { raw: string, name: string }[] }`
  - `parseArgs(argv: string[]): { channel: string, count: number | null, all: boolean, outDir: string, delay: number, help: boolean, fresh: boolean, listPath: string | null }`
  - `ONE_MODE_ERROR` string: `Используйте один режим: либо канал, либо --list channels.txt [сколько].`

- [ ] **Step 1: Write the failing test**

Create `tests/batch-list.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readChannelList, parseArgs, ONE_MODE_ERROR } from '../start.mjs';

test('readChannelList ignores comments and keeps the first spelling', () => {
  const text = '\uFEFFworkvc\n\n  # comment\n@workvc\nhttps://t.me/WorkAyte\nno\n';
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['workvc', 'WorkAyte']);
  assert.equal(result.skipped.length, 1);
  assert.equal(result.skipped[0].raw, '@workvc');
  assert.equal(result.skipped[0].name, 'workvc');
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].raw, 'no');
  assert.equal(result.failures[0].reason, 'Не похоже на имя канала: "no". Пример: workvc');
});

test('parseArgs accepts a list path and a count', () => {
  const args = parseArgs(['--list', 'channels.txt', '200', '--out', 'dumps', '--fresh']);
  assert.equal(args.listPath, 'channels.txt');
  assert.equal(args.count, 200);
  assert.equal(args.outDir, 'dumps');
  assert.equal(args.fresh, true);
  assert.equal(args.channel, '');
  assert.equal(args.all, false);
});

test('parseArgs keeps the single-channel form', () => {
  const args = parseArgs(['workvc', 'all']);
  assert.equal(args.listPath, null);
  assert.equal(args.channel, 'workvc');
  assert.equal(args.all, true);
  assert.equal(args.count, null);
});

test('parseArgs rejects a second mode', () => {
  assert.throws(() => parseArgs(['workvc', '--list', 'channels.txt']), { message: ONE_MODE_ERROR });
  assert.throws(() => parseArgs(['--list', 'channels.txt', 'all']), { message: ONE_MODE_ERROR });
  assert.throws(() => parseArgs(['--list', 'channels.txt', '--all']), { message: ONE_MODE_ERROR });
  assert.throws(() => parseArgs(['--list']), { message: '--list требует путь к файлу со списком каналов.' });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/batch-list.test.mjs`

Expected: FAIL because `readChannelList` and `ONE_MODE_ERROR` are not exported.

- [ ] **Step 3: Implement the parser**

Add this constant next to `usage`:

```js
const ONE_MODE_ERROR = 'Используйте один режим: либо канал, либо --list channels.txt [сколько].';
const CHANNEL_RE = /^[a-z0-9_]{4,}$/i;
```

Replace `parseArgs` with:

```js
function parseArgs(argv) {
  const out = {
    channel: '',
    count: null,
    all: false,
    outDir: 'out',
    delay: DEFAULT_DELAY,
    help: false,
    fresh: false,
    listPath: null,
  };
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--all') out.all = true;
    else if (a === '--fresh') out.fresh = true;
    else if (a === '--limit') out.count = Number(argv[++i]);
    else if (a === '--list') {
      const path = argv[++i];
      if (!path || path.startsWith('-')) throw new Error('--list требует путь к файлу со списком каналов.');
      out.listPath = path;
    } else if (a === '--out' || a === '-o') out.outDir = argv[++i] ?? '';
    else if (a === '--delay') out.delay = Number(argv[++i]);
    else if (a.startsWith('-')) throw new Error(`Неизвестная опция: ${a}`);
    else positional.push(a);
  }

  if (out.listPath) {
    if (out.all || positional.length > 1) throw new Error(ONE_MODE_ERROR);
    if (positional.length === 1) {
      if (!/^\d+$/.test(positional[0])) throw new Error(ONE_MODE_ERROR);
      out.count = Number(positional[0]);
    }
  } else {
    out.channel = positional[0] ?? '';
    const second = positional[1];
    if (second !== undefined) {
      if (/^(all|все)$/i.test(second)) out.all = true;
      else out.count = Number(second);
    }
  }

  if (out.count !== null && (!Number.isFinite(out.count) || out.count <= 0)) {
    throw new Error('Количество постов должно быть положительным числом (или "all").');
  }
  if (!Number.isFinite(out.delay) || out.delay < 0) {
    throw new Error('--delay должен быть числом миллисекунд.');
  }
  if (!out.outDir) throw new Error('--out не может быть пустым.');
  return out;
}
```

Add `readChannelList` immediately after `normalizeChannel`:

```js
function readChannelList(text) {
  const channels = [];
  const failures = [];
  const skipped = [];
  const seen = new Map();
  const body = String(text).replace(/^\uFEFF/, '');

  for (const line of body.split(/\r?\n/)) {
    const raw = line.trim();
    if (!raw || raw.startsWith('#')) continue;
    const name = normalizeChannel(raw);
    if (!CHANNEL_RE.test(name)) {
      failures.push({ raw, reason: `Не похоже на имя канала: "${raw}". Пример: workvc` });
      continue;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) {
      skipped.push({ raw, name: seen.get(key) });
      continue;
    }
    seen.set(key, name);
    channels.push({ name, raw });
  }

  return { channels, failures, skipped };
}
```

Change the export line to:

```js
export { analyze, extractContacts, normalizeChannel, parseArgs, readChannelList, ONE_MODE_ERROR };
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/batch-list.test.mjs`

Expected: PASS, 4 tests.

- [ ] **Step 5: Do not commit**

Do not run `git init` or `git commit`.

---

### Task 2: Run folder and batch checkpoint names

**Files:**
- Modify: `tests/batch-list.test.mjs`
- Modify: `start.mjs` (`pickRunFolder`, `checkpointPaths`, `clearCheckpoint`, exports)

**Interfaces:**
- Consumes: `join` from `node:path`, existing `exists`
- Produces:
  - `pickRunFolder(parent: string, now: Date, existsFn?: (path: string) => Promise<boolean>): Promise<string>`
  - `checkpointPaths(outDir: string, channel: string, kind?: 'single' | 'batch'): { dir: string, posts: string, state: string }`
  - `clearCheckpoint(paths: { posts: string, state: string }): Promise<void>`

- [ ] **Step 1: Write the failing test**

Append to `tests/batch-list.test.mjs`:

```js
import { join } from 'node:path';
import { mkdtemp, mkdir, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pickRunFolder, checkpointPaths, clearCheckpoint } from '../start.mjs';

const missing = (path) => access(path).then(() => false).catch(() => true);

test('pickRunFolder uses UTC and _2 when the stamp exists', async () => {
  const now = new Date('2026-11-30T22:59:00.000Z');
  const first = join('out', '2026-11-30_2259');
  const folder = await pickRunFolder('out', now, async (path) => path === first);
  assert.equal(folder, join('out', '2026-11-30_2259_2'));
});

test('batch checkpoints are separate from single-channel checkpoints', () => {
  const single = checkpointPaths('out', 'workvc');
  const batch = checkpointPaths('out', 'workvc', 'batch');
  assert.equal(single.posts, join('out', '.partial', 'workvc.posts.jsonl'));
  assert.equal(single.state, join('out', '.partial', 'workvc.state.json'));
  assert.equal(batch.posts, join('out', '.partial', 'workvc.batch.posts.jsonl'));
  assert.equal(batch.state, join('out', '.partial', 'workvc.batch.state.json'));
});

test('clearCheckpoint removes only the paths it is given', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-ck-'));
  await mkdir(join(dir, '.partial'), { recursive: true });
  const batch = checkpointPaths(dir, 'workvc', 'batch');
  const single = checkpointPaths(dir, 'workvc');
  await writeFile(batch.posts, 'batch');
  await writeFile(batch.state, '{}');
  await writeFile(single.posts, 'single');
  await writeFile(single.state, '{}');
  await clearCheckpoint(batch);
  assert.equal(await missing(batch.posts), true);
  assert.equal(await missing(single.posts), false);
  assert.equal(await missing(single.state), false);
});
```

Merge the new imports into the existing import block at the top of the test file. Do not leave a second `import { test }` in the middle of the file.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/batch-list.test.mjs`

Expected: FAIL because `pickRunFolder` is not exported. The four tests from Task 1 still pass.

- [ ] **Step 3: Implement the folder and checkpoint helpers**

Add `pickRunFolder` directly after `pickBase`:

```js
async function pickRunFolder(parent, now, existsFn = exists) {
  const ymd = now.toISOString().slice(0, 10);
  const hm = now.toISOString().slice(11, 16).replace(':', '');
  const base = join(parent, `${ymd}_${hm}`);
  if (!(await existsFn(base))) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = join(parent, `${ymd}_${hm}_${n}`);
    if (!(await existsFn(candidate))) return candidate;
  }
  throw new Error(`Нет свободной папки для запуска: ${base}`);
}
```

Replace `checkpointPaths` with:

```js
function checkpointPaths(outDir, channel, kind = 'single') {
  const dir = join(outDir, '.partial');
  const suffix = kind === 'batch' ? '.batch' : '';
  return {
    dir,
    posts: join(dir, `${channel}${suffix}.posts.jsonl`),
    state: join(dir, `${channel}${suffix}.state.json`),
  };
}
```

Add `clearCheckpoint` next to `rmQuiet`:

```js
async function clearCheckpoint(paths) {
  await rmQuiet(paths.posts);
  await rmQuiet(paths.state);
}
```

In the single-channel success path inside `main`, replace the pair of `rmQuiet(paths.posts)` and `rmQuiet(paths.state)` with `await clearCheckpoint(paths);`. Leave `rmdir(paths.dir)` as it is. `rmdir` fails when the directory is not empty, which keeps another channel's checkpoint files.

Change the export line to:

```js
export {
  analyze,
  extractContacts,
  normalizeChannel,
  parseArgs,
  readChannelList,
  ONE_MODE_ERROR,
  pickRunFolder,
  checkpointPaths,
  clearCheckpoint,
};
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/batch-list.test.mjs`

Expected: PASS, 7 tests.

- [ ] **Step 5: Do not commit**

Do not run `git init` or `git commit`.

---

### Task 3: Batch runner with a fake scraper

**Files:**
- Modify: `tests/batch-list.test.mjs`
- Modify: `start.mjs` (imports, `writeMarkdownFile`, `printBatchSummary`, `runBatch`, exports)

**Interfaces:**
- Consumes: `readChannelList`, `pickRunFolder`, `checkpointPaths`, `clearCheckpoint`, `buildMarkdown`
- Produces:
  - `runBatch(args, deps?) => Promise<{ exitCode: number, succeeded: number, failures: { raw: string, reason: string }[], skipped: { raw: string, name: string }[], runFolder: string | null, interrupted: boolean }>`
  - `deps.scrapeChannel` optional. Default is the real `scrapeChannel` added in Task 4. Tests always pass a fake.
  - `deps.stat` optional. Default is `fs.stat`.

- [ ] **Step 1: Write the failing test**

Append these tests to `tests/batch-list.test.mjs`. Add `readdir` to the existing `node:fs/promises` import.

```js
import { runBatch } from '../start.mjs';

function sampleResult(channel, extra = {}) {
  return {
    stopped: false,
    title: 'Канал',
    posts: [
      {
        id: 1,
        iso: '2026-11-30T00:00:00.000Z',
        url: `https://t.me/${channel}/1`,
        views: '10',
        reactions: [],
        media: [],
        links: [],
        hints: { title: 'Dev', company: '', salary: '', location: '' },
        contacts: { phones: [], emails: [], mentions: [] },
        text: `текст ${channel}`,
      },
    ],
    mode: 'последние 5',
    paths: null,
    ...extra,
  };
}

function batchArgs(dir, listPath, extra = {}) {
  return { listPath, outDir: dir, count: 5, delay: 0, fresh: false, ...extra };
}

test('runBatch writes markdown for successes and keeps going after a failure', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-run-'));
  const listPath = join(dir, 'channels.txt');
  await writeFile(listPath, 'bad\ngood\n@good\n', 'utf8');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => {
      if (channel === 'bad') throw new Error('нет превью');
      return sampleResult(channel);
    },
  });
  assert.equal(result.exitCode, 1);
  assert.equal(result.succeeded, 1);
  assert.equal(result.failures.some((f) => f.raw === 'bad'), true);
  assert.equal(result.skipped.length, 1);
  const files = await readdir(result.runFolder);
  assert.deepEqual(files, ['good.md']);
  const md = await readFile(join(result.runFolder, 'good.md'), 'utf8');
  assert.match(md, /текст good/);
  assert.match(md, /последние 5/);
});

test('runBatch creates no folder when every channel fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-none-'));
  const listPath = join(dir, 'channels.txt');
  await writeFile(listPath, 'bad\n', 'utf8');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async () => {
      throw new Error('нет превью');
    },
  });
  assert.equal(result.exitCode, 1);
  assert.equal(result.runFolder, null);
  assert.deepEqual(await readdir(dir), ['channels.txt']);
});

test('runBatch stops on an interrupted channel and keeps its checkpoint', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-stop-'));
  const listPath = join(dir, 'channels.txt');
  await writeFile(listPath, 'one\ntwo\n', 'utf8');
  const paths = checkpointPaths(dir, 'one', 'batch');
  await mkdir(paths.dir, { recursive: true });
  await writeFile(paths.posts, 'kept');
  await writeFile(paths.state, '{}');
  let calls = 0;
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => {
      calls++;
      return sampleResult(channel, { stopped: true });
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.exitCode, 130);
  assert.equal(result.interrupted, true);
  const md = await readFile(join(result.runFolder, 'one.md'), 'utf8');
  assert.match(md, /остановлено пользователем/);
  assert.equal(await missing(paths.posts), false);
});

test('runBatch deletes a finished channel checkpoint and leaves the single-channel one', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-done-'));
  const listPath = join(dir, 'channels.txt');
  await writeFile(listPath, 'good\n', 'utf8');
  const batch = checkpointPaths(dir, 'good', 'batch');
  const single = checkpointPaths(dir, 'good');
  await mkdir(batch.dir, { recursive: true });
  await writeFile(batch.posts, 'batch');
  await writeFile(batch.state, '{}');
  await writeFile(single.posts, 'single');
  await writeFile(single.state, '{}');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => sampleResult(channel),
  });
  assert.equal(result.exitCode, 0);
  assert.equal(await missing(batch.posts), true);
  assert.equal(await missing(batch.state), true);
  assert.equal(await missing(single.posts), false);
  assert.equal(await missing(single.state), false);
});

test('runBatch --fresh clears the batch checkpoint before scraping', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-fresh-'));
  const listPath = join(dir, 'channels.txt');
  await writeFile(listPath, 'good\n', 'utf8');
  const batch = checkpointPaths(dir, 'good', 'batch');
  const single = checkpointPaths(dir, 'good');
  await mkdir(batch.dir, { recursive: true });
  await writeFile(batch.posts, 'batch');
  await writeFile(single.posts, 'single');
  let seenDuringScrape = null;
  await runBatch(batchArgs(dir, listPath, { fresh: true }), {
    scrapeChannel: async ({ channel }) => {
      seenDuringScrape = await missing(batch.posts);
      return sampleResult(channel);
    },
  });
  assert.equal(seenDuringScrape, true);
  assert.equal(await missing(single.posts), false);
});

test('an invalid list line fails the run and still saves the valid channel', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-line-'));
  const listPath = join(dir, 'channels.txt');
  await writeFile(listPath, 'no\nworkvc\n', 'utf8');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => sampleResult(channel),
  });
  assert.equal(result.exitCode, 1);
  assert.equal(result.succeeded, 1);
  assert.equal(result.failures[0].raw, 'no');
  assert.deepEqual(await readdir(result.runFolder), ['workvc.md']);
});

test('runBatch rejects a missing file, a directory, and an empty list', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-badlist-'));
  await assert.rejects(
    () => runBatch(batchArgs(dir, join(dir, 'missing.txt')), { scrapeChannel: async () => sampleResult('x') }),
    { message: `Файл списка не найден: ${join(dir, 'missing.txt')}` },
  );
  await mkdir(join(dir, 'adir'));
  await assert.rejects(
    () => runBatch(batchArgs(dir, join(dir, 'adir')), { scrapeChannel: async () => sampleResult('x') }),
    { message: `--list должен быть файлом: ${join(dir, 'adir')}` },
  );
  const empty = join(dir, 'empty.txt');
  await writeFile(empty, '# nothing\n\n', 'utf8');
  await assert.rejects(
    () => runBatch(batchArgs(dir, empty), { scrapeChannel: async () => sampleResult('x') }),
    { message: 'В списке нет каналов.' },
  );
});
```

Move `import { runBatch }` up with the other imports from `../start.mjs`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/batch-list.test.mjs`

Expected: FAIL because `runBatch` is not exported. Earlier tests still pass.

- [ ] **Step 3: Implement `runBatch`**

Change the `node:fs/promises` import to:

```js
import { mkdir, writeFile, access, appendFile, readFile, readdir, unlink, rmdir, stat } from 'node:fs/promises';
```

Change the `node:path` import to:

```js
import { join, resolve, dirname } from 'node:path';
```

Add these functions before `main`:

```js
async function writeMarkdownFile(filePath, payload) {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, buildMarkdown(payload), 'utf8');
}

function printBatchSummary({ succeeded, failures, runFolder, skipped, interrupted }) {
  if (interrupted) console.log('\nОстановлено пользователем.');
  console.log(`Готово: ${succeeded} каналов, ${failures.length} с ошибкой.`);
  if (runFolder) console.log(`Папка: ${runFolder}`);
  for (const skip of skipped) console.log(`Пропущен повтор @${skip.name} (${skip.raw}).`);
  if (failures.length) {
    console.log('Ошибки:');
    for (const failure of failures) {
      console.log(`  ${failure.raw}: ${failure.reason.replace(/\s*\n\s*/g, ' ')}`);
    }
  }
}

async function runBatch(args, deps = {}) {
  const scrape = deps.scrapeChannel ?? scrapeChannel;
  const statFn = deps.stat ?? stat;

  let listStat = null;
  try {
    listStat = await statFn(args.listPath);
  } catch {
    throw new Error(`Файл списка не найден: ${args.listPath}`);
  }
  if (!listStat.isFile()) throw new Error(`--list должен быть файлом: ${args.listPath}`);

  const text = await readFile(args.listPath, 'utf8');
  const parsed = readChannelList(text);
  if (parsed.channels.length === 0) {
    printBatchSummary({
      succeeded: 0,
      failures: parsed.failures,
      runFolder: null,
      skipped: parsed.skipped,
      interrupted: false,
    });
    throw new Error('В списке нет каналов.');
  }

  const limit = args.count ?? 100;
  const failures = [...parsed.failures];
  let succeeded = 0;
  let runFolder = null;

  for (let i = 0; i < parsed.channels.length; i++) {
    if (stopping) {
      printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, interrupted: true });
      return { exitCode: 130, succeeded, failures, skipped: parsed.skipped, runFolder, interrupted: true };
    }

    const name = parsed.channels[i].name;
    console.log(`\n[${i + 1}/${parsed.channels.length}] @${name}`);
    const paths = checkpointPaths(args.outDir, name, 'batch');
    if (args.fresh) await clearCheckpoint(paths);

    try {
      const result = await scrape({
        channel: name,
        limit,
        all: false,
        outDir: args.outDir,
        delay: args.delay,
        fresh: false,
        checkpointKind: 'batch',
      });

      if (!runFolder) runFolder = await pickRunFolder(args.outDir, new Date());
      const mode = result.stopped
        ? `частично: ${result.posts.length} из ${limit}, остановлено пользователем`
        : `последние ${limit}`;
      await writeMarkdownFile(join(runFolder, `${name}.md`), {
        channel: name,
        title: result.title,
        posts: result.posts,
        mode,
      });
      succeeded++;

      if (result.stopped) {
        printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, interrupted: true });
        return { exitCode: 130, succeeded, failures, skipped: parsed.skipped, runFolder, interrupted: true };
      }

      await clearCheckpoint(paths);
    } catch (err) {
      console.error(`  ${name}: ${String(err.message).replace(/\s*\n\s*/g, ' ')}`);
      failures.push({ raw: name, reason: err.message });
      if (stopping) {
        printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, interrupted: true });
        return { exitCode: 130, succeeded, failures, skipped: parsed.skipped, runFolder, interrupted: true };
      }
    }
  }

  const exitCode = failures.length ? 1 : 0;
  printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, interrupted: false });
  return { exitCode, succeeded, failures, skipped: parsed.skipped, runFolder, interrupted: false };
}
```

`runBatch` calls `scrapeChannel` only when a test does not inject `deps.scrapeChannel`. Add a temporary function so this task's tests can load the module. Task 4 replaces it with the real scraper:

```js
async function scrapeChannel() {
  throw new Error('scrapeChannel is not wired yet');
}
```

Add `runBatch` to the export list.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/batch-list.test.mjs`

Expected: PASS, 14 tests. `runBatch` does not set `process.exitCode`.

- [ ] **Step 5: Do not commit**

Do not run `git init` or `git commit`.

---

### Task 4: Real scraper, help text, and the command entry

**Files:**
- Modify: `tests/batch-list.test.mjs`
- Modify: `start.mjs` (`usage`, `scrapeChannel`, `main`)

**Interfaces:**
- Consumes: `runBatch`, `checkpointPaths`, `clearCheckpoint`, `writeOutputs`, `pickBase`, `decorate`, `fetchPage`, `parsePosts`
- Produces: `scrapeChannel({ channel, limit, all, outDir, delay, fresh, checkpointKind }) => Promise<{ stopped: boolean, title: string, posts: object[], mode: string, paths: object }>`
- `usage(): string` includes the `--list` command.

- [ ] **Step 1: Write the failing test**

Append:

```js
import { usage } from '../start.mjs';

test('usage tells a new user how to run a list', () => {
  const text = usage();
  assert.match(text, /--list <файл> \[сколько\]/);
  assert.match(text, /Используйте один режим/);
  assert.match(text, /только Markdown/);
  assert.match(text, /channels\.example\.txt/);
});
```

Add `usage` to the import from `../start.mjs`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/batch-list.test.mjs`

Expected: FAIL because `usage` is not exported, or the new phrases are missing.

- [ ] **Step 3: Replace `usage`, replace the temporary `scrapeChannel`, and slim `main`**

Replace `usage` with:

```js
function usage() {
  return `Качает посты публичного Telegram-канала и делает файл, готовый для ИИ.
Один канал — три файла. Список каналов — папка Markdown-файлов для агента.

  node start.mjs <канал> [сколько|all] [--out папка] [--delay мс] [--fresh]
  node start.mjs --list <файл> [сколько] [--out папка] [--delay мс] [--fresh]

  <канал>   @name, name, t.me/name, t.me/s/name или полная ссылка
  [сколько] число последних постов (по умолчанию 100) или "all" — все посты одного канала
  <файл>    текстовый список: одно имя канала на строку. Пустые строки и строки с # пропускаются.
            Образец: channels.example.txt. Скопируйте его в channels.txt.

Примеры:
  node start.mjs workvc
  node start.mjs workvc 300
  node start.mjs workvc all
  node start.mjs --list channels.txt
  node start.mjs --list channels.txt 200 --out dumps

Один канал (три файла):
  out/<канал>_<ГГГГ-ММ-ДД>.md      — главный файл для ИИ
  out/<канал>_<ГГГГ-ММ-ДД>.jsonl   — те же данные машинно
  out/<канал>_<ГГГГ-ММ-ДД>.csv     — короткий список вакансий

Список каналов (только Markdown, новая папка на каждый запуск):
  out/<ГГГГ-ММ-ДД_ЧЧММ>/<канал>.md
  Ошибочный канал не останавливает остальные. В конце печатается папка для агента.
  Используйте один режим: либо канал, либо --list. "all" для списка не принимается.

Опции:
  --list FILE   файл со списком каналов
  --out DIR     папка для файлов (по умолчанию out). Для списка это родитель новой папки.
  --delay MS    пауза между запросами страниц (по умолчанию ${DEFAULT_DELAY} мс)
  --fresh       начать заново, не продолжая с сохранённого места
  --help        эта справка

Прерывание и продолжение:
  Ctrl+C останавливает скрипт после текущей страницы и запоминает прогресс.
  Повтор той же команды продолжает прерванный канал. Для списка готовые каналы
  скачиваются снова в новую папку. --fresh начинает каналы этого режима заново.

В каждом посте сохраняется полный текст (источник истины) + подсказки
(должность, компания, зарплата, локация), просмотры, реакции, медиа,
контакты и ссылки. Работает только с каналами, у которых открыто
веб-превью t.me/s/<канал>. Закрытые чаты не поддерживаются.`;
}
```

Replace the temporary `scrapeChannel` with the real one. Do not name a local variable `fresh` inside this function: the parameter `fresh` means `--fresh`.

```js
async function scrapeChannel({ channel, limit, all = false, outDir, delay, fresh, checkpointKind = 'single' }) {
  const numericLimit = all ? Infinity : limit;
  const mode = all ? 'весь архив' : `последние ${numericLimit}`;
  const baseUrl = `https://t.me/s/${channel}`;
  const paths = checkpointPaths(outDir, channel, checkpointKind);
  const started = Date.now();

  let checkpoint = null;
  if (fresh) await clearCheckpoint(paths);
  else checkpoint = await loadCheckpoint(paths);

  const seen = new Map();
  let title = '';
  let nextBefore = null;

  if (checkpoint) {
    for (const post of checkpoint.posts) seen.set(post.id, post);
    title = checkpoint.state.title || '';
    nextBefore = checkpoint.state.nextBefore ?? null;
    console.log(`Найден сохранённый прогресс @${channel}: ${seen.size} ${postsWord(seen.size)} уже скачано. Продолжаю...`);
  }

  console.log(`Канал: @${channel} | ${mode}`);

  if (checkpoint && nextBefore && seen.size < numericLimit) {
    try {
      const html = await fetchPage(baseUrl);
      if (!title) title = decodeEntities(html.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? '');
      const newest = parsePosts(html).filter((post) => !seen.has(post.id));
      for (const post of newest) seen.set(post.id, post);
      if (newest.length) {
        await appendCheckpointPosts(paths, newest);
        console.log(`  Добавлено ${newest.length} новых постов, опубликованных после остановки.`);
      }
    } catch {
      // network hiccup: the checkpoint is still usable
    }
  }

  let url = nextBefore ? `${baseUrl}?before=${nextBefore}` : baseUrl;
  let pages = 0;
  let prevCursor = null;
  const stopAfterPages = Number(process.env.START_STOP_AFTER_PAGES || 0) || 0;

  while (seen.size < numericLimit && !stopping) {
    let html;
    try {
      html = await fetchPage(url);
    } catch (err) {
      if (pages === 0 && !checkpoint) throw new Error(`Не удалось открыть ${baseUrl}: ${err.message}`);
      console.log(`  Ошибка на странице ${pages + 1} (${err.message}), сохраняю что есть.`);
      break;
    }

    const pagePosts = parsePosts(html);
    pages++;
    if (!title) title = decodeEntities(html.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? '');
    if (pages === 1 && pagePosts.length === 0 && !checkpoint) throw new Error(noPreviewMessage(channel));

    const freshPosts = pagePosts.filter((post) => !seen.has(post.id));
    for (const post of freshPosts) seen.set(post.id, post);

    const cursor = html.match(/data-before="(\d+)"/)?.[1];
    if (cursor) nextBefore = cursor;

    await appendCheckpointPosts(paths, freshPosts);
    await saveCheckpointState(paths, {
      channel,
      title,
      nextBefore,
      count: seen.size,
      mode,
      startedAt: checkpoint?.state.startedAt ?? new Date(started).toISOString(),
      updatedAt: new Date().toISOString(),
    });

    if (stopAfterPages && pages >= stopAfterPages) stopping = true;

    const oldest = seen.size ? [...seen.values()].reduce((min, post) => (post.id < min.id ? post : min)) : null;
    console.log(
      `Страница ${pages}: +${freshPosts.length} (всего ${seen.size})` +
        (oldest ? `, скачаны посты начиная с ${fmtDate(oldest.iso)}` : '') +
        (cursor ? '' : ' — конец архива'),
    );

    if (seen.size >= numericLimit || pagePosts.length === 0 || !cursor || cursor === prevCursor) break;
    prevCursor = cursor;
    url = `${baseUrl}?before=${cursor}`;
    if (delay > 0 && !stopping) await sleep(delay);
  }

  const allPosts = [...seen.values()].sort((a, b) => a.id - b.id);
  const raw = numericLimit === Infinity ? allPosts : allPosts.slice(-numericLimit);
  if (raw.length === 0) throw new Error('Сообщений не найдено.');

  return { stopped: stopping, title, posts: decorate(raw, channel), mode, paths };
}
```

Replace `main` with:

```js
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || (!args.channel && !args.listPath)) {
    console.log(usage());
    process.exit(args.help ? 0 : 1);
  }

  process.on('SIGINT', handleSignal);
  process.on('SIGTERM', handleSignal);

  if (args.listPath) {
    const result = await runBatch(args);
    process.exitCode = result.exitCode;
    return;
  }

  const channel = normalizeChannel(args.channel);
  if (!/^[a-z0-9_]{4,}$/i.test(channel)) {
    throw new Error(`Не похоже на имя канала: "${args.channel}". Пример: workvc`);
  }

  const limit = args.all ? Infinity : args.count ?? 100;
  const started = Date.now();
  const result = await scrapeChannel({
    channel,
    limit,
    all: args.all,
    outDir: args.outDir,
    delay: args.delay,
    fresh: args.fresh,
    checkpointKind: 'single',
  });

  const now = new Date();
  const scrapedAt = now.toISOString();
  const range = { from: result.posts[0].iso, to: result.posts.at(-1).iso };
  await mkdir(args.outDir, { recursive: true });

  if (result.stopped) {
    const ymd = now.toISOString().slice(0, 10);
    const partialBase = join(args.outDir, `${channel}_${ymd}_partial`);
    await writeOutputs(partialBase, {
      channel,
      title: result.title,
      posts: result.posts,
      mode: `частично: ${result.posts.length} из ${args.all ? 'всех' : limit}, остановлено пользователем`,
      scrapedAt,
      range,
    });
    console.log(`\nОстановлено. Уже скачано ${result.posts.length} постов.`);
    console.log(`Промежуточный результат: ${partialBase}.md`);
    console.log('Продолжить с того же места: запустите ту же команду снова.');
    console.log('Начать канал заново: добавьте --fresh.');
    process.exitCode = 130;
    return;
  }

  const base = await pickBase(args.outDir, channel, now);
  await writeOutputs(base, {
    channel,
    title: result.title,
    posts: result.posts,
    mode: result.mode,
    scrapedAt,
    range,
  });
  await clearCheckpoint(result.paths);
  await rmdir(result.paths.dir).catch(() => {});
  await removePartials(args.outDir, channel);

  const vacancies = result.posts.filter((p) => p.hints.title && (p.hints.location || p.hints.salary)).length;
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  console.log(`\nГотово за ${seconds} c: ${result.posts.length} постов, вакансий (по разбору): ${vacancies}`);
  console.log(`Диапазон: ${fmtDate(result.posts[0].iso)} → ${fmtDate(result.posts.at(-1).iso)}`);
  console.log(`\nФайлы:\n  ${base}.md      <- давать ИИ\n  ${base}.jsonl\n  ${base}.csv`);
}
```

Set the export list to exactly this and delete any leftover temporary `scrapeChannel`:

```js
export {
  analyze,
  extractContacts,
  normalizeChannel,
  parseArgs,
  readChannelList,
  ONE_MODE_ERROR,
  pickRunFolder,
  checkpointPaths,
  clearCheckpoint,
  runBatch,
  usage,
};
```

Batch runs pass `fresh: false` into `scrapeChannel` because `runBatch` already cleared the batch checkpoint when `--fresh` was set. Single-channel runs pass `args.fresh` through, so `--fresh` still clears `<channel>.posts.jsonl` and `<channel>.state.json` only.

- [ ] **Step 4: Run the tests and the syntax check**

Run: `node --check start.mjs && node --test tests/batch-list.test.mjs && node start.mjs --help`

Expected: syntax check prints nothing, 15 tests pass, and the help text contains `node start.mjs --list <файл> [сколько]`.

- [ ] **Step 5: Do not commit**

Do not run `git init` or `git commit`.

---

### Task 5: User docs and a live check

**Files:**
- Create: `channels.example.txt`
- Modify: `README.md`
- Modify: `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: the `--list` command from Task 4
- Produces: a Russian README section 3 and the example list file

- [ ] **Step 1: Write the failing test**

Append:

```js
import { readFile as readText } from 'node:fs/promises';

test('readme and the example list tell a new user what to run', async () => {
  const readme = await readText(new URL('../README.md', import.meta.url), 'utf8');
  const example = await readText(new URL('../channels.example.txt', import.meta.url), 'utf8');
  assert.match(readme, /## 3\. Несколько каналов/);
  assert.match(readme, /node start\.mjs --list channels\.txt/);
  assert.match(readme, /Прочитай все файлы \.md в папке out\/2026-11-30_2259 и найди подходящие вакансии\. Дай ссылки на посты\./);
  assert.match(readme, /## 11\. Файлы проекта/);
  assert.match(example, /^workvc$/m);
  assert.match(example, /^workayte$/m);
});
```

Use the existing `readFile` import if it is already imported from `node:fs/promises`. Do not import `readFile` twice.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/batch-list.test.mjs`

Expected: FAIL because `channels.example.txt` does not exist or the README has no section 3 with that title.

- [ ] **Step 3: Write the example list and update the README**

Create `channels.example.txt`:

```text
# Список публичных каналов: одно имя на строку.
# Подходят workvc, @workvc, t.me/workvc и полная ссылка.
# Строки с # и пустые строки пропускаются.
# Скопируй этот файл в channels.txt и впиши свои каналы.

workvc
workayte
```

In `README.md`, replace the opening paragraph with:

```markdown
Одна команда скачивает посты публичного Telegram-канала — одного или всего
списка — и сохраняет их так, чтобы файлы можно было сразу отдать ИИ:
«выдели зарплату и локацию», «выдели должность и локацию», «найди Python и удалёнку» —
что попросишь.
```

Leave the next paragraph, about the full post text, as it is.

Insert this section after section 2 (Быстрый старт) and before the current commands section. The inner fences are part of the README text:

~~~~markdown
## 3. Несколько каналов

Для пачки каналов нужен текстовый файл. Скопируй образец и впиши свои имена:

```powershell
copy channels.example.txt channels.txt
```

В `channels.txt` — одно имя на строку. Пустые строки и строки, которые начинаются с `#`, пропускаются. Подходят `workvc`, `@workvc`, `t.me/workvc` и полная ссылка.

Скачай последние 100 постов каждого канала:

```powershell
node start.mjs --list channels.txt
```

Команда создаёт новую папку и кладёт в неё только Markdown, по файлу на канал:

```text
out/2026-11-30_2259/workvc.md
out/2026-11-30_2259/workayte.md
```

Дата и время в имени папки — UTC. Старые файлы в `out/` в эту папку не попадают. `.jsonl` и `.csv` при запуске списка не пишутся: их по-прежнему создаёт команда для одного канала.

Если канал закрытый, не существует или строка не похожа на имя, команда пишет ошибку и идёт дальше. В конце она печатает, сколько каналов сохранено, сколько с ошибкой, и путь к папке.

Этот путь отдаёшь агенту. Например:

```text
Прочитай все файлы .md в папке out/2026-11-30_2259 и найди подходящие вакансии. Дай ссылки на посты.
```

Другое количество постов, своя папка или запуск без старого прогресса:

```powershell
node start.mjs --list channels.txt 200
node start.mjs --list channels.txt --out dumps
node start.mjs --list channels.txt --fresh
```

`all` для списка не работает. Весь архив по-прежнему скачивается по одному каналу.

Если прервать команду через Ctrl+C, повтор той же команды продолжает прерванный канал и заново скачивает уже законченные каналы в новую папку.
~~~~

Renumber the later headings by one:

- `## 3. Команды` → `## 4. Команды`
- `## 4. Прервать длинный канал и потом продолжить` → `## 5. Прервать длинный канал и потом продолжить`
- `## 5. Что внутри `.md` (главный файл для ИИ)` → `## 6. Что внутри `.md` (главный файл для ИИ)`
- `## 6. Как спрашивать ИИ` → `## 7. Как спрашивать ИИ`
- `## 7. JSONL и CSV` → `## 8. JSONL и CSV`
- `## 8. Что ожидать и ограничения` → `## 9. Что ожидать и ограничения`
- `## 9. Если что-то не работает` → `## 10. Если что-то не работает`
- `## 10. Файлы проекта` → `## 11. Файлы проекта`

In section 4, replace the usage line with:

```text
node start.mjs <канал> [сколько|all] [--out папка] [--delay мс] [--fresh]
node start.mjs --list <файл> [сколько] [--out папка] [--delay мс] [--fresh]
```

Add these rows to that section's table, after the single-channel rows and before the help row:

```markdown
| несколько каналов, по 100 постов | `node start.mjs --list channels.txt` |
| то же, по 200 постов | `node start.mjs --list channels.txt 200` |
| список в свою папку | `node start.mjs --list channels.txt --out dumps` |
| список заново, без старого прогресса | `node start.mjs --list channels.txt --fresh` |
```

In section 7 (Как спрашивать ИИ), add this bullet after the single-file examples:

```markdown
- Для папки со многими каналами: «Прочитай все файлы .md в папке out/2026-11-30_2259 и найди подходящие вакансии. Дай ссылки на посты.»
```

In section 10 (Если что-то не работает), add these rows:

```markdown
| «Файл списка не найден» | Проверить путь. Список — это `channels.txt`, его делают копией `channels.example.txt` |
| «В списке нет каналов» | В файле только комментарии или пустые строки. Добавить имена каналов |
| Один канал с ошибкой, остальные скачались | Так и задумано. Команда заканчивается с кодом 1 и пишет, какой канал не открылся |
```

In section 11 (Файлы проекта), add these rows:

```markdown
| `channels.example.txt` | образец списка каналов. Скопируй в `channels.txt` |
| `out/<дата>_<время>/*.md` | результат списка: один Markdown на канал |
```

Keep the closing sentence that `start.mjs` is enough to run the tool. Add under it:

```markdown
Для списка каналов положи рядом свой `channels.txt`.
```

- [ ] **Step 4: Run the doc test**

Run: `node --test tests/batch-list.test.mjs`

Expected: PASS, 16 tests.

- [ ] **Step 5: Live check against public channels**

Create a temporary list and parent folder:

```bash
dir=$(mktemp -d)
printf 'workvc\nworkayte\nnosuchchannelzz\n' > "$dir/channels.txt"
node start.mjs --list "$dir/channels.txt" 5 --out "$dir/out" --delay 300
echo "exit:$?"
find "$dir/out" -type f -printf '%P\n' | sort
```

Expected:

- Exit code is 1.
- Two files matching `*/workvc.md` and `*/workayte.md`.
- No `.jsonl` and no `.csv` under `$dir/out`.
- The console contains `nosuchchannelzz` and a folder path.
- `workvc.md` contains `Текст (дословно)`.

Then confirm a single channel still writes three files outside a stamp folder:

```bash
node start.mjs workvc 1 --out "$dir/one" --delay 300
echo "exit:$?"
find "$dir/one" -type f -printf '%f\n' | sort
```

Expected: exit code 0, and exactly three names: `workvc_<YYYY-MM-DD>.md`, `workvc_<YYYY-MM-DD>.jsonl`, `workvc_<YYYY-MM-DD>.csv`.

- [ ] **Step 6: Do not commit**

Do not run `git init` or `git commit`.
