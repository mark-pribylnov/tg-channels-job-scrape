# Post Link Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An opt-in `--links` run follows the outbound vacancy links of a post once, caches the fetched page, and adds its title, final URL and cleaned text to the same post card; without the flag the dump is unchanged.

**Architecture:** A new dependency-free module `scripts/post-links.mjs` owns selection (whitelist + job-signal score), page extraction (JSON-LD `JobPosting` first, then `main`/`article`/`body`), disk cache and sequential fetching. `start.mjs` imports it, passes `--links` through `parseArgs`, enriches decorated posts before writing, and renders a new section in `buildMarkdown`. Failures are values, never exceptions.

**Tech Stack:** Node.js 18+ ESM, built-in `fetch`, `node:crypto`, `node:fs/promises`; `node:test` + `node:assert/strict`; no new npm dependency.

**Spec:** `docs/superpowers/specs/2026-12-13-post-link-expansion-design.md`

**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\post-link-expansion`
**Branch:** `feature/post-link-expansion`

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| Opt-in `--links`, not a separate script | confirmed | user approved 2026-12-13 |
| Whitelist + job-signal score for unknown hosts | confirmed | user approved 2026-12-13 |
| Fetched text in the same post card | confirmed | user approved 2026-12-13 |
| One hop, no crawler, no login walls | confirmed | — |
| Default output unchanged without `--links` | confirmed | — |
| 20 links per post, 20 000 chars per page | confirmed | spec constants |

## Global Constraints

- No new npm dependency. Node 18+ ESM, built-in `fetch`, `node:crypto`, `node:fs/promises`.
- All user-facing text is Russian, in the existing README/`usage()` voice.
- Without `--links`, `buildMarkdown` output and every result file stay byte-identical to today.
- One hop only: never follow a link found on a fetched page.
- The cache lives under `.cache/post-links/` (`.cache/` is already git-ignored) and never enters git.
- Fetch sequentially, with `--delay` between real downloads; cache hits do not sleep.
- A link failure (`403`, `404`, non-HTML, network, timeout) is recorded with a reason and never fails the channel or changes the exit code.
- Tests run with `node --test "tests/*.test.mjs"`; `npm test` must stay green.
- Documentation (`README.md`, `usage()`, contract tests, `docs/manuals/post-links.md`) ships in the same commit as the behavior.

## Review Focus

- A post whose only links are `t.me`, shorteners or social profiles must fetch nothing and render no section.
- A failure cached by the first run must be reported again on the second run without a retry; only `--links-fresh` retries it.
- A page without JSON-LD and with a large body must yield the `main`/`article` text, not the nav, header or footer.
- A fetched description longer than 20 000 chars must be cut once, with the truncation marker and `truncated: true`.
- A failed fetch must leave the rest of the card, the other links and the run exit code untouched.

---

### Task 1: Link selection and anchor text

**Files:**
- Create: `scripts/post-links.mjs`
- Modify: `start.mjs:428-486` (helpers and `parsePosts`), `start.mjs:1556-1581` (exports)
- Test: `tests/post-links.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `MAX_LINKS_PER_POST = 20`
  - `canonicalUrl(raw) -> string` — decodes HTML entities once more, drops the fragment and tracking params (`utm_*`, `from`, `hhtmFrom`, `yclid`, `gclid`, `fbclid`), sorts the remaining params.
  - `selectVacancyLinks(post) -> { links: Array<{ url, canonical, anchor, reason }>, skipped: number }`, where `post` is `{ text: string, links: string[], linkTexts: Record<string, string> }`.
  - `parsePosts(html)` exported from `start.mjs`; each post gains `linkTexts` (href → anchor text) while `links` keeps its current shape and order.
  - `decodeEntities` and `toPlainText` moved into `scripts/post-links.mjs` and imported by `start.mjs`.

- [ ] **Step 1: Write the failing tests**

