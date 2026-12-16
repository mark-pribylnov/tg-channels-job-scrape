# JSON Channel List Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `node start.mjs --list` read a JSON channel list, including the flat-link shape `["https://t.me/workvc"]`, and reject every non-JSON list file.

**Architecture:** Replace the line-based `readChannelList` with a JSON parser that flattens both the flat-link array and the Chrome-console `{source, channels}` shape into the existing `{name, raw}` entries. `runBatch` and checkpoint/output code stay unchanged. `parseArgs` rejects a `--list` path that does not end in `.json`.

**Tech Stack:** Node.js 18+, ES modules, `node:test`, no dependencies.

**Spec:** `docs/superpowers/specs/2026-12-11-json-channel-list-design.md`

## Global Constraints

- Node.js 18+; no npm dependencies.
- `--list` accepts only files whose name ends in `.json` (case-insensitive).
- Documented JSON shape is `["https://t.me/workvc", "https://t.me/workayte"]`.
- The console-object shape `[{"source": "...", "channels": [...]}]` is also accepted; `source` is ignored.
- All user-facing text stays Russian.
- Batch output stays Markdown-only in a new `<out>/YYYY-MM-DD_HHMM` folder; checkpoint paths and exit codes do not change.
- `start.mjs` stays a single file.

## Review Focus

- A `.txt` path must fail in `parseArgs` before any network request or output folder.
- Invalid JSON must print a specific Russian error and create no folder.
- An array of `{source, channels}` objects must use `channels` and ignore `source`.
- One invalid entry must not stop the valid entries; a share URL must not become `@share`.
- The README and `--help` must say JSON only and show `channels.json`, not `channels.txt`.

---

### Task 1: JSON list parser

**Files:**
- Modify: `start.mjs` (`readChannelList`, around lines 97-122; add `SHARE_LINK_RE` near `CHANNEL_RE` at line 38)
- Test: `tests/batch-list.test.mjs` (replace the existing `readChannelList` test at lines 24-34)

**Interfaces:**
- Consumes: existing `normalizeChannel(input)`, `CHANNEL_RE`.
- Produces: `readChannelList(text: string) -> { channels: Array<{name: string, raw: string}>, failures: Array<{raw: string, reason: string}>, skipped: Array<{raw: string, name: string}>, ignored: Array<{raw: string, reason: string}> }`

- [ ] **Step 1: Write the failing parser tests**

Replace the first test in `tests/batch-list.test.mjs` with these tests:

```js
test('readChannelList parses a flat array of t.me links', () => {
  const text = JSON.stringify(['https://t.me/WorkVc', 't.me/workayte', 'workvc']);
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['WorkVc', 'workayte']);
  assert.equal(result.skipped.length, 1);
  assert.equal(result.skipped[0].raw, 'workvc');
  assert.equal(result.skipped[0].name, 'WorkVc');
});

test('readChannelList reads channels from console objects and ignores source', () => {
  const text = JSON.stringify([
    { source: 'https://example.com/list', channels: ['https://t.me/a1b2', 'https://t.me/c3d4'] },
  ]);
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['a1b2', 'c3d4']);
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.ignored, []);
  assert.deepEqual(
    readChannelList('{"channels":["https://t.me/workvc"]}').channels.map((c) => c.name),
    ['workvc'],
  );
});

test('readChannelList ignores share links', () => {
  const text = JSON.stringify([
    'https://t.me/share/url?url=https%3A%2F%2Fexample.com&text=hi',
    'https://t.me/workvc',
  ]);
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['workvc']);
  assert.equal(result.ignored.length, 1);
  assert.equal(result.ignored[0].raw, 'https://t.me/share/url?url=https%3A%2F%2Fexample.com&text=hi');
});

test('readChannelList reports bad entries and keeps going', () => {
  const text = JSON.stringify(['no', 42, { channels: [7] }, 'https://t.me/workvc']);
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['workvc']);
  assert.equal(result.failures.length, 3);
  assert.equal(result.failures[0].reason, 'Не похоже на имя канала: "no". Пример: workvc');
  assert.equal(result.failures[1].reason, 'Элемент списка должен быть строкой-ссылкой на канал.');
});

test('readChannelList rejects invalid JSON and a wrong top-level shape', () => {
  assert.throws(() => readChannelList('not json'), /Файл списка должен быть корректным JSON:/);
  const shape = 'Файл списка должен быть массивом ссылок t.me/<канал> или объектом с полем channels.';
  assert.throws(() => readChannelList('{"foo":1}'), { message: shape });
  assert.throws(() => readChannelList('null'), { message: shape });
});
```

- [ ] **Step 2: Run the parser tests and verify they fail**

Run: `node --test tests/batch-list.test.mjs`
Expected: FAIL — the old line parser rejects the JSON text or returns the wrong entries.

- [ ] **Step 3: Implement `readChannelList`**

Add next to `CHANNEL_RE`:

