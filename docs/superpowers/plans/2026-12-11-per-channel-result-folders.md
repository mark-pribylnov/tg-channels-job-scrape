# Per-Channel Result Folders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Single-channel runs gather a channel's result files into one `<out>/<channel>/` folder as soon as the channel has more than one file; a lone file stays flat.

**Architecture:** New `organizeChannelResults()` finds the channel's top-level Markdown results and moves them into `join(outDir, channel)` when there are two or more (or when that folder already exists). `main()` calls it after every single-channel write. `pickBase()` and `removePartials()` learn about the channel folder so later runs never overwrite a moved file and stale snapshots are still cleaned. Batch mode is untouched.

**Tech Stack:** Node.js ESM, `node:test`, no dependencies.

**Spec:** `docs/superpowers/specs/2026-12-11-per-channel-result-folders-design.md`

## Global Constraints

- Default output folder is `results/`; `--out` is honored everywhere.
- File names keep the channel prefix inside the folder.
- One file for a channel stays `results/<channel>_<date>.md`.
- Two or more files for a channel live in `results/<channel>/`.
- `_partial` snapshots count as files.
- Batch (`--list`) output stays `results/<stamp>/<channel>.md`, unchanged.
- The channel's result pattern is anchored to the date, so channel `work` does not capture `work_vc` files.
- User-facing text is Russian, consistent with the existing file.

## Review Focus

- A later run whose date-name already exists only inside `results/<channel>/` must pick a different name, not overwrite the moved file (`pickBase`).
- Ctrl+C snapshot plus an existing full file groups both; finishing the run must remove the stale `_partial` from inside the folder (`removePartials`).
- Channels whose names share a prefix (`work` vs `work_vc`) must not steal each other's files.
- `--out dumps` must create `dumps/<channel>/`, not `results/<channel>/`.
- A folder that later holds one file is not dissolved back into a flat file.

---

### Prerequisite: Commit the existing Markdown-only change

**Files:**
- Commit: `.gitignore`, `README.md`, `start.mjs`, `tests/batch-list.test.mjs`

The working tree already contains the finished Markdown-only output change (17 tests pass). Commit it first so this plan's commits contain only folder work. If the human partner prefers it uncommitted, skip this task and expect the folder commits to include those edits.

- [ ] **Step 1: Verify the baseline passes**

Run: `node --test tests\batch-list.test.mjs`
Expected: PASS, 17 tests.

- [ ] **Step 2: Commit the baseline**

```bash
git add .gitignore README.md start.mjs tests/batch-list.test.mjs
git commit -m "feat: write only markdown output"
```

---

### Task 1: Group a channel's result files

**Files:**
- Modify: `start.mjs` (imports; new helpers next to `pickBase`)
- Test: `tests/batch-list.test.mjs`

**Interfaces:**
- Produces: `findChannelResults(outDir, channel) -> Promise<string[]>` — top-level file paths for this channel, sorted by nothing.
- Produces: `organizeChannelResults(outDir, channel) -> Promise<{ folder: string|null, moved: string[] }>`. `folder` is `join(outDir, channel)` when the channel now has a folder, otherwise `null`. `moved` holds the new paths of files that were moved.
- `channelFileRe(channel)` returns `^<escaped channel>_\d{4}-\d{2}-\d{2}(?:_\d{4}(?:_\d+)?)?(?:_partial)?\.md$`.
- `organizeChannelResults` decision: move when `files.length >= 2` or `exists(join(outDir, channel))`; otherwise return `{ folder: null, moved: [] }`.

- [ ] **Step 1: Add the failing tests**

Append to `tests/batch-list.test.mjs`, and add `organizeChannelResults` to the `../start.mjs` import list. Also add this helper near `missing`:

```js
const names = (dir) => readdir(dir).then((items) => items.sort());
```