Create `tests/post-links.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parsePosts } from '../start.mjs';
import { canonicalUrl, selectVacancyLinks } from '../scripts/post-links.mjs';

const preview = () => readFile(new URL('./fixtures/hcareers_jobs.html', import.meta.url), 'utf8');

test('parsePosts keeps the anchor text next to every link', async () => {
  const posts = parsePosts(await preview());
  assert.deepEqual(posts.map((p) => p.id), [2761, 2762]);
  const job = posts[0].links.find((url) => url.includes('/job/3eb1b688'));
  assert.match(posts[0].linkTexts[job], /Middle QA Engineer/);
});

test('the @hcareers_jobs digest selects only concrete vacancy links', async () => {
  const posts = parsePosts(await preview());
  const { links } = selectVacancyLinks(posts[0]);
  assert.equal(links.length, 4);
  assert.equal(links.every((link) => /h\.careers\/job\//.test(link.canonical)), true);
  assert.equal(links.some((link) => /\/search|\/jobs/.test(link.canonical)), false);
});

test('canonicalUrl drops the fragment and tracking parameters', () => {
  assert.equal(
    canonicalUrl('https://hh.ru/vacancy/123?query=junior&amp;hhtmFrom=list#top'),
    'https://hh.ru/vacancy/123',
  );
});

test('shorteners, social profiles, t.me and board indexes are skipped', () => {
  const post = {
    text: 'Подборка вакансий',
    links: [
      'https://t.me/workvc/1',
      'https://clck.ru/3XFKmo',
      'https://vk.com/somechannel',
      'https://h.careers/jobs',
      'https://hh.ru/search/vacancy?text=qa',
      'https://hh.ru/vacancy/42?utm_source=tg',
    ],
  };
  const { links, skipped } = selectVacancyLinks(post);
  assert.deepEqual(links.map((link) => link.canonical), ['https://hh.ru/vacancy/42']);
  assert.equal(skipped, 5);
});

test('an unknown host is selected only with a job signal score of 3 or more', () => {
  const jobPost = {
    text: 'Ищем backend-разработчика, отклик по ссылке.',
    links: ['https://acme.example/careers/backend'],
    linkTexts: { 'https://acme.example/careers/backend': 'Откликнуться' },
  };
  assert.equal(selectVacancyLinks(jobPost).links.length, 1);

  const newsPost = {
    text: 'Новости компании за неделю.',
    links: ['https://acme.example/blog/hello'],
    linkTexts: { 'https://acme.example/blog/hello': 'Читать' },
  };
  assert.equal(selectVacancyLinks(newsPost).links.length, 0);
});

test('a post is capped at 20 followed links', () => {
  const links = Array.from({ length: 25 }, (_, i) => `https://hh.ru/vacancy/${i + 1}`);
  const { links: selected, skipped } = selectVacancyLinks({ text: 'Вакансии', links });
  assert.equal(selected.length, 20);
  assert.equal(skipped, 5);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/post-links.test.mjs`
Expected: FAIL — `scripts/post-links.mjs` does not exist and `parsePosts` is not exported.

- [ ] **Step 3: Implement selection in `scripts/post-links.mjs`**

Export `decodeEntities` and `toPlainText` by moving the current bodies from `start.mjs:430-452`. In `start.mjs`, import them from `./scripts/post-links.mjs` and delete the local copies. Extend `parsePosts`:

```js
const linkTexts = {};
for (const m of raw.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
  const href = decodeEntities(m[1]);
  if (/^(https?:|tg:)/i.test(href) && !(href in linkTexts)) {
    linkTexts[href] = toPlainText(m[2]).trim();
  }
}
```

and push `linkTexts` with the post. Keep the existing `links` computation untouched. Export `parsePosts` from `start.mjs`.

In `scripts/post-links.mjs`, define:

- `SKIP_HOSTS` — exact or suffix hosts from the spec: `t.me`, `telegram.me`, `telegram.dog`, `clck.ru`, `bit.ly`, `tinyurl.com`, `goo.gl`, `is.gd`, `t.co`, `vk.cc`, `lnkd.in`, `cutt.ly`, `shorturl.at`, `u.to`, `ya.cc`, `vk.com`, `ok.ru`, `instagram.com`, `facebook.com`, `twitter.com`, `x.com`, `youtube.com`, `youtu.be`, `tiktok.com`, `threads.net`.
- `WHITELIST` — ordered `{ host, path }` regex pairs from the spec table; `host` matches the hostname or a subdomain (`(^|\.)hh\.ru$`), `path` matches `url.pathname`.
- `INDEX_PATH = /(?:^|\/)(?:jobs?|vacanc(?:y|ies)|careers?|search|jobsearch)\/?$/i` — a path with no concrete id.
- `JOB_WORDS = /vacanc|vacancy|job|career|position|opening|apply|hiring|vakans|rabota|вакан|работ/i`.
- `HOST_WORDS = /career|jobs?|hr|talent|apply/i`.
- `ANCHOR_WORDS = /вакан|работ|ищем|отклик|job|vacan|career|apply|hiring|позици|должност/i`.
- `POST_WORDS = /ваканс|ищем|в поиске|найм|отклик|\bjob\b|vacancy|hiring|apply|зарплат|salary|требовани|обязанност/i`.
- `canonicalUrl` — parse with `new URL`; return the original string when parsing fails; delete listed params; `url.hash = ''`; return `url.toString()` with a trailing `?` trimmed.
- `linkScore(url, anchor, postText)` — the spec's +2/+1/+1/+1.
- `selectVacancyLinks(post)` — iterate `post.links` in order; skip non-http(s), `SKIP_HOSTS`, `INDEX_PATH`, and unknown hosts with `score < 3`; dedupe by canonical; count skipped; stop at `MAX_LINKS_PER_POST` (the rest count as `skipped`); return `reason` = `'whitelist'` or `'score'`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/post-links.test.mjs`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add start.mjs scripts/post-links.mjs tests/post-links.test.mjs
git commit -m "feat: select vacancy links and keep anchor text"
```

---

### Task 2: Page text extraction

**Files:**
- Modify: `scripts/post-links.mjs`
- Test: `tests/post-links.test.mjs`

**Interfaces:**
- Consumes: `decodeEntities`, `toPlainText` from Task 1.
- Produces: `MAX_TEXT_CHARS = 20000`; `extractJobPage(html, { maxChars = MAX_TEXT_CHARS } = {}) -> { title, company, location, text, truncated }`, where `title`, `company`, `location` and `text` are strings and `truncated` is a boolean.

- [ ] **Step 1: Write the failing tests**

Append to `tests/post-links.test.mjs`:

```js
import { extractJobPage } from '../scripts/post-links.mjs';