```js
const SHARE_LINK_RE = /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/share(?:[/?#]|$)/i;
const BAD_SHAPE = 'Файл списка должен быть массивом ссылок t.me/<канал> или объектом с полем channels.';
```

Implementation algorithm:

1. Strip a leading BOM, then `JSON.parse`. On a parse error, throw
   `Файл списка должен быть корректным JSON: ${err.message}`.
2. Build a flat `entries` array. If the top level is an array: push string
   items as-is; for an object item with an array `channels`, push every item
   of `channels`; push any other item as-is so it fails validation. If the
   top level is an object with an array `channels`, use that array. Otherwise
   throw `BAD_SHAPE`.
3. For each entry: a non-string pushes
   `{ raw: JSON.stringify(entry), reason: 'Элемент списка должен быть строкой-ссылкой на канал.' }`;
   a trimmed empty string is ignored; a `SHARE_LINK_RE` match pushes
   `{ raw, reason: 'ссылка «Поделиться», не канал' }` to `ignored`.
4. Normalize with `normalizeChannel`, validate with `CHANNEL_RE`, deduplicate
   case-insensitively into `seen`, and fill `channels`/`skipped`/`failures`
   exactly as the old loop did.
5. Return `{ channels, failures, skipped, ignored }`.

- [ ] **Step 4: Run the parser tests and verify they pass**

Run: `node --test tests/batch-list.test.mjs`
Expected: the five parser tests PASS. Other tests may still fail because they use `.txt` fixtures.

- [ ] **Step 5: Commit the parser**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "feat: parse the channel list from JSON"
```

---

### Task 2: JSON-only CLI, batch summary, and help

**Files:**
- Modify: `start.mjs` (`ONE_MODE_ERROR` line 37, `parseArgs` lines 124-176, `printBatchSummary` lines 709-720, `runBatch` lines 820-903, `usage` lines 40-84)
- Test: `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: `readChannelList` from Task 1.
- Produces: `parseArgs` accepts `--list X.json` and rejects other extensions; `runBatch` returns and prints `ignored` entries; `usage()` documents JSON.

- [ ] **Step 1: Write the failing CLI and batch tests**

Update existing tests so every `.txt` path becomes `.json`, and change every list file written in tests to JSON content. Use `JSON.stringify([...])` for the contents. Then add:

```js
test('parseArgs accepts only a .json list file', () => {
  const ok = parseArgs(['--list', 'channels.JSON']);
  assert.equal(ok.listPath, 'channels.JSON');
  assert.throws(() => parseArgs(['--list', 'channels.txt']), {
    message: '--list принимает только JSON-файл (.json): channels.txt',
  });
});

test('runBatch reports ignored share links without failing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-share-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify([
    'https://t.me/share/url?url=x',
    'https://t.me/workvc',
  ]), 'utf8');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => sampleResult(channel),
  });
  assert.equal(result.exitCode, 0);
  assert.equal(result.succeeded, 1);
  assert.equal(result.ignored.length, 1);
  assert.deepEqual(await readdir(result.runFolder), ['workvc.md']);
});

test('runBatch rejects invalid JSON before creating a folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-json-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, 'not json', 'utf8');
  await assert.rejects(
    () => runBatch(batchArgs(dir, listPath), { scrapeChannel: async () => sampleResult('x') }),
    /Файл списка должен быть корректным JSON:/,
  );
  assert.deepEqual(await readdir(dir), ['channels.json']);
});
```

In the `usage` test, replace `assert.match(text, /channels\.example\.txt/)` with:

```js
assert.match(text, /channels\.example\.json/);
assert.match(text, /только JSON/i);
```

- [ ] **Step 2: Run tests and verify the new ones fail**

Run: `node --test tests/batch-list.test.mjs`
Expected: FAIL — `.txt` is still accepted, `ignored` is not returned, and help still names the text file.

- [ ] **Step 3: Implement the CLI and summary changes**

In `parseArgs`, inside the `--list` branch after the missing-path check:

```js
if (!/\.json$/i.test(path)) {
  throw new Error(`--list принимает только JSON-файл (.json): ${path}`);
}
```

Change `ONE_MODE_ERROR` to name `channels.json`. Change the missing-path
message to `--list требует путь к JSON-файлу со списком каналов.` and update
its test accordingly.

In `printBatchSummary`, add `ignored = []` to the destructured argument and
print each ignored entry before failures:

```js
for (const item of ignored) console.log(`Пропущено (${item.reason}): ${item.raw}`);
```

In every `printBatchSummary(...)` call and every `runBatch` return inside
`runBatch`, pass and return `ignored: parsed.ignored`.

In `usage()`, replace the text-list wording with JSON wording:

- usage line stays `node start.mjs --list <файл> [сколько] ...`;
- `<файл>` description: `JSON-список: массив ссылок вида "https://t.me/канал".`;
- sample line: `Образец: channels.example.json. Скопируйте его в channels.json.`;
- state `Принимается только JSON; файлы .txt не читаются.`
- example stays `node start.mjs --list channels.json`.

- [ ] **Step 4: Run all tests and verify they pass**

