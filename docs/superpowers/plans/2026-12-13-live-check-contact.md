# Live Check Contact Confirmation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `scripts/check-channels.mjs` treat one Telegram `Contact` page as a
hypothesis: confirm it against the public post preview and a delayed batch recheck, and
write a separate `UNVERIFIED` row when Telegram gives no clear answer.

**Architecture:** Move page parsing, classification, confirmation and the batch recheck into
an importable `scripts/check-channels-core.mjs`. `scripts/check-channels.mjs` stays a thin
CLI: read `channels.json`, fetch with the current UA/timeout, call the core, print and write.
`verify-channels.mjs` treats `UNVERIFIED` as a warning and an unknown status as an error.

**Tech Stack:** Node.js ESM, built-in `fetch`, `node:test`, `node:assert/strict`. No new
dependency.

**Spec:** `docs/superpowers/specs/2026-12-13-live-check-contact-design.md`

**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\live-check-contact`
**Branch:** `fix/live-check-contact`

## Status and Decisions

| Decision | Status | Gate / owner |
|---|---|---|
| Approach A: preview confirmation plus delayed batch recheck | confirmed | user, 2026-12-13 chat |
| Add status `UNVERIFIED` and reason `unverified-contact` | confirmed | follows from approach A |
| Fetch failure, non-2xx and unexpected redirect end as `UNVERIFIED` | confirmed | design call |
| Recheck every `BROKEN` and `UNVERIFIED` row at the end of the batch | confirmed | design call |
| No new CLI flags; a `--url` run must pass `--out` | confirmed | design call |
| Human removal gate unchanged; invites and folders unchanged | confirmed | BL-1 / AGENTS.md |

No open gates. If a full run ends with a confirmed `BROKEN` row that is still in
`channels.json`, stop and ask the user before removing it; do not close the item on a red
`npm run verify`.

## Global Constraints

- No new dependency; Node's built-in `fetch` is the only network client.
- Tests never make a network request; all pages come from fixtures and a fake `getPage`.
- Default CLI shape stays: `--limit`, `--url`, `--out`, `--concurrency`, `--delay`.
- Keep the current meaning of `OK` and `BROKEN`; `UNVERIFIED` is the new third state.
- Output stays deterministic: sort by `url`, no timestamps inside rows.
- User-facing docs are Russian; code, test names and commit messages are English.
- One logical change per commit; commit after every task.
- Move BL-8 from `BACKLOG.md` to `docs/DONE.md` in the same commit that closes it.
- `main` is shared with BL-6 and BL-7 worktrees. Run `git merge main` at the start and
  keep edits to `README.md`, `evidence/README.md`, `docs/DONE.md` and `BACKLOG.md` small.

## Review Focus

These are the failure modes a person will hit; each line names the test that pins it.

1. A channel whose public preview has no posts (zero `tgme_widget_message`) must still be
   `alive` because `tgme_channel_info` is present. Pinned by Task 2, test
   «zero-post preview still confirms a channel».
2. A missing username can return `og:title` = `~` with an «You can contact …» description;
   the `<title>` is still `Telegram: Contact @…`, so it must be `missing`, not `OK`. Pinned
   by Task 2, test «a tilde og:title does not hide a Contact page».
3. A too-long or invalid handle redirects to `https://telegram.org/` with HTTP 200 and the
   title `Telegram Messenger`; it must be `UNVERIFIED` / `unexpected page`, not `OK` and not
   `BROKEN`. Pinned by Task 2, test «a non-Telegram final URL is unverified».
4. A Contact page that turns into View inside the first-pass retries must end `OK` without
   waiting for the batch recheck. Pinned by Task 2, test «retries inside the first pass».
5. A rechecked fetch failure that now returns View must end `OK` / `public`, and must not
   claim «contact page, recheck confirms». Pinned by Task 2, test «a recovered fetch failure
   is public, not a confirmed contact».

---

### Task 1: Page parser, fixture pages and non-Contact rules

**Files:**
- Create: `scripts/check-channels-core.mjs`
- Create: `tests/fixtures/check-pages/view.html`
- Create: `tests/fixtures/check-pages/view-no-count.html`
- Create: `tests/fixtures/check-pages/contact.html`
- Create: `tests/fixtures/check-pages/contact-tilde.html`
- Create: `tests/fixtures/check-pages/preview.html`
- Create: `tests/fixtures/check-pages/preview-empty.html`
- Create: `tests/fixtures/check-pages/telegram-org.html`
- Create: `tests/fixtures/check-pages/invite.html`
- Create: `tests/fixtures/check-pages/folder.html`
- Create: `tests/check-channels.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `readPage(html) -> { title, titleTag, ogTitle, description, pageTitle, extra, action, hasCount, isView, isContact, isPreview }`
  - `classifyKind(url) -> 'public' | 'invite' | 'folder'`
  - `classifyProfile(url, page) -> { status, reason } | null` — `null` means the page is a
    public Contact page and needs confirmation.
  - `previewUrl(url) -> string | null` — `https://t.me/s/<handle>` for a public profile.
  - `STATUS = { OK: 'OK', BROKEN: 'BROKEN', UNVERIFIED: 'UNVERIFIED' }`

**Fixture contents (trimmed real pages; keep only these markers):**