test('a JobPosting JSON-LD page yields title, company and description without the site chrome', async () => {
  const html = await readFile(new URL('./fixtures/hcareers-job.html', import.meta.url), 'utf8');
  const page = extractJobPage(html);
  assert.equal(page.title, 'Старший менеджер продукта (WMS)');
  assert.equal(page.company, 'Lamoda');
  assert.equal(page.location, 'г. Москва');
  assert.match(page.text, /Чем предстоит заниматься/);
  assert.doesNotMatch(page.text, /Меню Войти|Подвал сайта/);
  assert.equal(page.truncated, false);
});

test('hh.ru JSON-LD is read too', async () => {
  const html = await readFile(new URL('./fixtures/hh-vacancy.html', import.meta.url), 'utf8');
  const page = extractJobPage(html);
  assert.equal(page.title, 'Стажер-разработчик бизнес-приложений');
  assert.equal(page.company, 'Bellerage');
  assert.match(page.text, /1С — это платформа/);
});

test('without JSON-LD the main/article text wins over nav and footer', () => {
  const html = '<html><head><title>Dev</title></head><body><nav>Меню</nav><header>Шапка</header><main><p>Требования: Python</p></main><footer>Подвал</footer></body></html>';
  const page = extractJobPage(html);
  assert.equal(page.text, 'Требования: Python');
  assert.equal(page.title, 'Dev');
});