```js
test('a channel with one result stays a single file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-one-'));
  await writeFile(join(dir, 'workvc_2026-12-11.md'), 'one');
  const result = await organizeChannelResults(dir, 'workvc');
  assert.deepEqual(result, { folder: null, moved: [] });
  assert.deepEqual(await names(dir), ['workvc_2026-12-11.md']);
});

test('two results for a channel move into its folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-two-'));
  await writeFile(join(dir, 'workayte_2026-12-11.md'), 'a');
  await writeFile(join(dir, 'workayte_2026-12-11_1745.md'), 'b');
  const result = await organizeChannelResults(dir, 'workayte');
  assert.equal(result.folder, join(dir, 'workayte'));
  assert.deepEqual(await names(dir), ['workayte']);
  assert.deepEqual(await names(join(dir, 'workayte')), [
    'workayte_2026-12-11.md',
    'workayte_2026-12-11_1745.md',
  ]);
});

test('a partial snapshot counts as a second file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-partial-'));
  await writeFile(join(dir, 'workayte_2026-12-11.md'), 'full');
  await writeFile(join(dir, 'workayte_2026-12-11_partial.md'), 'part');
  await organizeChannelResults(dir, 'workayte');
  assert.deepEqual(await names(join(dir, 'workayte')), [
    'workayte_2026-12-11.md',
    'workayte_2026-12-11_partial.md',
  ]);
});

test('a new result joins an existing channel folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-existing-'));
  await mkdir(join(dir, 'workayte'));
  await writeFile(join(dir, 'workayte', 'workayte_2026-12-11.md'), 'a');
  await writeFile(join(dir, 'workayte_2026-12-11_1745.md'), 'b');
  const result = await organizeChannelResults(dir, 'workayte');
  assert.equal(result.folder, join(dir, 'workayte'));
  assert.deepEqual(await names(dir), ['workayte']);
  assert.deepEqual(await names(join(dir, 'workayte')), [
    'workayte_2026-12-11.md',
    'workayte_2026-12-11_1745.md',
  ]);
});

test('a longer channel name does not capture a shorter one', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-prefix-'));
  await writeFile(join(dir, 'work_2026-12-11.md'), 'a');
  await writeFile(join(dir, 'work_2026-12-11_1745.md'), 'b');
  await writeFile(join(dir, 'work_vc_2026-12-11.md'), 'other');
  await organizeChannelResults(dir, 'work');
  assert.deepEqual(await names(dir), ['work', 'work_vc_2026-12-11.md']);
  assert.deepEqual(await names(join(dir, 'work')), [
    'work_2026-12-11.md',
    'work_2026-12-11_1745.md',
  ]);
});

test('an existing folder is kept when it holds one file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-keep-'));
  await mkdir(join(dir, 'workvc'));
  await writeFile(join(dir, 'workvc', 'workvc_2026-12-11.md'), 'a');
  const result = await organizeChannelResults(dir, 'workvc');
  assert.equal(result.folder, join(dir, 'workvc'));
  assert.deepEqual(await names(dir), ['workvc']);
  assert.deepEqual(await names(join(dir, 'workvc')), ['workvc_2026-12-11.md']);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests\batch-list.test.mjs`
Expected: FAIL — `organizeChannelResults` is not exported / not defined.

- [ ] **Step 3: Implement the helpers in `start.mjs`**

Add `basename` to the `node:path` import and `rename` to the `node:fs/promises` import. Then add, next to `pickBase`:

```js
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function channelFileRe(channel) {
  return new RegExp(
    `^${escapeRe(channel)}_\\d{4}-\\d{2}-\\d{2}(?:_\\d{4}(?:_\\d+)?)?(?:_partial)?\\.md$`,
  );
}

async function findChannelResults(outDir, channel) {
  const re = channelFileRe(channel);
  let entries;
  try {
    entries = await readdir(outDir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isFile() && re.test(entry.name))
    .map((entry) => join(outDir, entry.name));
}

async function organizeChannelResults(outDir, channel) {
  const folder = join(outDir, channel);
  const files = await findChannelResults(outDir, channel);
  if (files.length < 2 && !(await exists(folder))) return { folder: null, moved: [] };
  await mkdir(folder, { recursive: true });
  const moved = [];
  for (const file of files) {
    const target = join(folder, basename(file));
    await rename(file, target);
    moved.push(target);
  }
  return { folder, moved };
}
```

