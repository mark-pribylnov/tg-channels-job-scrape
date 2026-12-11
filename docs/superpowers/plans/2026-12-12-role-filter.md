# Role Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `--role backend,qa` so a list run downloads only the selected role groups.

**Architecture:** `readChannelList` learns an optional `roles` filter over `{role, channels}` groups; `runBatch` passes `args.roles` into it and prints a one-line summary; `parseArgs` accepts and normalizes the flag, implying `channels.json` when `--list` is absent. Docs and contract tests land with the CLI task.

**Tech Stack:** Node.js ESM, built-in `node:te@testinchinast`/`node:assert`, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-12-role-filter-design.md`

## Global Constraints

- All user-facing text is Russian, matching the existing README and `usage()` voice.
- `README.md`, `usage()` in `start.mjs`, and the doc contract tests must be updated in the same change.
- No new dependencies; use only Node built-ins already imported.
- `--role` values are role slugs from the `role` field only; trim spaces, ignore case, accept commas and repeated flags, deduplicate.
- Existing modes, output folders, Markdown format, `--days`/`--since`/count validation, and checkpoints stay unchanged.
- Only JSON lists are accepted; `.txt` stays rejected.

## Review Focus

- A typo in a role must fail loudly with the available roles, never download nothing silently (Task 1).
- `--role` on a flat array or old `{source, channels}` list must explain that roles are missing, not return an empty batch (Task 1).
- `--role` with a single channel must error, not ignore the flag (Task 3).
- `--list custom.json --role ...` must read roles from `custom.json`, not `channels.json` (Task 3).
- Case, spaces, comma lists, and repeated flags must normalize to the same selection (Tasks 1 and 3).

---

### Task 1: Filter role groups in `readChannelList`

**Files:**

- Modify: `start.mjs:116-179` (`readChannelList`)
- Test: `tests/batch-list.test.mjs` (append after the existing `readChannelList` tests around line 79)

**Interfaces:**

- Consumes: nothing from other tasks.
- Produces: `readChannelList(text: string, options?: { roles?: string[] })` returning the existing `{ channels, failures, skipped, ignored }` shape. Omitting `roles` keeps today's behaviour.

- [ ] **Step 1: Write the failing tests**

```js
const roleList = JSON.stringify([
  { role: "backend", label: "Backend", channels: ["https://t.me/php_jobs"] },
  { role: "qa", label: "QA / Testing", channels: ["https://t.me/qa_jobs"] },
  { role: "frontend", label: "Frontend", channels: ["https://t.me/js_jobs"] },
]);

test("readChannelList keeps only the requested role groups", () => {
  const result = readChannelList(roleList, { roles: ["frontend", "backend"] });
  assert.deepEqual(
    result.channels.map((c) => c.name),
    ["php_jobs", "js_jobs"],
  );
  assert.deepEqual(result.failures, []);
});

test("readChannelList matches roles ignoring case and spaces", () => {
  const result = readChannelList(roleList, { roles: [" BackEnd "] });
  assert.deepEqual(
    result.channels.map((c) => c.name),
    ["php_jobs"],
  );
});

test("readChannelList names the available roles for an unknown role", () => {
  assert.throws(() => readChannelList(roleList, { roles: ["backnd"] }), {
    message: "Неизвестная роль: backnd. Доступные роли: backend, qa, frontend.",
  });
  assert.throws(() => readChannelList(roleList, { roles: ["nope", "also"] }), {
    message:
      "Неизвестные роли: nope, also. Доступные роли: backend, qa, frontend.",
  });
});