test('malformed JSON-LD falls back to the page text', () => {
  const html = '<html><body><script type="application/ld+json">{oops</script><main>Текст вакансии</main></body></html>';
  assert.equal(extractJobPage(html).text, 'Текст вакансии');
});

test('a description longer than the cap is cut once with a marker', () => {
  const description = 'а'.repeat(30000);
  const html = `<html><body><script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', title: 'X', description })}</script></body></html>`;
  const page = extractJobPage(html);
  assert.equal(page.truncated, true);
  assert.equal(page.text.startsWith('а'.repeat(100)), true);
  assert.match(page.text, /\[…обрезано: показаны первые 20000 символов\]$/);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/post-links.test.mjs`
Expected: FAIL — `extractJobPage` is not exported.

- [ ] **Step 3: Implement `extractJobPage`**

1. Collect every `<script type="application/ld+json">` body; `JSON.parse` each in `try/catch`, flatten arrays and `@graph`, and take the first item whose `@type` (string or array) includes `JobPosting`.
2. Build the text: `title`, `company` (`hiringOrganization.name`), `location` (join non-empty `addressLocality`, `addressRegion`, `addressCountry` from `jobLocation`, handling an array), then `toPlainText(description)`.
3. Without a `JobPosting`, choose the first matching region of `main`, `article`, `[role=main]`, `.vacancy-description`, `[data-qa=vacancy-description]`, `body`; remove `script|style|noscript|nav|header|footer|aside|form|svg|iframe` blocks before `toPlainText`.
4. Title fallback: `og:title`, then `<title>`; strip a trailing ` | …` site suffix from `<title>` only.
5. Join non-empty parts with `\n\n`, collapse 3+ blank lines, and if the result is longer than `maxChars`, `slice(0, maxChars)` and append `\n\n[…обрезано: показаны первые ${maxChars} символов]`; set `truncated`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/post-links.test.mjs`
Expected: PASS (11 tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/post-links.mjs tests/post-links.test.mjs
git commit -m "feat: extract vacancy text from JSON-LD or page body"
```

---

### Task 3: Cached fetching with failure reasons

**Files:**
- Modify: `scripts/post-links.mjs`
- Test: `tests/post-links.test.mjs`

**Interfaces:**
- Consumes: `selectVacancyLinks`, `extractJobPage`, `canonicalUrl`.
- Produces:
  - `followPostLinks(post, options = {}) -> Promise<{ links, fetched, cached, failed }>`, with `options = { cacheDir, fetchImpl = fetch, delayMs = 0, fresh = false, maxChars = MAX_TEXT_CHARS, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }`.
  - Each entry: `{ url, canonical, anchor, ok, status, reason, title, company, location, text, truncated, finalUrl, fetchedAt, cached }`. `status` is `'ok'` or a reason such as `'HTTP 403'`, `'не HTML: application/pdf'`, `'Ошибка сети: истекло время ожидания'`.
  - `expandPostLinks(posts, options) -> Promise<{ posts, stats }>`: attaches `linked` to each post and returns `stats = { selected, fetched, cached, failed, overLimit, failures: [{ url, reason }] }`.

- [ ] **Step 1: Write the failing tests**

Append to `tests/post-links.test.mjs`:

```js
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { followPostLinks, expandPostLinks } from '../scripts/post-links.mjs';

const jobHtml = '<html><body><script type="application/ld+json">{"@type":"JobPosting","title":"Dev","description":"Body"}</script></body></html>';

function postWith(urls) {
  return { text: 'Ищем разработчика', links: urls, linkTexts: {} };
}

test('the first run downloads and the second run is served from cache', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-cache-'));
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    return { ok: true, status: 200, url, headers: new Map([['content-type', 'text/html; charset=utf-8']]), text: async () => jobHtml };
  };
  const post = postWith(['https://hh.ru/vacancy/1']);

  const first = await followPostLinks(post, { cacheDir, fetchImpl });
  assert.equal(first.fetched, 1);
  assert.equal(first.cached, 0);
  assert.equal(first.links[0].title, 'Dev');

  const second = await followPostLinks(post, { cacheDir, fetchImpl });
  assert.equal(calls, 1);
  assert.equal(second.cached, 1);
  assert.equal(second.fetched, 0);
});

test('a cached failure is reported again without a retry', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-fail-cache-'));
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    return { ok: false, status: 404, url, headers: new Map(), text: async () => '' };
  };
  const post = postWith(['https://hh.ru/vacancy/404']);
  const first = await followPostLinks(post, { cacheDir, fetchImpl });
  const second = await followPostLinks(post, { cacheDir, fetchImpl });
  assert.equal(first.failed, 1);
  assert.equal(second.failed, 1);
  assert.equal(second.links[0].reason, 'HTTP 404');
  assert.equal(calls, 1);
});