Add `findChannelResults` and `organizeChannelResults` to the export list.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests\batch-list.test.mjs`
Expected: PASS, 23 tests.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "feat: group a channel's result files"
```

---

### Task 2: Never overwrite a moved file, clean partials in the folder

**Files:**
- Modify: `start.mjs` (`pickBase`, `removePartials`, exports)
- Test: `tests/batch-list.test.mjs`

**Interfaces:**
- `pickBase(outDir, channel, now, existsFn = exists) -> Promise<string>` — returns the base path (no `.md`). A candidate counts as taken when `<candidate>.md` exists at the top level **or** inside `join(outDir, channel)`.
- `removePartials(outDir, channel) -> Promise<void>` — deletes `<channel>_*_partial.md` from both the top level and `join(outDir, channel)`.
- Both are exported for tests.

- [ ] **Step 1: Add the failing tests**

Add `pickBase` and `removePartials` to the `../start.mjs` import list, then append:

```js
test('pickBase avoids a name that exists only in the channel folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pickbase-folder-'));
  await mkdir(join(dir, 'workvc'));
  await writeFile(join(dir, 'workvc', 'workvc_2026-12-11.md'), 'a');
  const now = new Date('2026-12-11T10:20:00.000Z');
  assert.equal(await pickBase(dir, 'workvc', now), join(dir, 'workvc_2026-12-11_1020'));
});

test('pickBase still avoids a name at the top level', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pickbase-top-'));
  await writeFile(join(dir, 'workvc_2026-12-11.md'), 'a');
  const now = new Date('2026-12-11T10:20:00.000Z');
  assert.equal(await pickBase(dir, 'workvc', now), join(dir, 'workvc_2026-12-11_1020'));
});

test('removePartials cleans the top level and the channel folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rm-partials-'));
  await mkdir(join(dir, 'workvc'));
  await writeFile(join(dir, 'workvc_2026-12-11_partial.md'), 'p');
  await writeFile(join(dir, 'workvc', 'workvc_2026-12-11_partial.md'), 'p');
  await writeFile(join(dir, 'workvc_2026-12-11.md'), 'full');
  await writeFile(join(dir, 'workvc', 'workvc_2026-12-11.md'), 'full');
  await removePartials(dir, 'workvc');
  assert.deepEqual(await names(dir), ['workvc', 'workvc_2026-12-11.md']);
  assert.deepEqual(await names(join(dir, 'workvc')), ['workvc_2026-12-11.md']);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests\batch-list.test.mjs`
Expected: FAIL — `pickBase` / `removePartials` not exported, or the folder case is missed.

- [ ] **Step 3: Update `pickBase` and `removePartials`**

Change the signature to `pickBase(outDir, channel, now, existsFn = exists)`. Replace the single `exists` check with a `taken(name)` helper that checks `join(outDir, name + '.md')` and `join(outDir, channel, name + '.md')`, and use it for the plain name, the `_HHMM` name, and the `_n` loop.

Replace `removePartials` with a loop over `[outDir, join(outDir, channel)]`; in each directory, delete entries whose name starts with `` `${channel}_` `` and contains `_partial.`; ignore a missing directory with `catch`.

Export both functions.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests\batch-list.test.mjs`
Expected: PASS, 26 tests.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "fix: keep grouped results from being overwritten"
```

---

### Task 3: Group after every single-channel write

