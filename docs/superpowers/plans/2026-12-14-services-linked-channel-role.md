# Linked channel and role for services (BL-13) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `check-services.mjs` follow one channel a service links to, record its last post date
and cadence, derive a job role, show it in `SERVICES.md`, and let the human override it.

**Architecture:** A new pure module `scripts/services-linked-channel.mjs` owns handle extraction,
preview parsing, cadence and role rules. `check-services.mjs` calls it, caches previews in
`.cache/services-linked-channels.json`, and feeds the existing `needsHuman` list. The registry gains
optional fields and a `roles` array; `services-registry.mjs` validates and renders them. No new
dependency, no live network in tests (fetch is injected).

**Tech Stack:** Node.js 22 (CI) / 23 (local), ESM, `node:test` + `node:assert/strict`, global
`fetch` + `AbortSignal.timeout`. Windows/PowerShell commands.

**Spec:** `docs/superpowers/specs/2026-12-14-services-linked-channel-role-design.md`

**Worktree:** `C:\Users\marug\Documents\MY_FILES\AUTO_JOB_SEARCH-worktrees\4-linked-channel-role`
**Branch:** `feat/4-linked-channel-role`

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| Reuse `channels.json` role slugs; deterministic keyword rules; human override | confirmed 2026-12-14 | — |
| No BL-12 agent dependency; one hop; failures recorded, never fatal | confirmed 2026-12-14 | — |
| 30-day silence → human list, 180-day → `stale`, reversible, never auto-`dead` | confirmed 2026-12-14 | — |
| Spec status `approved` | confirmed 2026-12-14 | user approved the design |

## Global Constraints

- No new dependencies; only `node:` modules and global `fetch`.
- `data/services.json` stays a deterministic snapshot: sort by `id`, no `Date.now()` in rendering.
- `SERVICES.md` stays byte-identical for an identical registry; no render-time date computation.
- Existing service-URL health checks, TTLs (`AUTO_TTL_DAYS = 30`, `HUMAN_TTL_DAYS = 180`) and the
  two-strikes rule are unchanged.
- No new CLI option on `check-services.mjs`: the linked-cache path is a fixed constant
  `.cache/services-linked-channels.json`. The only new option is `mark-service.mjs --role <slug>`.
- `results/`, `.cache/` and `SERVICES-TO-CHECK.md` remain git-ignored; `data/` and `SERVICES.md` are
  committed.
- User-facing docs in Russian; the English manual under `docs/manuals/en/` is updated first.
- Docs change with behavior: `README.md`, `usage()` in `start.mjs`, and `tests/batch-list.test.mjs`
  in the same commit.
- Run tests with `npx -y node@22 --test "tests/*.test.mjs"`; `npm run verify` and
  `npm run verify:services` must pass.

## Review Focus

1. **A service's own bot handle is not a linked channel** — `@FastCodeIM_Bot` must not resolve to
   itself. Test: Task 1 (`extractLinkedChannel` skips bot handles and the own handle).
2. **Missing or malformed preview dates must never throw or mark a service dead** — a preview with
   no `<time>` records empty fields. Test: Task 1 (`parseChannelPreview` with no dates) and Task 3
   (failed preview non-fatal).
3. **One hop only** — a handle found in the linked channel's own preview is ignored. Test: Task 1.
4. **A human-set role survives every automatic check** — auto writes `role` only when it is empty.
   Test: Task 3 (cached preview does not overwrite a role).
5. **Unknown role slug and bad cadence fail validation** — `validateRegistry` rejects them.
   Test: Task 2.

---

### Task 1: Pure module — handle extraction, preview parsing, cadence, role

**Files:**
- Create: `scripts/services-linked-channel.mjs`
- Create: `tests/linked-channel.test.mjs`
- Create: `tests/fixtures/channel-preview.html` (preview fixture with four dated messages)

