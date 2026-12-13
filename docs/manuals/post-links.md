# Post link expansion (`--links`)

**Audience:** maintainers and agents changing link selection, page extraction or the
link cache. If this manual and `scripts/post-links.mjs` disagree, fix this manual in
the same change.

`--links` follows the outbound vacancy links of a post once, caches the fetched page
and adds its title, final URL and cleaned text to the same post card. Without the flag
`parseArgs`, `buildMarkdown` and every result file are unchanged.

- Module: `scripts/post-links.mjs` (no npm dependency: built-in `fetch`,
  `node:crypto`, `node:fs/promises`).
- CLI: `--links`, `--links-fresh` (the second only together with the first).
- Cache: `.cache/post-links/`, git-ignored, one JSON file per URL.

## Which links are followed

`selectVacancyLinks(post)` iterates `post.links` in document order (the order
`parsePosts` found them), deduplicates by canonical URL and returns
`{ links, skipped }`. Each selected link carries `url`, `canonical`, `anchor` and
`reason` (`whitelist` or `score`).

### Always skipped

- not `http(s)`: `tg:`, `mailto:`, relative hrefs;
- Telegram: `t.me`, `telegram.me`, `telegram.dog`;
- shorteners: `clck.ru`, `bit.ly`, `tinyurl.com`, `goo.gl`, `is.gd`, `t.co`,
  `vk.cc`, `lnkd.in`, `cutt.ly`, `shorturl.at`, `u.to`, `ya.cc`;
- social profiles and media: `vk.com`, `ok.ru`, `instagram.com`, `facebook.com`,
  `twitter.com`, `x.com`, `youtube.com`, `youtu.be`, `tiktok.com`, `threads.net`,
  `linkedin.com/in/…`, `linkedin.com/company/…`;
- board index and search pages: a path that ends in `job`, `jobs`, `vacancy`,
  `vacancies`, `career`, `careers`, `search` or `jobsearch` — for example
  `h.careers/jobs`, `h.careers/search`, `hh.ru/search/vacancy`. A board page has no
  concrete vacancy id, so fetching it would download a list instead of a vacancy.

### Whitelisted host + path

Fetched regardless of the score. `path` matches `url.pathname`; the host matches
the hostname or any subdomain.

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
| `glassdoor.*` | `/job-listing/…` |
| `youngjunior.ru` | `/*/jobs/<id>` |
| `budu.jobs` | `/vacancy/…` |
| `getmatch.ru` | `/vacancies/<id>` |
| `geekjob.ru` | `/vacancy/<id>` |
| `rabota.ru`, `zarplata.ru` | `/vacancy/<id>` |
| `superjob.ru` | `/vakansii/…` |

### Unknown host: job-signal score

A link from a host outside the table is followed only when its score is 3 or more:

| Signal | Points |
|---|---|
| URL path has a job word: `vacanc`, `vacancy`, `job`, `career`, `position`, `opening`, `apply`, `hiring`, `vakans`, `rabota`, `вакан`, `работ` | +2 |
| Host has a job word (`career`, `jobs`, `job`, `hr`, `talent`, `apply`), as a whole label or word | +1 |
| Anchor text has a job word or a role-like phrase (`вакан`, `работ`, `ищем`, `отклик`, `job`, `vacan`, `career`, `apply`, `hiring`, `позици`, `должност`) | +1 |
| Post text has a job signal (`вакансия`, `ищем`, `в поиске`, `найм`, `отклик`, `job`, `vacancy`, `hiring`, `apply`, `зарплата`, `salary`, `требования`, `обязанности`) | +1 |

### Canonical URL and the cap

`canonicalUrl(raw)` decodes HTML entities once more (the preview stores hrefs
double-encoded), drops the fragment, drops tracking and search parameters (`utm_*`,
`from`, `hhtmFrom`, `yclid`, `gclid`, `fbclid`, `query`) and sorts the remaining
parameters, so the same page always has one spelling. The canonical URL is the dedupe
key and the cache key.

At most 20 links are followed per post (`MAX_LINKS_PER_POST`); the rest are counted
in `overLimit` and the console summary prints them as
`  сверх лимита: N ссылок не скачано (в посте больше 20)`. Nothing is lost: the
skipped URLs stay in the post's own `- ссылки:` line in the card, so they can be
opened by hand. A maintainer who needs a higher cap changes `MAX_LINKS_PER_POST` in
`scripts/post-links.mjs` and the wording of this paragraph in the same commit.
Unknown-host links that miss the score also count as `skipped`.

## Text extraction

`extractJobPage(html, { maxChars = 20000 })`:

1. Every `<script type="application/ld+json">` body is parsed; arrays and `@graph`
   are flattened; the first object whose `@type` includes `JobPosting` wins. Its
   `title`, `hiringOrganization.name`, `jobLocation` address and `description`
   (HTML → plain text) become the page fields. This covers `h.careers` and `hh.ru`.
2. Without a `JobPosting`, the first non-empty region of `main`, `article`,
   `[role=main]`, `.vacancy-description`, `[data-qa=vacancy-description]`, `body`
   wins. `script`, `style`, `noscript`, `nav`, `header`, `footer`, `aside`, `form`,
   `svg` and `iframe` are removed before the text is taken.
3. Title fallback: `og:title`, then `<title>` with a trailing ` | …` site suffix
   stripped.
4. The text is capped at `maxChars` characters with the marker
   `[…обрезано: показаны первые 20000 символов]` and `truncated: true`.

## Fetch, cache, failures

`followPostLinks(post, { cacheDir, fetchImpl, delayMs, fresh, maxChars, sleep })`
fetches sequentially, one GET per link, with the scraper user agent,
`accept-language: ru-RU`, `redirect: 'follow'` and a 15 s timeout. The delay
(`args.delay`, 800 ms by default) is applied only after a real download; a cache hit
never sleeps and never touches the network.

- Cache file: `<cacheDir>/<sha256(canonical)>.json`. The file stores the original
  URL, final URL, status, reason, title, company, location, text, `truncated` and
  `fetchedAt`; `cached` is not stored (it is set on read).
- A cache hit, success or failure, is reported again on the next run without a
  retry. `--links-fresh` skips the read and rewrites the entry. A cache file that is
  unreadable or does not have the expected shape is logged and treated as a miss:
  the page is fetched and the entry rewritten.
- Failure reasons are values, never exceptions:
  - `HTTP 403`, `HTTP 404`, `HTTP 429`, `HTTP 5xx` — the site refused or the page
    is gone;
  - `не HTML: application/pdf` — the link is not an HTML page;
  - `Ошибка сети: истекло время ожидания` — the request timed out;
  - `Ошибка сети: сайт не найден (ENOTFOUND)`,
    `Ошибка сети: соединение отклонено (ECONNREFUSED)`,
    `Ошибка сети: соединение оборвано (ECONNRESET)`, `Ошибка сети: нет сети
    (ENETUNREACH)`, `Ошибка сети: сайт недоступен (EHOSTUNREACH)` — common network
    failures, said in Russian with the technical code kept for debugging;
  - `Ошибка сети: <error> (CODE)` — any other network error, e.g.
    `Ошибка сети: fetch failed (ERR_INVALID_URL)`;
  - `разбор: <error>` — the page downloaded but could not be parsed; only that
    link fails.
- A link failure never fails the channel and never changes the exit code. A cache
  read/write error is printed for the channel and the run continues with the pages
  it has.
- `expandPostLinks(posts, options)` attaches `linked` to every post and returns
  `{ posts, stats }`, where
  `stats = { selected, fetched, cached, failed, overLimit, failures }`.
  `failures` is `[{ url, reason }]`. `start.mjs` prints
  `Ссылки-вакансии @<channel>: <selected> отобрано, <cached> из кеша, <fetched> скачано, <failed> ошибок.`
  followed by one `  не скачано: <url> — <reason>` line per failure and one
  `  сверх лимита: N ссылок не скачано (в посте больше 20)` line when a post had
  more than 20 vacancy links.

## One hop

Only links found in the Telegram post are followed. A fetched page is never
rescanned for further links: a board page that points at a company site stays one
page. Login walls, paywalls and JavaScript-only pages are recorded as failures, not
bypassed.

## How to add a host

1. Add a `{ host, path }` pair to `WHITELIST` in `scripts/post-links.mjs`. Anchor
   both regexes: host against the hostname (subdomains included), path against
   `url.pathname` with the concrete id part.
2. Add a test to `tests/post-links.test.mjs` with a real URL from that host and the
   expected `reason: 'whitelist'`.
3. If the host also publishes index or search pages that match the path regex,
   widen `INDEX_PATH` instead of special-casing the host.
4. Update the table in this manual and the README §4 subsection in the same commit.

## robots.txt and terms of service

`robots.txt` is not parsed. This is a user-initiated read of a page the user already
opens from Telegram: one request per vacancy, throttled, with no crawling and no
parallelism. The decision is deliberate and documented here so it is visible, not
implicit. If a site blocks the bot (`403`) or requires an account, the failure is
recorded and shown in the card; the scraper does not attempt to work around it.

## Determinism

Selection and extraction are pure functions of the post and the HTML. The URL →
page mapping is pinned by the cache, so the same dump plus the same cache produces
the same `--links` output. A fresh download is requested explicitly with
`--links-fresh`; nothing else silently refreshes a cached page.