test("readChannelList rejects --role filters on lists without roles", () => {
  const message =
    "В файле списка нет групп с полем role. --role работает только со списком вида {role, channels}.";
  assert.throws(
    () =>
      readChannelList(JSON.stringify(["https://t.me/workvc"]), {
        roles: ["backend"],
      }),
    { message },
  );
  assert.throws(
    () =>
      readChannelList(
        JSON.stringify([
          {
            source: "https://example.com/list",
            channels: ["https://t.me/workvc"],
          },
        ]),
        { roles: ["backend"] },
      ),
    { message },
  );
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/batch-list.test.mjs`
Expected: the four new tests fail — the filter is ignored or `roles` is treated as a channel entry.

- [ ] **Step 3: Implement the filter in `readChannelList`**

Change the signature to `function readChannelList(text, options = {})`. At the top compute `const wanted = (options.roles ?? []).map((role) => String(role).trim().toLowerCase()).filter(Boolean);`.

Inside the existing `collect(item)` helper:

- For an array group (`item.channels` is an array), read `const role = typeof item.role === 'string' ? item.role.trim() : ''`. When `role` is non-empty, record `sawRole = true` and `available.set(role.toLowerCase(), role)`. When `wanted.length > 0`, return early unless `role` is non-empty and `wanted.includes(role.toLowerCase())`.
- For a plain string or non-group object, return early when `wanted.length > 0`; otherwise behave exactly as today.

Route the top-level `{ channels: [...] }` object through `collect(data)` instead of pushing `data.channels` directly, so a single role-group object is filtered too.

After collecting, when `wanted.length > 0`:

- If `!sawRole`, throw `new Error('В файле списка нет групп с полем role. --role работает только со списком вида {role, channels}.')`.
- Compute `const unknown = wanted.filter((role) => !available.has(role));`. If non-empty, throw `new Error(`${unknown.length === 1 ? `Неизвестная роль: ${unknown[0]}.` : `Неизвестные роли: ${unknown.join(', ')}.`} Доступные роли: ${[...available.values()].join(', ')}.`)`.

Keep the existing per-entry validation loop unchanged, so invalid or duplicate channels inside selected groups still produce `failures` and `skipped`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/batch-list.test.mjs`
Expected: PASS, including all pre-existing `readChannelList` tests.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "feat: filter channel lists by role"
```

---

### Task 2: Apply the role filter in `runBatch`

**Files:**

- Modify: `start.mjs:1001-1013` (`runBatch` list read and empty check)
- Test: `tests/batch-list.test.mjs` (append after the `runBatch` tests around line 297)

**Interfaces:**

- Consumes: `readChannelList(text, { roles })` from Task 1 and `args.roles: string[] | undefined` (populated by Task 3; tests pass it directly).
- Produces: `runBatch` scrapes only the selected groups and logs `Роли: <roles> — каналов: <n>` before the loop.

- [ ] **Step 1: Write the failing test**

```js
test("runBatch downloads only channels from the selected roles", async () => {
  const dir = await mkdtemp(join(tmpdir(), "batch-role-"));
  const listPath = join(dir, "channels.json");
  await writeFile(
    listPath,
    JSON.stringify([
      { role: "backend", channels: ["https://t.me/back1"] },
      { role: "qa", channels: ["https://t.me/qa123"] },
    ]),
    "utf8",
  );
  const seen = [];
  const result = await runBatch(batchArgs(dir, listPath, { roles: ["qa"] }), {
    scrapeChannel: async ({ channel }) => {
      seen.push(channel);
      return sampleResult(channel);
    },
  });
  assert.equal(result.exitCode, 0);
  assert.deepEqual(seen, ["qa123"]);
  assert.deepEqual(await readdir(result.runFolder), ["qa123.md"]);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/batch-list.test.mjs`
Expected: FAIL — `seen` contains `back1` and `qa123` because the filter is not applied.

- [ ] **Step 3: Implement the pass-through and summary**

Change the read to `const parsed = readChannelList(text, { roles: args.roles });`. After the `parsed.channels.length === 0` guard, add:

```js
if (args.roles?.length) {
  console.log(
    `Роли: ${args.roles.join(", ")} — каналов: ${parsed.channels.length}`,
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/batch-list.test.mjs`
Expected: PASS, including the existing batch tests.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "feat: run batches for selected roles"
```

---

### Task 3: Add the `--role` flag, help text, README, and contract tests

**Files:**

- Modify: `start.mjs:42-103` (`usage`), `start.mjs:228-303` (`parseArgs`)
- Modify: `README.md` §3 after the `--all` paragraphs (~line 129), §4 command block and table (~lines 161-190), §9 troubleshooting (~line 405)
- Test: `tests/batch-list.test.mjs` (`parseArgs` tests near line 81, usage test near line 342, README contract test near line 367)
- Test: `tests/date-window.test.mjs` (usage test near line 239)

**Interfaces:**

- Consumes: `args.roles` support in `runBatch` from Task 2.
- Produces: `parseArgs(argv)` always returns `roles: string[]` (empty when absent), normalizes the value, and sets `listPath: 'channels.json'` plus `allChannels: true` when `--role` is used without `--list`.

- [ ] **Step 1: Write the failing `parseArgs` tests**

```js
test("parseArgs accepts --role lists and implies channels.json", () => {
  const args = parseArgs(["--role", "backend, QA", "--days", "90"]);
  assert.deepEqual(args.roles, ["backend", "qa"]);
  assert.equal(args.listPath, "channels.json");
  assert.equal(args.allChannels, true);
  assert.equal(args.days, 90);

  const repeated = parseArgs([
    "--all",
    "--role",
    "backend",
    "--role",
    "backend,qa",
  ]);
  assert.deepEqual(repeated.roles, ["backend", "qa"]);
  assert.equal(repeated.listPath, "channels.json");
});

test("parseArgs keeps an explicit list path with --role", () => {
  const args = parseArgs([
    "--list",
    "custom.json",
    "--role",
    "frontend,mobile",
    "200",
  ]);
  assert.equal(args.listPath, "custom.json");
  assert.deepEqual(args.roles, ["frontend", "mobile"]);
  assert.equal(args.count, 200);
});

test("parseArgs rejects --role without a value or with a single channel", () => {
  assert.throws(() => parseArgs(["--role"]), {
    message: "--role требует название роли. Пример: --role backend,qa",
  });
  assert.throws(() => parseArgs(["--role", " , "]), {
    message: "--role требует название роли. Пример: --role backend,qa",
  });
  assert.throws(() => parseArgs(["workvc", "--role", "backend"]), {
    message:
      "--role выбирает роли из списка каналов. Для одного канала роли не нужны: node start.mjs <канал>.",
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/batch-list.test.mjs`
Expected: FAIL with `Неизвестная опция: --role`.

- [ ] **Step 3: Implement parsing and mode resolution**

Add `roles: []` to the defaults in `parseArgs`. Add a branch before the unknown-option branch:

```js
else if (a === '--role') {
  const value = argv[++i];
  if (!value || value.startsWith('-')) throw new Error('--role требует название роли. Пример: --role backend,qa');
  const roles = value.split(',').map((role) => role.trim().toLowerCase()).filter(Boolean);
  if (roles.length === 0) throw new Error('--role требует название роли. Пример: --role backend,qa');
  out.roles.push(...roles);
}
```

After the argument loop, set `out.roles = [...new Set(out.roles)]`.

Add a mode branch between the `--list` branch and the single-channel branch:

```js
} else if (out.roles.length) {
  if (positional.length > 1) throw new Error(ONE_MODE_ERROR);
  if (positional.length === 1) {
    if (!/^\d+$/.test(positional[0])) {
      throw new Error('--role выбирает роли из списка каналов. Для одного канала роли не нужны: node start.mjs <канал>.');
    }
    out.count = Number(positional[0]);
  }
  out.listPath = 'channels.json';
  out.allChannels = true;
}
```

This makes `--role backend` behave like `--all --role backend`, keeps `--list custom.json --role ...` on the custom file, and leaves `--all --list` errors untouched.

- [ ] **Step 4: Update `usage()`**

Add `[--role роли]` to the two list-mode synopsis lines. Add examples:

```text
  node start.mjs --all --role backend,qa
  node start.mjs --role backend --days 90
```

Add the option line and paragraph, in the existing voice:

```text
  --role РОЛИ   только эти роли из списка: backend,qa,frontend (без --list — channels.json)
```

```text
--role выбирает группы {role, channels} из списка. Значение — слаг роли
через запятую, регистр не важен; опцию можно повторить. Без --list берётся
channels.json. Неизвестная роль — ошибка со списком доступных. В плоском
массиве ссылок и старом формате {source, channels} ролей нет.
```

- [ ] **Step 5: Update `README.md`**

In §3 after the `--all` paragraphs, add a subsection `### Только выбранные роли` with copy-pasteable commands:

```powershell
node start.mjs --role backend,qa
node start.mjs --all --role backend,qa --days 90
node start.mjs --list channels.json --role frontend,mobile --out dumps
```

Explain: comma-separated slugs, case-insensitive, repeatable; without `--list` it reads `channels.json`; a typo fails with the available roles; flat and old-format lists have no roles; single-channel mode does not take `--role`.

In §4 add `[--role роли]` to the `--list` and `--all` command lines, and add table rows:

```text
| только роли backend и qa             | `node start.mjs --role backend,qa`       |
| роли и посты за 90 суток             | `node start.mjs --role backend,qa --days 90` |
```

In §9 add rows for `--role требует название роли`, `Неизвестная роль`, and `нет групп с полем role`, each naming the fix.

- [ ] **Step 6: Write the failing doc contract assertions**

In `tests/batch-list.test.mjs`, extend `usage tells a new user how to run a list` (where `text` is `usage()`) with:

```js
assert.match(text, /--role/);
assert.match(text, /--role backend,qa/);
```

In the same file, extend `readme and the example JSON tell a new user what to run` (where `readme` is the README text) with:

```js
assert.match(readme, /--role backend,qa/);
assert.match(readme, /Только выбранные роли/);
```

In `tests/date-window.test.mjs` extend `usage documents --all, --days and --since` with `assert.match(text, /--role/);`.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `node --test tests/batch-list.test.mjs tests/date-window.test.mjs`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add start.mjs README.md tests/batch-list.test.mjs tests/date-window.test.mjs
git commit -m "feat: add --role filter to start.mjs"
```

---

### Task 4: End-to-end verification

**Files:**

- No code changes expected.

- [ ] **Step 1: Run the full test suite**

Run: `node --test tests/batch-list.test.mjs tests/date-window.test.mjs tests/telegram-links.test.mjs`
Expected: all tests pass.

- [ ] **Step 2: Verify a temp role list end to end without live downloads**

Use `--help` and a parse smoke test; do not download 85 channels:

Run: `node start.mjs --help`
Expected: the help shows `--role РОЛИ` and the `--role backend,qa` examples.

Run:

```powershell
node -e "const j=require('./channels.json');const roles=['backend','qa'];const pick=j.filter(g=>roles.includes(g.role)).flatMap(g=>g.channels);console.log(pick.length)"
```

Expected: `92` (85 backend + 7 qa), matching the file.

- [ ] **Step 3: Check the working tree**

Run: `git status --short` and `git log --oneline -4`
Expected: a clean tree with the two/three feature commits on the branch.

## Self-Review

- Spec coverage: all rules map to Tasks 1-3; docs and verification to Task 3 and Task 4.
- Type consistency: `roles: string[]` flows `parseArgs` → `runBatch` → `readChannelList({ roles })`.
- Review Focus: each uncovered input has a test in the owning task.