**Interfaces:**
- Produces:
  - `LINKED_CACHE_PATH: string` = `'.cache/services-linked-channels.json'`
  - `extractLinkedChannel(service): string` — first non-bot, non-own handle from
    `name`, `what`, `sources[].snippet`; `''` when none
  - `parseChannelPreview(html): { title: string, description: string, lastPostAt: string, postsPerMonth: number, notFound: boolean }`
  - `defaultPreviewFetch(handle): Promise<{ ok, title, description, lastPostAt, postsPerMonth, fetchedAt, reason? }>`
  - `fetchChannelPreview(handle, fetchText = defaultPreviewFetch, now = new Date(), cached = null): Promise<Preview>`
    — `Preview = { ok, title, description, lastPostAt, postsPerMonth, fetchedAt, reason? }`
  - `guessRole(text): string` — role slug or `''`
  - `ROLE_SLUGS: string[]` — the 24 slugs mirrored from `channels.json`

- [ ] **Step 1: Write the failing test for handle extraction**

```js
import { extractLinkedChannel } from '../scripts/services-linked-channel.mjs';
test('extractLinkedChannel takes the first non-bot, non-own channel handle', () => {
  assert.equal(extractLinkedChannel({
    name: '@gamedevHR_bot', what: 'Помогаем с работой в @gamedevjob и https://t.me/gamedevjob/123',
    sources: [{ snippet: 'смотри @FastCodeIM_Bot' }],
  }), 'gamedevjob');
  assert.equal(extractLinkedChannel({ name: '@FastCodeIM_Bot', what: '', sources: [] }), '');
  assert.equal(extractLinkedChannel({ name: 'x', what: 't.me/some_ch?utm=1', sources: [] }), 'some_ch');
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `npx -y node@22 --test tests/linked-channel.test.mjs`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `extractLinkedChannel` in `scripts/services-linked-channel.mjs`**

Collect `@handle` and `t.me/<handle>` / `telegram.me/<handle>` matches in the text order
`name`, `what`, `sources[].snippet`. Strip `/<digits>`, query, trailing punctuation. Skip handles
ending in `bot` (case-insensitive) and a handle equal to the service's own handle (from its own
`@…bot` name or `t.me` URL). Return the first remaining handle or `''`. Export `ROLE_SLUGS` with
the 24 slugs from `channels.json` in file order.

- [ ] **Step 4: Implement `parseChannelPreview(html)` and verify it passes its test**

```js
test('parseChannelPreview reads title, description, last date and 30-day cadence', () => {
  const p = parseChannelPreview(FIXTURE_HTML); // fixture timestamped relative to a fixed now
  assert.equal(p.title, 'GameDev Jobs');
  assert.equal(p.description, 'Вакансии для разработчиков игр');
  assert.match(p.lastPostAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(p.postsPerMonth, 2);
  assert.equal(p.notFound, false);
  assert.deepEqual(parseChannelPreview('<html></html>'),
    { title: '', description: '', lastPostAt: '', postsPerMonth: 0, notFound: false });
});
```

Use `<meta property="og:title" content="…">`, `<div class="tgme_channel_info_description">…</div>`,
`<div class="tgme_widget_message_date">…<time datetime="…">…</time>`, and set `notFound` when the
HTML has `tgme_page_title` but no `tgme_channel_info`. Strip tags/entities with a small `un()`
helper. Compute `postsPerMonth` from message dates within 30 days of `now` (inject `now` via an
optional third parameter defaulting to `new Date()`).

- [ ] **Step 5: Implement `guessRole(text)` and verify it passes its test**

```js
test('guessRole covers the four named examples and stays empty when ambiguous', () => {
  assert.equal(guessRole('@gamedevHR_bot вакансии unity gamedevjob'), 'gamedev');
  assert.equal(guessRole('embedded stm32 микроконтроллеры'), 'embedded');
  assert.equal(guessRole('дизайнер figma ux/ui'), 'design');
  assert.equal(guessRole('1c битрикс разработчик'), 'onec-bitrix');
  assert.equal(guessRole('разная работа'), '');
});
```

Fixed ordered rules over the lowercased text; first match wins; every returned slug is in
`ROLE_SLUGS`. Add one rule per slug, with the four named examples first.

- [ ] **Step 6: Implement `fetchChannelPreview` and verify it passes its test**

```js
test('fetchChannelPreview uses injected fetch, caches, and records failures', async () => {
  let calls = 0;
  const fetchText = async () => { calls++; return { status: 200, html: FIXTURE_HTML }; };
  const a = await fetchChannelPreview('gamedevjob', fetchText, new Date('2026-12-14T00:00:00Z'));
  assert.equal(a.ok, true);
  const b = await fetchChannelPreview('gamedevjob', fetchText, new Date('2026-12-14T00:00:00Z'), a);
  assert.equal(calls, 1);
  assert.deepEqual(b, a);
  const bad = await fetchChannelPreview('gone_ch', async () => { throw new Error('offline'); });
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /offline/);
});
```

Fetch `https://t.me/s/<handle>` through `fetchText`; a cached `Preview` younger than 30 days wins;
a throw returns `{ ok: false, reason: error.message, fetchedAt: today }` and never throws.