**Files:**
- Modify: `start.mjs` (header comment, `usage()`, `main()`)
- Test: `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: `organizeChannelResults(outDir, channel)`, `removePartials(outDir, channel)` from Tasks 1–2.
- `main()` prints the path where the file actually ended up.

- [ ] **Step 1: Add the failing usage test**

Append:

```js
test('usage explains the per-channel folder', () => {
  assert.match(usage(), /results\/<канал>\//);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test tests\batch-list.test.mjs`
Expected: FAIL — help does not mention `results/<канал>/`.

- [ ] **Step 3: Update `usage()` and the header comment**

Under the `Один канал (один файл):` block add this line:

```text
  Если файлов у канала больше одного, все они лежат в results/<канал>/.
```

In the top-of-file `// Output` comment, add one line saying multiple runs of one channel end up in `results/<channel>/`, while a single result stays a flat file.

- [ ] **Step 4: Wire grouping into `main()`**

In the `result.stopped` branch, after `writeOutputs(partialBase, ...)`:

```js
const organized = await organizeChannelResults(args.outDir, channel);
const partialPath = organized.folder
  ? join(organized.folder, `${basename(partialBase)}.md`)
  : `${partialBase}.md`;
```

Print `partialPath` in the existing `Промежуточный результат:` line.

In the final branch, after `await removePartials(args.outDir, channel);`:

```js
const organized = await organizeChannelResults(args.outDir, channel);
const filePath = organized.folder
  ? join(organized.folder, `${basename(base)}.md`)
  : `${base}.md`;
```

Print `filePath` in the existing `Файл:` line instead of `${base}.md`.

- [ ] **Step 5: Run the tests and syntax check**

Run: `node --test tests\batch-list.test.mjs`
Expected: PASS, 27 tests.

Run: `node --check start.mjs`
Expected: no output.

- [ ] **Step 6: Commit**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "feat: group results after a single-channel run"
```

---

### Task 4: Document the folder rule

**Files:**
- Modify: `README.md` (section 4, "Имена файлов"; section 10 table)
- Test: `tests/batch-list.test.mjs`

- [ ] **Step 1: Add the failing README assertions**

In `readme and the example list tell a new user what to run`, add:

```js
assert.match(readme, /results\/workayte\//);
assert.match(readme, /Один файл остаётся файлом/);
```

- [ ] **Step 2: Run to verify it fails**

Run: `node --test tests\batch-list.test.mjs`
Expected: FAIL — README has no folder example.

- [ ] **Step 3: Update README**

In section 4 "Имена файлов", after the existing `_HHMM` example, add:

```text
Как только у одного канала появляется больше одного файла, все его файлы
лежат в отдельной папке канала:

results/workayte/
  workayte_2026-11-29.md
  workayte_2026-11-29_1745.md
  workayte_2026-11-29_1800.md

Один файл остаётся файлом: results/workvc_2026-11-29.md.
Если позже появится второй файл workvc, оба переедут в results/workvc/.
```

In section 10, describe `results/<канал>/` as the folder for a channel with more than one result.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests\batch-list.test.mjs`
Expected: PASS, 27 tests.

- [ ] **Step 5: Commit**

```bash
git add README.md tests/batch-list.test.mjs
git commit -m "docs: describe per-channel result folders"
```

---

### Task 5: Reorganize existing results and verify

**Files:**
- Move: `results/workayte_*.md` into `results/workayte/`
- Keep: `results/workvc_2026-11-29.md` flat

- [ ] **Step 1: Run the helper on the existing channels**

```powershell
node -e "import('./start.mjs').then(async m => { for (const c of ['workayte','workvc']) console.log(c, await m.organizeChannelResults('results', c)); })"
```

Expected: `workayte` prints the folder and 3 moved files; `workvc` prints `{ folder: null, moved: [] }`.

- [ ] **Step 2: Verify the tree**

```powershell
Get-ChildItem results -Recurse -File | Select-Object FullName
```

Expected: `results/workayte/` with the three `workayte_*.md` files, and `results/workvc_2026-11-29.md` still at the top level.

- [ ] **Step 3: Full verification**

```powershell
node --check start.mjs
node --test tests\batch-list.test.mjs
```

Expected: syntax clean, all tests pass.