| File | Markers |
|---|---|
| `view.html` | `<title>Telegram: View @devjobs</title>`; og:title `Game Development Jobs`; og:description `GameDev вакансии и не только.`; `tgme_page_title` with the same name; `tgme_page_extra` = `44 639 subscribers`; `tgme_action_button_new` = `View in Telegram` |
| `view-no-count.html` | same View title and name, no `tgme_page_extra` |
| `contact.html` | `<title>Telegram: Contact @zzqqxx_nonexistent</title>`; og:title same; `tgme_page_extra` = `@zzqqxx_nonexistent`; action `Send Message` |
| `contact-tilde.html` | `<title>Telegram: Contact @qzxqzxqzxqzxqzx</title>`; og:title `~`; og:description `You can contact @qzxqzxqzxqzxqzx right away.`; `tgme_page_extra` = `@qzxqzxqzxqzxqzx`; action `Send Message` |
| `preview.html` | `<title>Game Development Jobs – Telegram</title>`; `tgme_channel_info` block with the name and `44 639 subscribers`; one `tgme_widget_message` |
| `preview-empty.html` | same as `preview.html` but no `tgme_widget_message` |
| `telegram-org.html` | `<title>Telegram Messenger</title>`; og:title `Telegram – a new era of messaging` |
| `invite.html` | `<title>Telegram: Join Group Chat</title>`; no `tgme_page_extra` |
| `folder.html` | `<title>Telegram: Folder</title>`; no channel markers |

- [ ] **Step 1: Write the failing tests**

Create `tests/check-channels.test.mjs` with the parser and non-Contact tests:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  readPage,
  classifyKind,
  classifyProfile,
  previewUrl,
  STATUS,
} from '../scripts/check-channels-core.mjs';

const FIXTURES = new URL('./fixtures/check-pages/', import.meta.url);
const html = (name) => readFile(new URL(name, FIXTURES), 'utf8');

test('a View page is recognised with its subscriber count', async () => {
  const page = readPage(await html('view.html'));
  assert.equal(page.isView, true);
  assert.equal(page.isContact, false);
  assert.equal(page.title, 'Game Development Jobs');
  assert.equal(page.pageTitle, 'Game Development Jobs');
  assert.equal(page.extra, '44 639 subscribers');
  assert.equal(page.hasCount, true);
  assert.equal(page.action, 'View in Telegram');
  assert.equal(page.description, 'GameDev вакансии и не только.');
});

test('a View page without a count is still a View page', async () => {
  const page = readPage(await html('view-no-count.html'));
  assert.equal(page.isView, true);
  assert.equal(page.hasCount, false);
});

test('a Contact page is recognised, including a tilde og:title', async () => {
  const normal = readPage(await html('contact.html'));
  assert.equal(normal.isContact, true);
  assert.equal(normal.hasCount, false);
  assert.equal(normal.extra, '@zzqqxx_nonexistent');

  const tilde = readPage(await html('contact-tilde.html'));
  assert.equal(tilde.isContact, true);
  assert.equal(tilde.ogTitle, '~');
  assert.equal(tilde.titleTag, 'Telegram: Contact @qzxqzxqzxqzxqzx');
});

test('a public preview is recognised with and without posts', async () => {
  const full = readPage(await html('preview.html'));
  assert.equal(full.isPreview, true);
  assert.equal(full.isContact, false);

  const empty = readPage(await html('preview-empty.html'));
  assert.equal(empty.isPreview, true);
});

test('classifyKind separates public, invite and folder URLs', () => {
  assert.equal(classifyKind('https://t.me/devjobs'), 'public');
  assert.equal(classifyKind('https://t.me/+abc'), 'invite');
  assert.equal(classifyKind('https://t.me/joinchat/abc'), 'invite');
  assert.equal(classifyKind('https://t.me/addlist/abc'), 'folder');
});

test('previewUrl points at the public feed of a profile', () => {
  assert.equal(previewUrl('https://t.me/devjobs'), 'https://t.me/s/devjobs');
  assert.equal(previewUrl('https://telegram.me/DevZoneGD'), 'https://t.me/s/DevZoneGD');
  assert.equal(previewUrl('https://t.me/+abc'), null);
  assert.equal(previewUrl('https://t.me/addlist/abc'), null);
});