- [ ] **Step 7: Run the full test file and commit**

Run: `npx -y node@22 --test tests/linked-channel.test.mjs`
Expected: PASS (all Task 1 tests).
Commit: `git add scripts/services-linked-channel.mjs tests/linked-channel.test.mjs tests/fixtures/channel-preview.html && git commit -m "feat(#4): add linked channel preview and role rules"`

---

### Task 2: Registry — roles array, new fields, rendering

**Files:**
- Modify: `data/services.json` (add top-level `roles`; add empty optional fields to entries only if a
  generator requires it — absent is valid)
- Modify: `scripts/services-registry.mjs`
- Modify: `tests/services-registry.test.mjs`

**Interfaces:**
- Consumes: `ROLE_SLUGS` from Task 1 (for the `roles` snapshot)
- Produces:
  - `validateRegistry(data)` now accepts `data.roles` and validates service
    `linkedChannel` (string), `lastPostAt` (`''` or `YYYY-MM-DD`), `postsPerMonth`
    (`null` or non-negative integer), `role` (`''` or an id in `data.roles`)
  - `renderServices(data)` verified rows gain a «Роль» column using the label from `data.roles`,
    or `—` for an empty role

- [ ] **Step 1: Write the failing tests**

```js
test('validateRegistry accepts the new optional fields and rejects bad ones', () => {
  const base = { version: 1, categories: [], roles: [{ id: 'gamedev', label: 'GameDev' }], services: [] };
  const entry = { id: 'svc', kind: 'bot', url: 'https://t.me/gamedevHR_bot', category: 'other',
    what: 'x', sources: [{ channel: null, foundIn: 'chat (manual)', snippet: 'x' }],
    checked: '2026-12-13', status: 'verified', linkedChannel: 'gamedevjob',
    lastPostAt: '2026-12-10', postsPerMonth: 2, role: 'gamedev' };
  assert.deepEqual(validateRegistry({ ...base, services: [entry] }), []);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, role: 'unknown' }] }).length);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, postsPerMonth: -1 }] }).length);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, lastPostAt: '12-10-2026' }] }).length);
});
test('renderServices shows a Роль column', async () => {
  const md = renderServices(/* one verified gamedev service + roles */);
  assert.match(md, /\| Сервис \| Что делает \| Роль \| Источник \|/);
  assert.match(md, /GameDev/);
});
```

- [ ] **Step 2: Run them and verify they fail**

Run: `npx -y node@22 --test tests/services-registry.test.mjs`
Expected: FAIL — new fields/roles not validated, no «Роль» column.

- [ ] **Step 3: Implement validation and rendering in `scripts/services-registry.mjs`**

Require `roles` to be an array of `{ id, label }` when present; collect ids for role validation.
Validate new service fields with the exact rules in Interfaces. Insert the «Роль» column between
«Что делает» and «Источник» in the verified-table header, separator and rows. Add `roles` to
`data/services.json` using the 24 `channels.json` groups (copy ids and labels verbatim from
`channels.json`).

