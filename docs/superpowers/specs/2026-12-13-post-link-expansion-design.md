# Post link expansion: follow outbound vacancy links

Date: 2026-12-13
Status: approved

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Opt-in CLI flag `--links`, not a separate script | confirmed | user approved 2026-12-13 |
| Whitelist of boards/ATS plus a job-signal score for unknown hosts | confirmed | user approved 2026-12-13 |
| Fetched text goes into the same post card, not a sidecar file | confirmed | user approved 2026-12-13 |
| One hop only; no crawler | confirmed | — |
| Default output stays byte-identical without `--links` | confirmed | — |
| Human approval of the fetched-text wording and the host list | confirmed | this document |

## Intent and why

Some channels publish jobs only as a digest: each vacancy is a hyperlink to an
external site, while the post itself lists company, role, grade and city.
`@hcareers_jobs` is the motivating case — its digest posts link to
`h.careers/job/<id>` pages that hold the description, requirements and apply
form. `start.mjs` already extracts `post.links`, but nothing follows them, so a
dump of that channel is a list of titles without the vacancy body.

BL-6 asks for a controlled, opt-in way to fetch what is behind the outbound
vacancy links and attach it to the post, without deleting or rewriting anything.

## Goals

- Fetch the page behind a post's outbound vacancy link once and attach title,
  final URL and cleaned text to that post.
- Keep the default dump unchanged. Link expansion happens only with `--links`.
- Cache every result, success or failure, so a re-run does not re-download.
- Report every failed link with a reason and continue the run.
- Cover the real `@hcareers_jobs` digest with a stored fixture and a test.

## Non-goals

- No general-purpose crawler. One hop only; a board page that links to a company
  site stays one page.
- No login walls, no paywalls, no JavaScript rendering. A page that needs a
  browser or an account is recorded as a failure with a reason.
- No auto-apply, no form submission, no cookies, no session.
- No change to `channels.json` or the channel classifier.
- No job/not-job classification of posts (that is BL-4).

## Behaviour

### CLI

```
node start.mjs hcareers_jobs 100 --links
node start.mjs --list channels.json 100 --links
node start.mjs hcareers_jobs 100 --links --links-fresh
```

- `--links` turns link expansion on for a single channel and for `--list` /
  `--all`.
- `--links-fresh` ignores the cache and downloads again. It requires `--links`;
  alone it fails with `--links-fresh работает только вместе с --links.`
- The delay between external requests is the existing `--delay` (default
  `DEFAULT_DELAY`, 800 ms), applied only to real downloads, not cache hits.
- Without `--links`, `parseArgs`, `buildMarkdown` and the output files are
  unchanged.

### Which links

`selectVacancyLinks(post)` returns links in document order, deduplicated by a
canonical URL (fragment and tracking parameters removed). Rules live in one
exported table in `scripts/post-links.mjs` and are documented in
`docs/manuals/post-links.ru.md`.

Always skipped:

- not `http(s)` (`tg:`, `mailto:`, relative hrefs);
- `t.me`, `telegram.me`, `telegram.dog` (posts and channels, not vacancies);
- tracking and short links: `clck.ru`, `bit.ly`, `tinyurl.com`, `goo.gl`,
  `is.gd`, `t.co`, `vk.cc`, `lnkd.in`, `cutt.ly`, `shorturl.at`, `u.to`,
  `ya.cc`;
- social profiles and media: `vk.com`, `ok.ru`, `instagram.com`,
  `facebook.com`, `twitter.com`, `x.com`, `youtube.com`, `youtu.be`,
  `tiktok.com`, `threads.net`, `linkedin.com/in`, `linkedin.com/company`;
- board index and search pages, e.g. `h.careers/jobs`, `h.careers/search`,
  `hh.ru/search/vacancy` (a page with no concrete vacancy id).

Whitelisted host + path rules (fetched regardless of the score):