test('classifyProfile covers the non-Contact cases', async () => {
  const view = readPage(await html('view.html'));
  assert.deepEqual(classifyProfile('https://t.me/devjobs', view), {
    status: STATUS.OK,
    reason: 'public',
  });

  const limited = readPage(await html('view-no-count.html'));
  assert.deepEqual(classifyProfile('https://t.me/devjobs', limited), {
    status: STATUS.OK,
    reason: 'public (preview-limited)',
  });

  const contact = readPage(await html('contact.html'));
  assert.equal(classifyProfile('https://t.me/zzqqxx_nonexistent', contact), null);

  const invite = readPage(await html('invite.html'));
  assert.deepEqual(classifyProfile('https://t.me/+abc', invite), {
    status: STATUS.BROKEN,
    reason: 'invalid/expired invite link',
  });

  const folder = readPage(await html('folder.html'));
  assert.deepEqual(classifyProfile('https://t.me/addlist/abc', folder), {
    status: STATUS.OK,
    reason: 'folder',
  });

  const stranger = readPage(await html('telegram-org.html'));
  assert.deepEqual(classifyProfile('https://t.me/odd', stranger), {
    status: STATUS.UNVERIFIED,
    reason: 'unexpected page',
  });
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `node --test tests/check-channels.test.mjs`
Expected: FAIL with `Cannot find module '.../scripts/check-channels-core.mjs'`.

- [ ] **Step 3: Create the fixtures and implement the core parser**

Create the fixture files with the markers in the table. Then implement
`scripts/check-channels-core.mjs` with these exact decisions:

- Copy the `un()` helper and the page regexes from `scripts/check-channels.mjs:33-61` (title
  tag, og:title, og:description, `tgme_page_extra`, action, `tgme_page_title`).
- `title = ogTitle || pageTitle || titleTag`.
- `hasCount = /\d[\d\s]*\s*(subscriber|member|online)/i.test(extra)`.
- `isView = /^Telegram: View @/i.test(titleTag)`.
- `isContact = /^Telegram: Contact @/i.test(titleTag) || /^Telegram: Contact @/i.test(ogTitle)`
  — check the title tag as well as og:title, so the tilde fixture is still a Contact page.
- `isPreview = /tgme_channel_info/.test(html) || /– Telegram\s*$/i.test(titleTag)`.
- `classifyKind`: `/\/\+|\/joinchat\//` → `invite`; `/\/addlist\//` → `folder`; otherwise
  `public`.
- `previewUrl`: for a public URL, read the first path segment with `new URL(url)` and
  return `https://t.me/s/<handle>`; for invite/folder return `null`.
- `classifyProfile`:
  - folder → `{ status: 'OK', reason: 'folder' }`;
  - invite → `{ status: 'BROKEN', reason: 'invalid/expired invite link' }` when the page is
    the generic invite page and has no count, otherwise `{ status: 'OK', reason: 'private invite' }`;
  - public View → `{ status: 'OK', reason: hasCount ? 'public' : 'public (preview-limited)' }`;
  - public Contact → `null`;
  - any other public page → `{ status: 'UNVERIFIED', reason: 'unexpected page' }`.
- Export `STATUS` as a frozen object.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `node --test tests/check-channels.test.mjs`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/check-channels-core.mjs tests/check-channels.test.mjs tests/fixtures/check-pages
git commit -m "feat: add live-check page parser and profile rules"
```

---

### Task 2: Contact confirmation, the `UNVERIFIED` state, recheck and summary

**Files:**
- Modify: `scripts/check-channels-core.mjs`
- Modify: `tests/check-channels.test.mjs`

**Interfaces:**
- Consumes: `readPage`, `classifyKind`, `classifyProfile`, `previewUrl`, `STATUS` from Task 1.
- Produces:
  - `checkChannel(url, { getPage, sleep, retryCount = 4, retryDelay = 1200, previewDelay = 1200 }) -> row`
    where `getPage(url)` resolves `{ httpStatus, finalUrl, html }` or throws.
  - `recheckRows(rows, { getPage, sleep, recheckDelay = 5000, betweenDelay = 1000, log = () => {} }) -> void`
    — mutates the rows in place.
  - `summarize(rows) -> { total, ok, broken, unverified, rechecked, recheckedOk, recheckedBroken, recheckedUnverified }`
  - Row shape: the existing `url`, `checked_url`, `http_status`, `final_url`, `status`,
    `reason`, `title`, `extra`, optional `description`, `action`, `page_title`, plus
    `contact_check` and `recheck` as specified below.

**Row fields:**
- `contact_check` exists only when the **first** profile page was Contact:
  `{ preview: 'alive' | 'missing' | 'error', recheck: 'alive' | 'missing' | 'error' | null }`.
- `recheck` exists only on a row rechecked at the end:
  `{ status, reason }` — the raw result of that second pass (before the final reason is
  adjusted).

- [ ] **Step 1: Write the failing tests**

Append to `tests/check-channels.test.mjs`:

```js
// Add checkChannel, recheckRows and summarize to the existing import from
// '../scripts/check-channels-core.mjs' at the top of the file.

const noSleep = async () => {};

function page(htmlText, url, overrides = {}) {
  return { httpStatus: 200, finalUrl: url, html: htmlText, ...overrides };
}

function getPageFrom(routes) {
  return async (url) => {
    const entry = routes[url];
    if (entry === undefined) throw new Error(`unexpected request: ${url}`);
    return typeof entry === 'function' ? entry() : entry;
  };
}

function sequence(...items) {
  let index = 0;
  return () => {
    const item = items[Math.min(index++, items.length - 1)];
    if (item instanceof Error) throw item;
    return item;
  };
}

test('a Contact page confirmed by the public preview is OK', async () => {
  const calls = [];
  const profile = page(await html('contact.html'), 'https://t.me/zzqqxx_nonexistent');
  const preview = page(await html('preview.html'), 'https://t.me/s/zzqqxx_nonexistent');
  const row = await checkChannel('https://t.me/zzqqxx_nonexistent', {
    getPage: async (url) => {
      calls.push(url);
      return url === profile.finalUrl ? profile : preview;
    },
    sleep: noSleep,
    retryCount: 1,
  });
  assert.equal(row.status, 'OK');
  assert.equal(row.reason, 'public (contact page, preview confirms)');
  assert.deepEqual(row.contact_check, { preview: 'alive', recheck: null });
  assert.deepEqual(calls, ['https://t.me/zzqqxx_nonexistent', 'https://t.me/s/zzqqxx_nonexistent']);
});

test('zero-post preview still confirms a channel', async () => {
  const profile = page(await html('contact.html'), 'https://t.me/zzqqxx_nonexistent');
  const preview = page(await html('preview-empty.html'), 'https://t.me/s/zzqqxx_nonexistent');
  const row = await checkChannel('https://t.me/zzqqxx_nonexistent', {
    getPage: getPageFrom({ [profile.finalUrl]: profile, [preview.finalUrl]: preview }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'OK');
  assert.equal(row.contact_check.preview, 'alive');
});

test('a tilde og:title does not hide a Contact page', async () => {
  const url = 'https://t.me/qzxqzxqzxqzxqzx';
  const contact = page(await html('contact-tilde.html'), url);
  const row = await checkChannel(url, {
    getPage: getPageFrom({ [url]: contact, 'https://t.me/s/qzxqzxqzxqzxqzx': contact }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'BROKEN');
  assert.equal(row.reason, 'username does not exist');
  assert.equal(row.contact_check.preview, 'missing');
});

test('a still-Contact recheck stays BROKEN', async () => {
  const url = 'https://t.me/zzqqxx_nonexistent';
  const contact = page(await html('contact.html'), url);
  const routes = { [url]: contact, 'https://t.me/s/zzqqxx_nonexistent': contact };
  const row = await checkChannel(url, { getPage: getPageFrom(routes), sleep: noSleep });
  assert.equal(row.status, 'BROKEN');

  const rows = [row];
  await recheckRows(rows, {
    getPage: getPageFrom(routes),
    sleep: noSleep,
    recheckDelay: 0,
    betweenDelay: 0,
  });
  assert.equal(rows[0].status, 'BROKEN');
  assert.deepEqual(rows[0].recheck, { status: 'BROKEN', reason: 'username does not exist' });
  assert.equal(rows[0].contact_check.preview, 'missing');
  assert.equal(rows[0].contact_check.recheck, 'missing');
});

test('a recheck that sees View restores a Contact row', async () => {
  const url = 'https://t.me/zzqqxx_nonexistent';
  const contact = page(await html('contact.html'), url);
  const view = page(await html('view.html'), url);
  const row = await checkChannel(url, {
    getPage: getPageFrom({ [url]: contact, 'https://t.me/s/zzqqxx_nonexistent': contact }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'BROKEN');

  const rows = [row];
  await recheckRows(rows, {
    getPage: getPageFrom({ [url]: view }),
    sleep: noSleep,
    recheckDelay: 0,
    betweenDelay: 0,
  });
  assert.equal(rows[0].status, 'OK');
  assert.equal(rows[0].reason, 'public (contact page, recheck confirms)');
  assert.deepEqual(rows[0].recheck, { status: 'OK', reason: 'public' });
  assert.equal(rows[0].contact_check.preview, 'missing');
  assert.equal(rows[0].contact_check.recheck, 'alive');
});

test('an unconfirmed Contact page is UNVERIFIED, never BROKEN', async () => {
  const url = 'https://t.me/zzqqxx_nonexistent';
  const contact = page(await html('contact.html'), url);
  const brokenPreview = () => {
    throw new Error('preview unavailable');
  };
  const row = await checkChannel(url, {
    getPage: getPageFrom({ [url]: contact, 'https://t.me/s/zzqqxx_nonexistent': brokenPreview }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'UNVERIFIED');
  assert.equal(row.reason, 'unverified-contact');
  assert.deepEqual(row.contact_check, { preview: 'error', recheck: null });

  const rows = [row];
  await recheckRows(rows, {
    getPage: getPageFrom({ [url]: contact, 'https://t.me/s/zzqqxx_nonexistent': brokenPreview }),
    sleep: noSleep,
    recheckDelay: 0,
    betweenDelay: 0,
  });
  assert.equal(rows[0].status, 'UNVERIFIED');
  assert.equal(rows[0].reason, 'unverified-contact');
  assert.equal(rows[0].contact_check.recheck, 'error');
});

test('a profile fetch failure is UNVERIFIED with the error reason', async () => {
  const calls = [];
  const url = 'https://t.me/devjobs';
  const row = await checkChannel(url, {
    getPage: async (requested) => {
      calls.push(requested);
      throw new Error('boom');
    },
    sleep: noSleep,
    retryCount: 4,
  });
  assert.equal(row.status, 'UNVERIFIED');
  assert.equal(row.reason, 'fetch failed: boom');
  assert.equal(calls.length, 4);
});

test('a recovered fetch failure is public, not a confirmed contact', async () => {
  const url = 'https://t.me/devjobs';
  const failed = await checkChannel(url, {
    getPage: async () => {
      throw new Error('boom');
    },
    sleep: noSleep,
  });
  const view = page(await html('view.html'), url);
  const rows = [failed];
  await recheckRows(rows, {
    getPage: getPageFrom({ [url]: view }),
    sleep: noSleep,
    recheckDelay: 0,
    betweenDelay: 0,
  });
  assert.equal(rows[0].status, 'OK');
  assert.equal(rows[0].reason, 'public');
  assert.deepEqual(rows[0].recheck, { status: 'OK', reason: 'public' });
  assert.equal(rows[0].contact_check, undefined);
});

test('a non-2xx response and a non-Telegram final URL are unverified', async () => {
  const url = 'https://t.me/devjobs';
  const throttled = await checkChannel(url, {
    getPage: async () => page('', url, { httpStatus: 429 }),
    sleep: noSleep,
  });
  assert.equal(throttled.status, 'UNVERIFIED');
  assert.equal(throttled.reason, 'http 429');

  const redirected = await checkChannel(url, {
    getPage: async () => page(await html('telegram-org.html'), 'https://telegram.org/'),
    sleep: noSleep,
  });
  assert.equal(redirected.status, 'UNVERIFIED');
  assert.equal(redirected.reason, 'unexpected page');
});

test('retries inside the first pass turn Contact into OK', async () => {
  const url = 'https://t.me/devjobs';
  const contact = page(await html('contact.html'), url);
  const view = page(await html('view.html'), url);
  const calls = [];
  const next = sequence(contact, contact, view);
  const row = await checkChannel(url, {
    getPage: async (requested) => {
      calls.push(requested);
      return next();
    },
    sleep: noSleep,
    retryCount: 4,
  });
  assert.equal(row.status, 'OK');
  assert.equal(row.reason, 'public');
  assert.equal(calls.length, 3);
  assert.equal(row.contact_check, undefined);
});

test('invites and folders keep their current rules', async () => {
  const invite = page(await html('invite.html'), 'https://t.me/+abc');
  const row = await checkChannel('https://t.me/+abc', {
    getPage: getPageFrom({ 'https://t.me/+abc': invite }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'BROKEN');
  assert.equal(row.reason, 'invalid/expired invite link');

  const folder = page(await html('folder.html'), 'https://t.me/addlist/abc');
  const folderRow = await checkChannel('https://t.me/addlist/abc', {
    getPage: getPageFrom({ 'https://t.me/addlist/abc': folder }),
    sleep: noSleep,
  });
  assert.equal(folderRow.status, 'OK');
  assert.equal(folderRow.reason, 'folder');
});

test('summarize counts statuses and rechecks', () => {
  const rows = [
    { url: 'a', status: 'OK', reason: 'public' },
    {
      url: 'b',
      status: 'BROKEN',
      reason: 'username does not exist',
      recheck: { status: 'BROKEN', reason: 'username does not exist' },
    },
    {
      url: 'c',
      status: 'UNVERIFIED',
      reason: 'unverified-contact',
      recheck: { status: 'UNVERIFIED', reason: 'unverified-contact' },
    },
  ];
  assert.deepEqual(summarize(rows), {
    total: 3,
    ok: 1,
    broken: 1,
    unverified: 1,
    rechecked: 2,
    recheckedOk: 0,
    recheckedBroken: 1,
    recheckedUnverified: 1,
  });
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `node --test tests/check-channels.test.mjs`
Expected: FAIL with `checkChannel is not a function` (or an import error for the missing
exports).

- [ ] **Step 3: Implement `checkChannel`, `recheckRows` and `summarize`**

Implement in `scripts/check-channels-core.mjs`:

- `isTelegramHost(finalUrl)`: hostname, after stripping a leading `www.`, is one of
  `t.me`, `telegram.me`, `telegram.dog`.
- `row(url, result, profile)` builds the output object. Keep `checked_url`, `http_status`,
  `final_url`, `title`, `extra`, optional `description`, `action`, `page_title`, and the
  supplied `contact_check`.
- `getProfileWithRetry`: up to `retryCount` attempts (0-based `attempt`). On a thrown
  fetch, sleep `retryDelay * (attempt + 1)` and retry. On a Contact public page (or a
  generic invite without a count), sleep `retryDelay * (attempt + 1)` and retry while
  attempts remain. On the last attempt, classify.
- After a successful profile fetch: non-2xx → `UNVERIFIED` / `http <status>`; a final URL
  outside Telegram → `UNVERIFIED` / `unexpected page`.
- `probePreview(url, { getPage, sleep, previewDelay })`: sleep once, fetch
  `previewUrl(url)`, apply the same non-2xx/host guards, and return `alive` when
  `isView || isPreview`, `missing` when `isContact`, otherwise `error`. A thrown request is
  `error`.
- For a public Contact page: call `probePreview`, set
  `contact_check = { preview, recheck: null }`; `alive` → `OK` /
  `public (contact page, preview confirms)`; `missing` → `BROKEN` /
  `username does not exist`; `error` → `UNVERIFIED` / `unverified-contact`.
- A profile fetch that never succeeds → `UNVERIFIED` / `fetch failed: <message>`.
- `recheckRows`: select rows with `status` `BROKEN` or `UNVERIFIED`; if none, return
  without sleeping. Sleep `recheckDelay` once, then for each suspect call `checkChannel`
  again, apply the second result to the row, and set
  `row.recheck = { status: again.status, reason: again.reason }`. If the row had a
  `contact_check`, keep its first `preview` and set `recheck` to `alive` when the second
  result is `OK`, `missing` when `BROKEN`, `error` when `UNVERIFIED`. If the row had no
  `contact_check`, do not add one. If the row had `contact_check` and the second result is
  `OK`, set the final reason to `public (contact page, recheck confirms)`; otherwise use
  the second result's reason. Log `RECHECK <status> <url> | <final reason>` and sleep
  `betweenDelay` between suspects.
- `summarize` counts the final statuses and the rows that carry `recheck`.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `node --test tests/check-channels.test.mjs`
Expected: PASS, 19 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/check-channels-core.mjs tests/check-channels.test.mjs
git commit -m "feat: confirm live-check contacts before marking channels broken"
```

---

### Task 3: Thin CLI, batch report and the `--url`/`--out` guard

**Files:**
- Modify: `scripts/check-channels.mjs:1-136` (replace the internals with the core calls)
- Modify: `scripts/check-channels-core.mjs` (add the option parser)
- Modify: `tests/check-channels.test.mjs` (add the CLI option test)

**Interfaces:**
- Consumes: `checkChannel`, `recheckRows`, `summarize` from Task 2.
- Produces:
  - `parseCliOptions(argv) -> { out, limit, concurrency, delay, url }` with defaults
    `{ out: null, limit: 0, concurrency: 1, delay: 800, url: null }`.
  - `validateCliOptions(options) -> string | null`.
  - CLI behavior described below.

- [ ] **Step 1: Write the failing test**

Append to `tests/check-channels.test.mjs`:

```js
// Add parseCliOptions and validateCliOptions to the existing import from
// '../scripts/check-channels-core.mjs' at the top of the file.

test('parseCliOptions applies defaults and rejects a --url run without --out', () => {
  assert.deepEqual(parseCliOptions([]), {
    out: null,
    limit: 0,
    concurrency: 1,
    delay: 800,
    url: null,
  });

  const one = parseCliOptions(['--url', 'https://t.me/devjobs']);
  assert.equal(one.url, 'https://t.me/devjobs');
  assert.equal(one.out, null);
  assert.equal(
    validateCliOptions(one),
    '--url требует --out <tmp>: иначе общий evidence/channels_check.json перезапишется одной строкой',
  );
  assert.equal(validateCliOptions({ ...one, out: '.cache/check-one.json' }), null);
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `node --test tests/check-channels.test.mjs`
Expected: FAIL with `parseCliOptions is not a function`.

- [ ] **Step 3: Implement the parser and rewrite the CLI**

In the core, implement `parseCliOptions` with the same `has`/`value` behavior as the current
script, and `validateCliOptions` with the exact error string above. A missing value for
`--out` or `--url` must not crash.

Rewrite `scripts/check-channels.mjs` to:

1. Call `parseCliOptions(process.argv.slice(2))` at the very top; on a validation error,
   print it to `console.error` and `process.exit(1)` before reading `channels.json` or
   writing anything.
2. Resolve `outPath` from `options.out || OUT`.
3. Keep `ROOT`, `OUT`, `UA`, `sleep`, `groups`, `rows`, `seen`, the same target building and
   the `--limit`/`--url` filtering.
4. If `--url` was given and no target matches, print
   `--url не найден в channels.json: <url>` and exit 1 without writing.
5. Implement `getPage(url)` with the current `fetch`, `user-agent`, 20 s `AbortController`
   and `redirect: 'follow'`; return `{ httpStatus: res.status, finalUrl: res.url || url, html }`.
   Do not catch inside `getPage`; the core handles retries.
6. Keep the worker pool with `concurrency`, call `checkChannel(row.url, { getPage, sleep })`,
   push `{ source: row.source, ...result }`, print the current
   `STATUS url | reason` line, and keep the `delay`.
7. After the workers finish, `await recheckRows(results, { getPage, sleep, log: console.log })`
   — the core uses the default 5 s pause and 1 s gap and prints the `RECHECK` lines.
8. Sort by URL, `mkdirSync`, write JSON with two-space indentation and a trailing newline.
9. Print:

```js
const s = summarize(results);
console.log(`wrote ${outPath}: ${s.total} links, ${s.ok} OK, ${s.broken} BROKEN, ${s.unverified} UNVERIFIED`);
if (s.rechecked) {
  console.log(`recheck: ${s.rechecked} suspect row(s) -> ${s.recheckedOk} OK, ${s.recheckedBroken} BROKEN, ${s.recheckedUnverified} UNVERIFIED`);
  for (const row of results.filter((r) => r.recheck && r.status === 'BROKEN')) {
    console.log(`recheck still BROKEN: ${row.url} (${row.reason})`);
  }
  for (const row of results.filter((r) => r.recheck && r.status === 'UNVERIFIED')) {
    console.log(`recheck unverified: ${row.url} (${row.reason})`);
  }
}
```

- [ ] **Step 4: Run the unit tests**

Run: `node --test tests/check-channels.test.mjs`
Expected: PASS, 20 tests.

- [ ] **Step 5: Verify the CLI on one live channel**

Run:

```powershell
node scripts/check-channels.mjs --url https://t.me/devjobs
```

Expected: exit code 1 and the exact `--url требует --out <tmp>…` message; then:

```powershell
git status --short evidence/channels_check.json
```

Expected: no output — the shared evidence file was not touched.

Run:

```powershell
node scripts/check-channels.mjs --url https://t.me/devjobs --out .cache/check-one.json
```

Expected: a line beginning `OK     https://t.me/devjobs | public` and a final line
`wrote <...>\.cache\check-one.json: 1 links, 1 OK, 0 BROKEN, 0 UNVERIFIED`.

Also verify the no-match guard without writing:

```powershell
node scripts/check-channels.mjs --url https://t.me/not_in_channels_9137 --out .cache/check-none.json
```

Expected: exit code 1, `--url не найден в channels.json: …`, and no
`.cache/check-none.json` file.

- [ ] **Step 6: Commit**

```bash
git add scripts/check-channels.mjs scripts/check-channels-core.mjs tests/check-channels.test.mjs
git commit -m "feat: report confirmed and unverified live checks separately"
```

---

### Task 4: `verify-channels` warns on `UNVERIFIED`

**Files:**
- Modify: `scripts/verify-channels.mjs:158-167`
- Modify: `tests/verify-channels.test.mjs`

**Interfaces:**
- Consumes: the `status` values `OK`, `BROKEN`, `UNVERIFIED`.
- Produces: `verifyChannels` errors on an unknown status and warns on `UNVERIFIED`.

- [ ] **Step 1: Write the failing test**

Append to `tests/verify-channels.test.mjs`:

```js
test('warns on an UNVERIFIED live check and rejects an unknown status', () => {
  const unverified = verifyChannels(
    fixture({ check: [{ url: LIVE, status: 'UNVERIFIED', reason: 'unverified-contact' }] }),
  );
  assert.deepEqual(unverified.errors, []);
  assert.match(unverified.warnings.join('\n'), /UNVERIFIED/);

  const unknown = verifyChannels(
    fixture({ check: [{ url: LIVE, status: 'MAYBE', reason: 'x' }] }),
  );
  assert.match(unknown.errors.join('\n'), /unknown status MAYBE/);
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `node --test tests/verify-channels.test.mjs`
Expected: FAIL — the `UNVERIFIED` row produces neither a warning nor the expected error.

- [ ] **Step 3: Implement the status check**

In the `for (const row of check || [])` loop:

- If `row.status` is not one of `OK`, `BROKEN`, `UNVERIFIED`, push
  `channels_check.json: <url> has unknown status <status>` and continue.
- Keep the existing `BROKEN` + live error.
- If `row.status === 'UNVERIFIED'` and the URL is live, push a warning
  `channels_check.json: <url> is UNVERIFIED (<reason>) — recheck manually`.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `node --test tests/verify-channels.test.mjs`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/verify-channels.mjs tests/verify-channels.test.mjs
git commit -m "fix: warn on unverified live checks instead of failing"
```

---

### Task 5: Docs and contract tests

**Files:**
- Modify: `README.md:626-660` (files table)
- Modify: `evidence/README.md:76-94`
- Modify: `docs/manuals/channel-classification.ru.md:41,136-168,207-233`
- Modify: `docs/manuals/channel-review.ru.md:41,61-68,134`
- Modify: `tests/batch-list.test.mjs:570-635`

**Interfaces:**
- Consumes: the vocabulary and CLI behavior from Tasks 2-4.
- Produces: docs that match the new behavior; tests that fail when the docs drift.

- [ ] **Step 1: Write the failing doc assertions**

In `tests/batch-list.test.mjs`:

- In the `readme and the example JSON tell a new user what to run` test, add:
  `assert.match(readme, /check-channels-core\.mjs/);`
- In `evidence docs explain what each proof file is for`, add:
  `assert.match(doc, /UNVERIFIED/);`
  `assert.match(doc, /unverified-contact/);`
  `assert.match(doc, /t\.me\/s\//);`
- In `classification methodology documents the rules and refresh commands`, add:
  `assert.match(doc, /UNVERIFIED/);`
  `assert.match(doc, /t\.me\/s\//);`
  `assert.match(doc, /--out/);`
- In `channel review manual documents the keep/drop rule and the human gate`, add:
  `assert.match(doc, /UNVERIFIED/);`

- [ ] **Step 2: Run the docs tests and verify they fail**

Run: `node --test tests/batch-list.test.mjs`
Expected: FAIL on the new assertions.

- [ ] **Step 3: Update the docs**

`README.md` files table:

- Change the `evidence/channels_check.json` row to
  `live-проверка всех ссылок (\`OK\` / \`BROKEN\` / \`UNVERIFIED\`)`.
- Add after `scripts/check-channels.mjs`:
  `| \`scripts/check-channels-core.mjs\` | правило проверки: страница канала, публичная лента последних постов, перепроверка |`

`evidence/README.md`:

- Replace the `status`/`reason` list with the three statuses and the reasons from the spec,
  including `unverified-contact`, `http <status>` and `unexpected page`.
- Document `contact_check` and `recheck` with the values from Task 2.
- Extend the 2026-12-13 false-positive paragraph: one Contact page is not a verdict; the
  checker opens `t.me/s/<handle>` and rechecks every `BROKEN`/`UNVERIFIED` row at the end.
- Add the sentence that `UNVERIFIED` is a warning for `verify` and is ignored by the
  classifier.
- Keep the current counts line as `365 OK`, `0 BROKEN`, `0 UNVERIFIED`; Task 6 replaces it
  with the actual numbers and the run date.

`docs/manuals/channel-classification.ru.md`:

- Update the flag list at line 41: the end-of-batch recheck is automatic; no separate flag.
- Rewrite the «Dead links» opening rule (lines 136-147) to require both pages and the
  recheck, and define `OK` / `BROKEN` / `UNVERIFIED` as in the spec.
- Add the `--url` + `--out` requirement and the manual recheck command. State that a
  `--url` not present in `channels.json` is an error and writes nothing.
- Update the refresh step 3 (lines 218-226): confirmed `BROKEN` still needs the human gate;
  `UNVERIFIED` is rechecked manually and never removed automatically.
- Note that `classify-channels.mjs` reads only `BROKEN`, so `UNVERIFIED` is ignored.

`docs/manuals/channel-review.ru.md`:

- Change the evidence table row to `OK / BROKEN / UNVERIFIED`.
- Replace the BL-8 paragraph in step 4: the checker confirms Contact against the public
  preview and rechecks suspects; only a confirmed `BROKEN` is proposed; `UNVERIFIED` means
  Telegram gave no clear answer and needs a manual look.
- Update the troubleshooting row about dropping on a batch `BROKEN`.

- [ ] **Step 4: Run the docs tests and verify they pass**

Run: `node --test tests/batch-list.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add README.md evidence/README.md docs/manuals/channel-classification.ru.md docs/manuals/channel-review.ru.md tests/batch-list.test.mjs
git commit -m "docs: document the live-check contact rule and UNVERIFIED status"
```

---

### Task 6: Full batch, evidence, close BL-8 and final verification

**Files:**
- Regenerate: `evidence/channels_check.json`
- Modify: `evidence/README.md` (counts and date)
- Modify: `BACKLOG.md` (remove BL-8)
- Modify: `docs/DONE.md` (add BL-8)

**Interfaces:**
- Consumes: everything from Tasks 1-5.
- Produces: the final evidence snapshot and the closed backlog item.

- [ ] **Step 1: Run the full live check**

Run: `node scripts/check-channels.mjs`
Expected: after roughly 6-10 minutes, a final line like
`wrote ...\evidence\channels_check.json: 365 links, 365 OK, 0 BROKEN, 0 UNVERIFIED`.
If any suspects were rechecked, the `recheck:` line appears and lists still-broken or
unverified rows.

If a **confirmed** `BROKEN` row still exists in `channels.json`, do not remove it here:
open the link, present the row to the user (BL-1 gate), and stop. The checker task may
still be committed, but the closure waits for that decision.

The optional reproduction attempt from the spec is not a separate task or a gate. If the
full run surfaces a transient Contact, the `contact_check` and `recheck` fields are the
evidence; mention it in the `evidence/README.md` note in Step 2. Do not build a separate
probe harness for it.

- [ ] **Step 2: Record the actual counts**

Run:

```powershell
node -e "const c=require('./evidence/channels_check.json'); console.log(c.length, c.filter(x=>x.status==='OK').length, c.filter(x=>x.status==='BROKEN').length, c.filter(x=>x.status==='UNVERIFIED').length)"
```

Expected: `365 365 0 0` in the healthy case; otherwise the real numbers. Update the counts
line and the date in `evidence/README.md` to these values.

- [ ] **Step 3: Move BL-8 to `docs/DONE.md`**

- Delete the whole `## BL-8 — …` section from `BACKLOG.md`.
- Add it to `docs/DONE.md` under the existing id, with
  `**Status:** done 2026-12-13.` and the original motivation, investigation, required
  behavior and acceptance criteria.
- Add a `### Result` section with:
  - the rule: `t.me/s/<handle>` is the second signal; every `BROKEN`/`UNVERIFIED` row is
    rechecked at the end;
  - the new `UNVERIFIED` / `unverified-contact` state;
  - the test file and the fixtures that pin View, transient Contact, missing, zero-post
    preview, `og:title` = `~`, the `telegram.org` redirect and fetch-error recovery;
  - the actual full-batch counts from Step 2.

- [ ] **Step 4: Run the full checks**

Run:

```powershell
npm test
npm run verify
```

Expected: all tests pass; `verify: OK` with `365 links in 24 roles`, `check rows 365`.
A red `verify` because of a confirmed `BROKEN` row means the human gate is still open.

- [ ] **Step 5: Commit**

```bash
git add evidence/channels_check.json evidence/README.md BACKLOG.md docs/DONE.md
git commit -m "feat: close BL-8 with a confirmed live-check rule"
```

---

## Handoff

- **Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\live-check-contact`
  — exists, branch `fix/live-check-contact`, dependencies installed with `npm ci`.
- **Branch:** `fix/live-check-contact`, based on `main@a00f4d3` (the approved design and the
  BL-5 merge). The worktree is clean.
- **Already done:** the design doc
  `docs/superpowers/specs/2026-12-13-live-check-contact-design.md` is committed on `main`
  (`ec9a2eb`, amended by `a00f4d3`); the comprehension-log row is committed in `ec9a2eb`.
  No implementation code exists yet.
- **Start with:** Task 1. Run `git merge main` first; `main` is shared with the BL-6
  (`post-link-expansion`) and BL-7 (`bl7-services-directory`) worktrees and may have moved.
- **Commands:**
  - `npm test` — baseline 199 tests pass; at the end it must be all green.
  - `npm run verify` — baseline `verify: OK`, `365 links in 24 roles`, `check rows 365`.
  - `node --test tests/check-channels.test.mjs` — focused tests while building.
  - `node scripts/check-channels.mjs --url https://t.me/devjobs --out .cache/check-one.json`
    — one live row, `.cache` is git-ignored.
  - `node scripts/check-channels.mjs` — the full batch; expect `365 links, 365 OK,
    0 BROKEN, 0 UNVERIFIED` in the healthy case.
- **Expected output:** `npm test` all green; `npm run verify` → `verify: OK`; the full batch
  prints `365 links, 365 OK, 0 BROKEN, 0 UNVERIFIED`; `evidence/channels_check.json` is
  regenerated and `git status` is clean after the final commit.
- **Open gates:** none for the design. The only stop sign is a confirmed `BROKEN` link that
  is still in `channels.json`: open it, present it to the user (BL-1), and do not remove it
  without approval.
- **Finish:** BL-8 is gone from `BACKLOG.md`, present in `docs/DONE.md` with `Status: done`,
  `npm test` and `npm run verify` pass, and the worktree is clean on
  `fix/live-check-contact`. Merge `main` into the branch, run both commands again, merge the
  branch into `main`, then remove the worktree and delete the branch (AGENTS.md lifecycle).
- **Files touched:** `scripts/check-channels-core.mjs` (new), `scripts/check-channels.mjs`,
  `scripts/verify-channels.mjs`, `tests/check-channels.test.mjs` (new),
  `tests/verify-channels.test.mjs`, `tests/batch-list.test.mjs`,
  `tests/fixtures/check-pages/*.html` (new), `README.md`, `evidence/README.md`,
  `evidence/channels_check.json`, `docs/manuals/channel-classification.ru.md`,
  `docs/manuals/channel-review.ru.md`, `BACKLOG.md`, `docs/DONE.md`.