- [ ] **Step 4: Run tests and verify they pass**

Run: `npx -y node@22 --test tests/services-registry.test.mjs && npm run verify:services`
Expected: PASS.

- [ ] **Step 5: Commit**

`git add data/services.json scripts/services-registry.mjs tests/services-registry.test.mjs && git commit -m "feat(#4): validate and render service roles"`

---

### Task 3: Wire into `check-services.mjs` and `mark-service.mjs`

**Files:**
- Modify: `scripts/check-services.mjs`
- Modify: `scripts/mark-service.mjs`
- Modify: `tests/check-services.test.mjs`

**Interfaces:**
- Consumes: `fetchChannelPreview`, `extractLinkedChannel`, `guessRole`, `LINKED_CACHE_PATH` from
  Task 1; `validateRegistry` from Task 2
- Produces:
  - `checkServices({ registry, cache, linkedCache = {}, fetchText = defaultFetchText, previewFetch = defaultPreviewFetch, now, limit, force })`
    returns `{ registry, cache, linkedCache, needsHuman, checked, failed }`
  - `saveCheckState({ registry, cache, linkedCache }, opts)` writes the linked cache to
    `LINKED_CACHE_PATH`
  - `markService(registry, id, { verdict = '', reason = '', role = '', today })` sets `role` when
    given and applies a verdict when given; requires at least one

- [ ] **Step 1: Write the failing tests**

```js
test('silent linked channel goes to the human list; 180 days marks stale', async () => {
  const now = new Date('2026-12-14T00:00:00Z');
  const service = { id: 's', kind: 'bot', url: 'https://t.me/gamedevHR_bot', category: 'other',
    what: 'x', sources: [{ channel: null, foundIn: 'chat (manual)', snippet: '@gamedevjob' }],
    checked: '2026-12-01', status: 'verified', role: '' };
  const preview = { ok: true, lastPostAt: '2026-11-01', postsPerMonth: 1, title: 'g', description: 'games' };
  const r = await checkServices({ registry: { version: 1, services: [service] }, now,
    previewFetch: async () => preview });
  assert.match(r.needsHuman[0].reason, /канал молчит/);
  const old = await checkServices({ registry: { version: 1, services: [{ ...service,
    lastPostAt: '2026-05-01' }] }, now, previewFetch: async () => preview });
  assert.equal(old.registry.services[0].status, 'stale');
});
test('failed preview is non-fatal and a human role is preserved', async () => {
  const r = await checkServices({ registry: { version: 1, services: [{ ...SERVICE, role: 'design' }] },
    previewFetch: async () => ({ ok: false, reason: 'offline' }) });
  assert.equal(r.registry.services[0].role, 'design');
  assert.match(r.needsHuman[0].reason, /offline/);
});
test('markService --role sets the role only', () => {
  const { entry } = markService(REG, 's', { role: 'gamedev' });
  assert.equal(entry.role, 'gamedev');
  assert.equal(entry.status, 'verified');
});
```

- [ ] **Step 2: Run them and verify they fail**

Run: `npx -y node@22 --test tests/check-services.test.mjs`
Expected: FAIL — linked-channel logic not wired.

- [ ] **Step 3: Implement the wiring in `scripts/check-services.mjs`**

For each service, extract the linked channel; if present, get a cached or fresh preview through
`previewFetch`/`fetchChannelPreview`. On success write `linkedChannel`, `lastPostAt`,
`postsPerMonth`, and `role` (only when empty, from `guessRole` over name + what + preview title +
description). Add a human reason when `lastPostAt` is older than 30 days (or 180 → `stale` for
`verified`/`stale` services only). On failure add a human reason with the failure text; never change
`status` for a preview failure. Store all previews in `linkedCache`. Merge these reasons into the
existing `needsHuman` entries (one entry per service, reasons joined with `; `). Do not change the
existing service-URL check. Keep `checked`/`failed` counts for service URLs only.

- [ ] **Step 4: Implement `markService` role support and `--role` in `scripts/mark-service.mjs`**