| Host | Path that means a vacancy |
|---|---|
| `hh.ru` | `/vacancy/<digits>` |
| `h.careers` | `/job/<id>` |
| `career.habr.com` | `/vacancies/<id>` |
| `jobs.lever.co` | `/<company>/<id>` |
| `boards.greenhouse.io`, `job-boards.greenhouse.io` | `/<company>/jobs/<id>` |
| `jobs.ashbyhq.com` | `/<company>/<id>` |
| `apply.workable.com` | `/<company>/j/<id>` or `/j/<id>` |
| `jobs.smartrecruiters.com` | `/<company>/<id>` |
| `*.teamtailor.com` | `/jobs/<id>` |
| `*.recruitee.com` | `/o/<slug>` |
| `linkedin.com` | `/jobs/view/<id>` |
| `indeed.com` | `/viewjob?jk=<id>` |
| `glassdoor.*` | `/job-listing/...` |
| `youngjunior.ru` | `/*/jobs/<id>` |
| `budu.jobs` | `/vacancy/...` |
| `getmatch.ru` | `/vacancies/<id>` |
| `geekjob.ru` | `/vacancy/<id>` |
| `rabota.ru`, `zarplata.ru` | `/vacancy/<id>` |
| `superjob.ru` | `/vakansii/...` |

Unknown host — fetch only when `score >= 3`:

- +2 URL path has a job word: `vacanc`, `vacancy`, `job`, `career`, `position`,
  `opening`, `apply`, `hiring`, `vakans`, `rabota`, `вакан`, `работа`;
- +1 the host has a job word: `career`, `jobs`, `job`, `hr`, `talent`,
  `apply`;
- +1 the anchor text has a job word or a role-like phrase;
- +1 the post text has a job signal: `вакансия`, `ищем`, `в поиске`, `найм`,
  `отклик`, `job`, `vacancy`, `hiring`, `apply`, `зарплата`, `salary`,
  `требования`, `обязанности`.

Every selected link is followed: there is no per-post link cap, so a digest with
many vacancies just takes longer. Requests go one at a time with `--delay` between
real downloads; an interrupted run resumes without re-downloading cached pages.

### Fetch and cache

`followPostLinks(post, { cacheDir, fetchImpl, delayMs, fresh, maxChars })`:

- Fetch sequentially with the scraper user agent and `accept-language: ru-RU`.
- One GET per link, `redirect: 'follow'`, timeout 15 s.
- Cache key is `sha256(canonicalUrl)`; one JSON file per URL under
  `.cache/post-links/`. The file stores the original URL, final URL, status,
  reason, title, company, location, text, `truncated` and `fetchedAt`.
- A cache hit never touches the network. `--links-fresh` bypasses the read and
  rewrites the entry.
- HTTP 403/404/429/5xx, a non-HTML content type, a network error and a timeout
  are recorded as `ok: false` with a readable reason (`HTTP 404`,
  `не HTML: application/pdf`, `Ошибка сети: истекло время ожидания`). They are not
  thrown.
- The function never rejects because of one link; it returns
  `{ links, fetched, cached, failed }`.

### Text extraction

`extractJobPage(html, { maxChars = 20000 })`:

1. Read `<script type="application/ld+json">`, flatten arrays and `@graph`,
   and take the first object whose `@type` contains `JobPosting`. Use its
   `title`, `hiringOrganization.name`, `jobLocation` and `description`
   (HTML → text). This covers `h.careers` and `hh.ru` without a dependency.
2. Without JSON-LD, take the first of `main`, `article`, `[role=main]`,
   `.vacancy-description`, `[data-qa=vacancy-description]`, `body`; remove
   `script`, `style`, `noscript`, `nav`, `header`, `footer`, `aside`, `form`,
   `svg`, `iframe`.
3. Turn the chosen HTML into plain text with the same `decodeEntities` /
   `toPlainText` helpers the scraper already uses. Those helpers move to
   `scripts/post-links.mjs` and `start.mjs` imports them, so there is one
   implementation.