test('--links-fresh bypasses the cache', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-fresh-'));
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    return { ok: true, status: 200, url, headers: new Map([['content-type', 'text/html']]), text: async () => jobHtml };
  };
  const post = postWith(['https://hh.ru/vacancy/1']);
  await followPostLinks(post, { cacheDir, fetchImpl });
  await followPostLinks(post, { cacheDir, fetchImpl, fresh: true });
  assert.equal(calls, 2);
});

test('a failed link is reported with a reason and does not stop the others', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-fail-'));
  const fetchImpl = async (url) => {
    if (url.endsWith('/2')) return { ok: false, status: 403, url, headers: new Map(), text: async () => '' };
    return { ok: true, status: 200, url, headers: new Map([['content-type', 'text/html']]), text: async () => jobHtml };
  };
  const result = await followPostLinks(postWith(['https://hh.ru/vacancy/1', 'https://hh.ru/vacancy/2']), { cacheDir, fetchImpl });
  assert.equal(result.failed, 1);
  assert.equal(result.links[1].ok, false);
  assert.equal(result.links[1].reason, 'HTTP 403');
  assert.equal(result.links[0].ok, true);
});

test('a non-HTML response is recorded, not extracted', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-pdf-'));
  const fetchImpl = async (url) => ({ ok: true, status: 200, url, headers: new Map([['content-type', 'application/pdf']]), text: async () => 'pdf' });
  const result = await followPostLinks(postWith(['https://hh.ru/vacancy/1']), { cacheDir, fetchImpl });
  assert.equal(result.links[0].ok, false);
  assert.equal(result.links[0].reason, 'не HTML: application/pdf');
});

