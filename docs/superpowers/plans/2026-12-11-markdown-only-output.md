# Markdown-Only Output Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Single-channel runs and Ctrl+C snapshots produce only `.md` files; `.jsonl` and `.csv` output is removed.

**Architecture:** `start.mjs` already centralises result writing in `writeOutputs()`. Replace its body with a single Markdown write, delete the now-dead `buildJsonl`/`buildCsv`, and remove the metadata that only fed them. Batch mode already writes Markdown only and is untouched. The internal resume checkpoint (`results/.partial/*.posts.jsonl`) is working state and stays.

**Tech Stack:** Node.js ESM, `node:test`, no dependencies.

**Spec:** Approved short design in the 2026-12-11 conversation (Markdown-only output, delete existing `.jsonl`/`.csv`).

## Global Constraints

- Default results folder is `results/`.
- Batch (`--list`) output remains Markdown only, one `<channel>.md` per run folder.
- Resume checkpoints at `results/.partial/<channel>.posts.jsonl` and `.state.json` keep working.
- `vacancies-to-list.mjs` is out of scope and stays unchanged.
- All user-facing text is Russian, consistent with the existing file.

## Review Focus

- A run with `stopped: true` (Ctrl+C) must write exactly one `_partial.md`, not `.jsonl`/`.csv`.
- A normal single-channel run must leave exactly `<base>.md` in `results/`.
- `--help` and README must not advertise removed files.
- Old `.jsonl`/`.csv` files in `results/` must be gone after cleanup.
- Resume after Ctrl+C must still find its checkpoint.

---

### Task 1: Prove outputs are Markdown-only

**Files:**
- Modify: `start.mjs` (export `writeOutputs`)
- Test: `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: `writeOutputs(base, { channel, title, posts, mode })` — writes `${base}.md`.
- Produces: exported `writeOutputs` for tests.

- [ ] **Step 1: Write the failing test**

```js
test('single-channel outputs are Markdown only', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'md-only-'));
  await writeOutputs(join(dir, 'workvc_2026-12-11'), {
    channel: 'workvc',
    title: 'Канал',
    posts: sampleResult('workvc').posts,
    mode: 'последние 5',
  });
  assert.deepEqual(await readdir(dir), ['workvc_2026-12-11.md']);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests\batch-list.test.mjs`
Expected: FAIL — `writeOutputs` is not exported / three files found.

- [ ] **Step 3: Export `writeOutputs` and write only Markdown**

Change the body to write `${base}.md` via `buildMarkdown`, and add `writeOutputs` to the export list.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests\batch-list.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "test: pin markdown-only output"
```

---

### Task 2: Remove JSONL/CSV writers and metadata

**Files:**
- Modify: `start.mjs`

**Interfaces:**
- Removes: `buildJsonl()`, `buildCsv()`.
- `writeOutputs(base, { channel, title, posts, mode })` no longer takes `scrapedAt` or `range`.
- `main()` drops the `scrapedAt`/`range` computation and passes the reduced payload.

- [ ] **Step 1: Delete `buildJsonl` and `buildCsv`**

Remove both functions entirely.

- [ ] **Step 2: Simplify `writeOutputs`**

Keep only the Markdown write; remove `scrapedAt` and `range` from the destructured payload.

- [ ] **Step 3: Update `main()`**

Delete `const scrapedAt` and `const range`; drop those keys from both `writeOutputs` calls (partial and final).

- [ ] **Step 4: Update header comments and `usage()`**

Lines listing `.jsonl`/`.csv` become the single `.md` line; the `--help` "Один канал" block lists only the Markdown file.

- [ ] **Step 5: Update final log**

`console.log` at the end prints only `${base}.md`.

- [ ] **Step 6: Run tests**

Run: `node --test tests\batch-list.test.mjs`
Expected: PASS (16 tests).

- [ ] **Step 7: Commit**

```bash
git add start.mjs
git commit -m "feat: write only markdown output"
```

---

### Task 3: Update README and doc assertions

**Files:**
- Modify: `README.md`
- Modify: `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: nothing new.
- Produces: README/help no longer mention `.jsonl`/`.csv`.

- [ ] **Step 1: Remove JSONL/CSV from README**

Delete section 8 ("JSONL и CSV"); remove `.jsonl`/`.csv` from the quick-start block, the partial-snapshot block, the files table, the limitations, and the troubleshooting row. Adjust the sentence that said `.jsonl`/`.csv` are not written in list mode.

- [ ] **Step 2: Add doc assertions**

In `usage tells a new user how to run a list`:

```js
assert.doesNotMatch(text, /jsonl|\.csv/i);
```

In `readme and the example list tell a new user what to run`:

```js
assert.doesNotMatch(readme, /\.jsonl|\.csv/i);
```

- [ ] **Step 3: Run tests to verify they pass**

Run: `node --test tests\batch-list.test.mjs`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add README.md tests/batch-list.test.mjs
git commit -m "docs: markdown-only results"
```

---

### Task 4: Clean `results/` and verify

**Files:**
- Delete: `results/**/*.jsonl`, `results/**/*.csv` (including `.partial`).

- [ ] **Step 1: Delete non-Markdown result files**

```powershell
Get-ChildItem results -Recurse -File | Where-Object { $_.Extension -in '.jsonl','.csv' } | Remove-Item -Force
```

- [ ] **Step 2: Verify only Markdown remains**

```powershell
Get-ChildItem results -Recurse -File | Group-Object Extension
```

Expected: only `.md`.

- [ ] **Step 3: Verify help and default folder**

```powershell
node start.mjs --help
node -e "import('./start.mjs').then(m=>console.log(m.parseArgs(['workvc']).outDir))"
```

Expected: no `jsonl`/`csv` in help; `results`.

- [ ] **Step 4: Run the full test file**

Run: `node --test tests\batch-list.test.mjs`
Expected: all tests pass.