4. Fall back to `<title>` then `og:title` for the title.
5. Cap the text at `maxChars` characters and append
   `[…обрезано: показаны первые 20000 символов]`, setting `truncated: true`.

### Output

Only when `--links` is on, each card gets a section after
`**Текст (дословно):**`:

```
**Ссылки-вакансии:**

**Ссылка 1: Старший менеджер продукта (WMS) — Lamoda**
- url: https://h.careers/job/a6c1672f-…?utm_source=tg_h
- итоговый url: https://h.careers/job/a6c1672f-…
- компания: Lamoda
- город: Москва
~~~~text
<очищенный текст страницы>
~~~~

**Ссылка 2:** не скачана — HTTP 403
- url: https://example.com/vacancy/42
~~~~text
HTTP 403
~~~~
```

- Failed links are shown in the card too, with the reason, so the dump explains
  itself without the console log.
- The header gets one extra legend line while the flag is on:
  `- «Ссылки-вакансии» — текст страницы по ссылке из поста, скачанный один раз.`
- The post's own text and the `ссылки` line are never changed.

### Console

After each channel:

```
Ссылки-вакансии @hcareers_jobs: 7 отобрано, 5 из кеша, 2 скачано, 0 ошибок.
```

Failed links get one indented line each:

```
  не скачано: https://example.com/vacancy/42 — HTTP 403
```

### Determinism and failure handling

- Selection and extraction are pure functions of the post and the HTML.
- The URL → page mapping is pinned by the cache; the same dump plus the same
  cache produces the same `--links` output. A fresh download is explicitly
  requested with `--links-fresh`.
- A cache read/write error is logged for the channel and the run continues with
  the pages it has.
- A link failure never fails the channel and never changes the exit code.

## Approaches considered

1. **Separate `scripts/follow-post-links.mjs` reading an existing dump.** Keeps
   `start.mjs` untouched, but the dump has already thrown away anchor text and
   the mapping between a link and its post; a second pass would rewrite files or
   create a sidecar. Rejected: more moving parts and a weaker contract.
2. **Host whitelist only.** Simple and predictable, but a real `@hcareers_jobs`
   post contains `h.careers/search` and `h.careers/jobs` next to seven vacancy
   links; a host-only rule downloads board indexes, and custom company career
   pages are missed. Rejected in favour of path rules plus a score.
3. **Chosen: one `--links` pass inside the scraper, whitelist + score, one card
   section, disk cache.** The digest post stays intact, the default is
   untouched, and the rules fit in one documented table.

## Constraints

- No new npm dependency. Node 18+ `fetch`, `node:crypto`, `node:fs/promises`.
- User-facing text in Russian, in the README voice.
- `.cache/` is git-ignored; the cache never enters the repository.
- `robots.txt` is not parsed: this is a user-initiated read of a page the user
  already opens from Telegram, one request per vacancy, throttled, with no
  crawling. Login walls and paywalls are recorded, not bypassed. This decision
  is documented in the manual so it is visible, not implicit.

## Docs and tests in the same change

- `README.md`: §4 command table rows, §6 card fields and a sample section, §8
  limitations (one hop, cache, 20k cap, failures), §9 troubleshooting rows,
  §10 files table.
- `usage()` in `start.mjs`: option list, two examples, one paragraph about the
  cache and limits.
- `docs/manuals/post-links.ru.md`: the rule table, score, whitelist, cache layout,
  failure reasons, how to add a host, the robots/ToS decision.
- `tests/post-links.test.mjs` and fixtures: `@hcareers_jobs` digest, one
  `h.careers` job page, one `hh.ru` vacancy page.
- `tests/batch-list.test.mjs`: usage/README contract tests for the new flag.
- `BACKLOG.md` → `docs/DONE.md`: BL-6 moved with its result and acceptance
  criteria.