Run: `node --test tests/batch-list.test.mjs`
Expected: PASS (all tests).

- [ ] **Step 5: Commit the CLI changes**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "feat: accept only a JSON channel list"
```

---

### Task 3: JSON example, README, and ignore rule

**Files:**
- Create: `channels.example.json`
- Delete: `channels.example.txt`
- Modify: `README.md` (sections 3, 4, 9, 10 and the opening paragraph)
- Modify: `.gitignore` (add `channels.json`)
- Test: `tests/batch-list.test.mjs` (replace the README/example test at lines 275-287)

**Interfaces:**
- Consumes: the JSON format and CLI from Tasks 1-2.
- Produces: docs and example that match the shipped behavior.

- [ ] **Step 1: Write the failing docs test**

Replace the existing README/example test with:

```js
test('readme and the example JSON tell a new user what to run', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  const example = JSON.parse(await readFile(new URL('../channels.example.json', import.meta.url), 'utf8'));
  const ignore = await readFile(new URL('../.gitignore', import.meta.url), 'utf8');
  assert.deepEqual(example, ['https://t.me/workvc', 'https://t.me/workayte']);
  assert.match(readme, /## 3\. Несколько каналов/);
  assert.match(readme, /node start\.mjs --list channels\.json/);
  assert.match(readme, /только JSON/i);
  assert.match(readme, /channels\.example\.json/);
  assert.doesNotMatch(readme, /channels\.example\.txt|channels\.txt/);
  assert.match(readme, /results\/workayte\//);
  assert.match(ignore, /^channels\.json$/m);
});
```

Also remove every assertion that a `.txt` list exists, and update the header
of the test file if it mentions text lists.

- [ ] **Step 2: Run the docs test and verify it fails**

Run: `node --test tests/batch-list.test.mjs`
Expected: FAIL — `channels.example.json` does not exist and README still says `channels.txt`.

- [ ] **Step 3: Add the example and update the docs**

Create `channels.example.json`:

```json
[
  "https://t.me/workvc",
  "https://t.me/workayte"
]
```

Delete `channels.example.txt`.

In `.gitignore`, add a `channels.json` line below `results/`.

Update `README.md`:

- Opening paragraph: "одного или всего списка" stays, but call the list JSON.
- Section 3 `Несколько каналов`:
  - command `copy channels.example.json channels.json`;
  - show the exact JSON block from `channels.example.json`;
  - say `Принимается только JSON. Файлы .txt не читаются.`;
  - say each item is a link like `https://t.me/имя`;
  - note that a console dump with `source` and `channels` also works and
    `source` is ignored;
  - change every command to `node start.mjs --list channels.json`;
  - keep the run-folder and agent instructions unchanged.
- Section 4 command block and table: use `channels.json` everywhere.
- Section 9 troubleshooting:
  - `--list принимает только JSON-файл (.json)` → rename the file to `.json`;
  - `Файл списка должен быть корректным JSON` → check quotes and commas;
  - `В списке нет каналов` → add links to the JSON array.
- Section 10 files table: `channels.example.json` replaces the `.txt` row;
  add `channels.json` as the person's own list (not committed).

- [ ] **Step 4: Run all tests and the help output**

Run: `node --test tests/batch-list.test.mjs`
Expected: PASS.

Run: `node start.mjs --help`
Expected: output mentions `channels.example.json`, `channels.json`, and only
JSON; no `channels.txt`.

- [ ] **Step 5: Commit the docs**

```bash
git add README.md .gitignore channels.example.json tests/batch-list.test.mjs
git rm channels.example.txt
git commit -m "docs: describe the JSON-only channel list"
```

---

## Self-Review

- Spec coverage: parser rules (Task 1), `.json`-only CLI and summary
  (Task 2), docs/example/ignore rule (Task 3). Verification commands are in
  each task and match the spec.
- Types: `readChannelList`'s `{channels, failures, skipped, ignored}` shape is
  used unchanged in `runBatch` and tests.
- Review Focus: each line has a test in the owning task (`.txt` rejection,
  invalid JSON, console objects, bad entries/share links, docs wording).
- No unresolved placeholders or undefined functions.

## Update 2026-12-12

- `channels.json` is now role-grouped and carries per-channel `sources`; the parser still reads only `channels`.
- `sources` is provenance: it lets a re-scan update only scanned pages, prune only channels with no sources left, and avoid duplicates. `start.mjs` ignores it; the file-size increase is metadata.
- `scripts/extract-telegram-links.mjs` updates role-group `sources`, prunes channels that lose their last source, and adds new channels to `role: unclassified`.
- The verified `dead` group is protected from automatic pruning.
- The legacy `{ source, channels }` merge behavior is unchanged; new tests cover both modes.
- `evidence/channel-sources.json` preserves the previous source-grouped list for reference.
- `evidence/` contains the proof artifacts; `start.mjs` does not read them.
- Maintenance tooling lives in `scripts/`; methodology is in `docs/manuals/channel-classification.ru.md`.