In `check-services.mjs`, extend `markService` with `role = ''`; if non-empty, require a valid slug
against the registry `roles` and set `entry.role`. Allow a call with a role and no verdict. In
`mark-service.mjs`, accept `--role <slug>`, don't require a verdict when `--role` is present, and
print the new role.

- [ ] **Step 5: Run tests and verify they pass**

Run: `npx -y node@22 --test tests/check-services.test.mjs && npx -y node@22 --test "tests/*.test.mjs"`
Expected: PASS.

- [ ] **Step 6: Commit**

`git add scripts/check-services.mjs scripts/mark-service.mjs tests/check-services.test.mjs && git commit -m "feat(#4): check linked channels and allow a role override"`

---

### Task 4: Docs in sync (English first, then Russian)

**Files:**
- Modify: `docs/manuals/en/services-directory.md`
- Modify: `docs/manuals/services-directory.md`
- Modify: `README.md`
- Modify: `start.mjs` (`usage()`)
- Modify: `tests/batch-list.test.mjs`
- Modify: `tests/services-docs.test.mjs`
- Modify: `docs/superpowers/specs/2026-12-14-services-linked-channel-role-design.md` (plan link)

**Interfaces:**
- Consumes: the field names and commands from Tasks 1–3

- [ ] **Step 1: Write the failing docs contract test**

```js
test('docs describe linked channels, cadence and the role override', async () => {
  const readme = await read('README.md');
  assert.match(readme, /linkedChannel|связанного канала/);
  const manual = await read('docs/manuals/services-directory.md');
  for (const needle of ['linkedChannel', 'lastPostAt', 'postsPerMonth', '--role', 'Роль'])
    assert.ok(manual.includes(needle), needle);
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `npx -y node@22 --test tests/services-docs.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Update the English manual first, then write the Russian one from its main points**

Add a «Linked channel and role» section: one hop, the four new fields, 30/180 days, non-fatal
failures, keyword rules, reusing `channels.json` roles, and `node scripts/mark-service.mjs <id>
--role <slug>`. Rewrite the Russian manual from those points in Russian, keeping the same sections
and commands, preserving its existing voice.

- [ ] **Step 4: Update README, `usage()`, and the contract test**

Add one short README line near the services note and one matching line in `usage()` about recording
the linked channel, cadence and role, and the `--role` command. Update
`tests/batch-list.test.mjs` usage/README contract assertions to match the new strings. Add the
new test from Step 1 to `tests/services-docs.test.mjs`.

- [ ] **Step 5: Run tests and verify they pass**

Run: `npx -y node@22 --test "tests/*.test.mjs" && npm run verify && npm run verify:services`
Expected: PASS.

- [ ] **Step 6: Commit**

`git add docs/manuals README.md start.mjs tests/batch-list.test.mjs tests/services-docs.test.mjs docs/superpowers/specs/2026-12-14-services-linked-channel-role-design.md && git commit -m "docs(#4): document linked channels and roles"`

---

## Handoff

- **Worktree:** `C:\Users\marug\Documents\MY_FILES\AUTO_JOB_SEARCH-worktrees\4-linked-channel-role`
- **Branch:** `feat/4-linked-channel-role`
- **Start with:** Task 1; run `git rebase origin/main` first if `main` moved.
- **Commands:** `npx -y node@22 --test "tests/*.test.mjs"`, `npm run verify`, `npm run verify:services`.
- **Expected output:** all tests pass; `verify` and `verify:services` exit 0; `SERVICES.md` contains
  the «Роль» column and `data/services.json` contains the `roles` array.
- **Human approval:** none open — all decisions confirmed 2026-12-14. No destructive data change.
- **Files touched:** `scripts/services-linked-channel.mjs`, `scripts/check-services.mjs`,
  `scripts/mark-service.mjs`, `scripts/services-registry.mjs`, `data/services.json`, `SERVICES.md`,
  the manuals, `README.md`, `start.mjs`, and the tests named in the tasks.