test('expandPostLinks attaches linked pages and a channel summary', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-expand-'));
  const fetchImpl = async (url) => ({ ok: true, status: 200, url, headers: new Map([['content-type', 'text/html']]), text: async () => jobHtml });
  const { posts, stats } = await expandPostLinks([postWith(['https://hh.ru/vacancy/1'])], { cacheDir, fetchImpl });
  assert.equal(posts[0].linked.length, 1);
  assert.deepEqual(stats, { selected: 1, fetched: 1, cached: 0, failed: 0, overLimit: 0, failures: [] });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/post-links.test.mjs`
Expected: FAIL — `followPostLinks` and `expandPostLinks` are not exported.

- [ ] **Step 3: Implement fetching and cache**

- Cache path: `join(cacheDir, createHash('sha256').update(canonical).digest('hex') + '.json')`; `mkdir(cacheDir, { recursive: true })` before the first write.
- Read a cached entry when `!fresh`; mark `cached: true`. Write the entry after a real fetch, success or failure.
- Fetch with the scraper UA, `accept-language: ru-RU`, `redirect: 'follow'`, `AbortSignal.timeout(15000)`.
- `!res.ok` → `ok: false`, `reason: 'HTTP ' + res.status`, `status` the same.
- Content type without `text/html` or `application/xhtml+xml` → `'не HTML: <type>'`.
- A thrown error or timeout → `'Ошибка сети: <message>'`.
- Call `sleep(delayMs)` only after a real download when `delayMs > 0`.
- `followPostLinks` never throws for one link; `expandPostLinks` also catches a per-post cache I/O error, records it as a failure on the first link and continues.
- Mark all cache entries with `fetchedAt` (ISO string) and `cached` excluded from the file.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/post-links.test.mjs`
Expected: PASS (17 tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/post-links.mjs tests/post-links.test.mjs
git commit -m "feat: cache fetched vacancy pages and report failures"
```

---

### Task 4: `--links` CLI, card section and docs

**Files:**
- Modify: `start.mjs` (`parseArgs` at 326-426, `buildMarkdown` at 748-806, `runBatch` at 1189-1381, `runSingle` at 1475-1554, `usage()` at 46-156, exports)
- Modify: `README.md` §4, §6, §8, §9, §10
- Create: `docs/manuals/post-links.md`
- Test: `tests/post-links.test.mjs`, `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: `expandPostLinks`, `MAX_LINKS_PER_POST`, `MAX_TEXT_CHARS` from Task 3.
- Produces:
  - `parseArgs(...)` gains `links: boolean` and `linksFresh: boolean`; `--links-fresh` without `--links` throws `--links-fresh работает только вместе с --links.`
  - `buildMarkdown({ ..., links = false })`; a post with `linked` renders the section only when `links` is true.
  - `runBatch(args, deps)` accepts `deps.expandPostLinks` for tests; `runSingle` uses the real one.
  - Console summary: `Ссылки-вакансии @<channel>: <N> отобрано, <M> из кеша, <K> скачано, <F> ошибок.`
  - Failure line: `  не скачано: <url> — <reason>`
  - Over-limit line: `  сверх лимита: <N> ссылок не скачано (в посте больше 20)`

- [ ] **Step 1: Write the failing tests**

Append to `tests/post-links.test.mjs`:

```js
import { buildMarkdown } from '../start.mjs';

test('buildMarkdown adds the section only when links is on', () => {
  const post = {
    id: 1,
    iso: '2026-12-13T00:00:00.000Z',
    url: 'https://t.me/hcareers_jobs/1',
    views: '',
    reactions: [],
    media: [],
    links: ['https://h.careers/job/1'],
    hints: { title: '', company: '', salary: '', location: '' },
    contacts: { phones: [], emails: [], mentions: [] },
    text: 'Подборка вакансий',
    linked: [
      { url: 'https://h.careers/job/1', finalUrl: 'https://h.careers/job/1', ok: true, status: 'ok', title: 'Dev', company: 'Acme', location: 'Москва', text: 'Текст вакансии', truncated: false },
      { url: 'https://h.careers/job/2', ok: false, status: 'HTTP 403', reason: 'HTTP 403' },
    ],
  };
  const payload = { channel: 'hcareers_jobs', title: '', posts: [post], mode: 'последние 1' };
  const plain = buildMarkdown(payload);
  assert.doesNotMatch(plain, /Ссылки-вакансии/);

  const withLinks = buildMarkdown({ ...payload, links: true });
  assert.match(withLinks, /\*\*Ссылки-вакансии:\*\*/);
  assert.match(withLinks, /\*\*Ссылка 1: Dev\*\*/);
  assert.match(withLinks, /- компания: Acme/);
  assert.match(withLinks, /Текст вакансии/);
  assert.match(withLinks, /\*\*Ссылка 2:\*\* не скачана — HTTP 403/);
});
```

Append to `tests/batch-list.test.mjs`:

```js
test('parseArgs accepts --links and --links-fresh', () => {
  const args = parseArgs(['workvc', '--links', '--links-fresh']);
  assert.equal(args.links, true);
  assert.equal(args.linksFresh, true);
});

test('parseArgs rejects --links-fresh without --links', () => {
  assert.throws(() => parseArgs(['workvc', '--links-fresh']), {
    message: '--links-fresh работает только вместе с --links.',
  });
});

test('usage documents --links, the cache and the limits', () => {
  const text = usage();
  assert.match(text, /--links\b/);
  assert.match(text, /--links-fresh/);
  assert.match(text, /\.cache\/post-links/);
  assert.match(text, /до 20 000 символов/);
  assert.match(text, /один переход/);
});

test('readme documents --links and the manual', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /--links/);
  assert.match(readme, /--links-fresh/);
  assert.match(readme, /Ссылки-вакансии/);
  assert.match(readme, /docs\/manuals\/post-links\.md/);
});

test('runBatch writes fetched link text into the card', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-links-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['hcareers_jobs']), 'utf8');
  const result = await runBatch(batchArgs(dir, listPath, { links: true }), {
    scrapeChannel: async ({ channel }) => sampleResult(channel),
    expandPostLinks: async (posts) => ({
      posts: posts.map((post) => ({ ...post, linked: [
        { url: 'https://h.careers/job/1', ok: true, status: 'ok', title: 'Dev', text: 'Текст вакансии', truncated: false },
      ] })),
      stats: { selected: 1, fetched: 1, cached: 0, failed: 0, failures: [] },
    }),
  });
  assert.equal(result.exitCode, 0);
  const md = await readFile(join(result.runFolder, 'hcareers_jobs.md'), 'utf8');
  assert.match(md, /Ссылки-вакансии/);
  assert.match(md, /Текст вакансии/);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/post-links.test.mjs tests/batch-list.test.mjs`
Expected: FAIL — unknown options, no `links` field, no section.

- [ ] **Step 3: Implement the CLI and the card section**

In `parseArgs` defaults add `links: false`, `linksFresh: false`; parse `--links` and `--links-fresh`; after the loop throw the exact message when `linksFresh && !links`.

In `runSingle`, after the `result.empty` branch and before choosing the base name:

```js
let posts = result.posts;
let linksStats = null;
if (args.links) {
  const expanded = await expandPostLinks(posts, { cacheDir: POST_LINKS_CACHE, delayMs: args.delay, fresh: args.linksFresh });
  posts = expanded.posts;
  linksStats = expanded.stats;
}
```

Use `posts` in every `writeOutputs` call and pass `links: args.links`. After the file line, print the summary and failures.

In `runBatch`, add `const expand = deps.expandPostLinks ?? expandPostLinks;` near `scrape`; after a non-empty result, run the same block with `channelLabel`, use `posts` in `writeMarkdownFile`, and print the summary. Never put a link failure into `failures`.

In `buildMarkdown`, add `links = false` to the destructuring; in the header legend add the extra bullet only when `links`; after the text fence, render `**Ссылки-вакансии:**` and for each `p.linked` entry render the block from the spec. Escape nothing: the text is inside a `~~~~text` fence. Use `encodeURI`-free original URLs.

Set `const POST_LINKS_CACHE = join('.cache', 'post-links');` near `DEFAULT_DELAY`.

- [ ] **Step 4: Update the docs**

- `usage()`: add the two option lines, the two examples and the paragraph from the spec. Keep the wording aligned with README.
- `README.md` §4: three table rows (`--links` for one channel, for a list, `--links-fresh`) and a `### Текст вакансии по ссылке` subsection with the command, what is followed, the 20/20 000 limits, the cache and the "default unchanged" sentence.
- `README.md` §6: a sample `Ссылки-вакансии` block and a fields-table row.
- `README.md` §8: one bullet on one hop, the cache, the cap and failure handling.
- `README.md` §9: rows for `--links-fresh работает только вместе с --links.`, a 403/404 failure (site blocks the bot or removed the page; open in a browser; the cache keeps the result; retry with `--links-fresh`) and the truncation marker.
- `README.md` §10: rows for `scripts/post-links.mjs`, `docs/manuals/post-links.md`, `.cache/post-links/`.
- `docs/manuals/post-links.md`: rule table, skip list, score, cap, cache layout, failure reasons, how to add a host (`WHITELIST` + a test), one hop, robots/ToS decision, determinism.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `node --test tests/post-links.test.mjs tests/batch-list.test.mjs`
Expected: PASS.

Run: `node start.mjs --help`
Expected: `--links`, `--links-fresh`, `.cache/post-links` and `до 20 000 символов` are present.

- [ ] **Step 6: Commit**

```bash
git add start.mjs README.md docs/manuals/post-links.md tests/post-links.test.mjs tests/batch-list.test.mjs
git commit -m "feat: add opt-in --links vacancy text expansion"
```

---

### Task 5: Close BL-6 and run the full check

**Files:**
- Modify: `BACKLOG.md` (remove BL-6), `docs/DONE.md` (append BL-6)
- Test: `tests/backlog.test.mjs`

- [ ] **Step 1: Move BL-6 to `docs/DONE.md`**

Cut the whole BL-6 item from `BACKLOG.md`. Append it to `docs/DONE.md` with `**Status:** done 2026-12-13` and a **Result** paragraph stating what shipped: `--links` / `--links-fresh`, `scripts/post-links.mjs`, whitelist + score, `.cache/post-links/`, 20 links/20 000 chars, the `Ссылки-вакансии` card section, the `@hcareers_jobs` fixture, the manual, precision not measured (BL-6 does not require it). Mark every acceptance criterion as met in place. Keep the `BL-6` id and the original motivation, plan, open questions and related links.

- [ ] **Step 2: Run the backlog test**

Run: `node --test tests/backlog.test.mjs`
Expected: PASS — BL-6 is out of `BACKLOG.md` and present in `docs/DONE.md`.

- [ ] **Step 3: Run the full suite**

Run: `npm ci` (first run in this worktree), then `node --test "tests/*.test.mjs"`
Expected: PASS, zero failures.

- [ ] **Step 4: Run the data check**

Run: `npm run verify`
Expected: `verify: OK`.

- [ ] **Step 5: Smoke-test the real digest with the cache**

Run: `node start.mjs hcareers_jobs 1 --links --out results`
Expected: one card, `Ссылки-вакансии` with the concrete `h.careers/job/…` pages, the `h.careers/search` and `h.careers/jobs` links skipped, and a console summary. Run the same command again and expect `из кеша` equal to the selected count and no new downloads. Do not commit `results/`.

- [ ] **Step 6: Commit**

```bash
git add BACKLOG.md docs/DONE.md
git commit -m "docs: close BL-6 with link expansion"
```

---

## Handoff

- **Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\post-link-expansion` (created; branch checked out; fixtures already in `tests/fixtures/`)
- **Branch:** `feature/post-link-expansion`, based on `main` at `f6410ea`
- **Start with:** Task 1. Run `npm ci` before the first full test run; `git merge main` if `main` moved.
- **Commands:** `node --test tests/post-links.test.mjs` per task; `node --test "tests/*.test.mjs"`; `npm run verify`; `node start.mjs --help`; `node start.mjs hcareers_jobs 1 --links --out results`
- **Expected output:** new tests pass; the full suite is green; `verify: OK`; the real digest card contains four h.careers vacancy pages and skips `/search` and `/jobs`; the second run reports cache hits.
- **Human approval:** none.
- **Finish:** BL-6 is in `docs/DONE.md`, `BACKLOG.md` has no BL-6, and `npm test` plus `npm run verify` pass in the worktree.
- **Files touched:** `start.mjs`, `scripts/post-links.mjs`, `README.md`, `docs/manuals/post-links.md`, `tests/post-links.test.mjs`, `tests/batch-list.test.mjs`, `tests/fixtures/{hcareers_jobs,hcareers-job,hh-vacancy}.html`, `docs/superpowers/specs/2026-12-13-post-link-expansion-design.md`, `docs/superpowers/plans/2026-12-13-post-link-expansion.md`, `BACKLOG.md`, `docs/DONE.md`.
