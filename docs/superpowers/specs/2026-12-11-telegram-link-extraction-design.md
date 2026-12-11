# Telegram link extraction from web pages

## Purpose

A one-off helper turns a list of article/listing pages into entries in
`channels.json`: for each page it collects every `t.me` link on the rendered
page and stores it under that page URL as `source`. This is the same result as
the browser-console snippet `document.querySelectorAll('a[href*="t.me"]')`,
but automated for a batch of pages and for pages that render links with
JavaScript.

## Decisions

- Use Playwright with a real Chromium window (headed by default for this run,
  `--headless` to hide it). Playwright and its browsers are already installed
  on this machine.
- `playwright-core` is added as a **dev dependency only**. `start.mjs` keeps
  its zero-dependency promise for normal use.
- Each page gets a fresh browser context (empty profile, no cookies, no
  accounts). After the page settles, the script auto-scrolls to load lazy
  content, then waits briefly.
- Extraction runs in the top-level document. It collects `a[href*="t.me"]`
  (and the `telegram.me` / `telegram.dog` aliases) plus bare
  `t.me/<name>` mentions in the visible text, because some pages print
  channel links as plain text. Links are made absolute and deduplicated.
- Raw `href`s are kept as the page produced them (`http://`, query strings,
  `t.me/+invite`, post links, bot links). `t.me/share/...` buttons are not
  chats and are dropped.
- If an `href` is a redirect wrapper with a URL-encoded `t.me` URL inside it,
  the inner `https://t.me/...` link is extracted instead.
- Input pages are deduplicated by exact URL, preserving order; the list may
  contain duplicates.
- `channels.json` is updated in place:
  - pages are assigned to the existing `"PASTEHERE"` slots in order;
  - if there are more pages than slots, the remainder is appended;
  - a page whose `source` already exists has its `channels` replaced, so a
    re-run refreshes the entry instead of duplicating it.
- A page that fails to load is reported and skipped; the rest continue.
- A page that loads but yields zero links keeps an entry with `channels: []`
  and a warning, because that usually means JS rendering or bot blocking.
- Output is written as 2-space JSON with a trailing newline.

## Files

- `scripts/extract-telegram-links.mjs` — the helper.
- `scripts/sources.txt` — the page list used for this run (one URL per line).
- `package.json`, `package-lock.json` — `playwright-core` dev dependency.
- `.gitignore` — adds `node_modules/`.
- `channels.json` — the filled source entries (already gitignored).

## Verification

- `node --check scripts/extract-telegram-links.mjs`
- A headed run over `scripts/sources.txt` prints a per-page link count and a
  summary.
- `channels.json` is valid JSON, all 14 pages are present as `source`
  entries, and no `"PASTEHERE"` slot remains for the pages that were filled.
- Spot-check two pages against their rendered content.

## Out of scope

- Downloading the channels; that stays `start.mjs`.
- Filtering links by topic, language, or channel validity.
- Reading private chats or logging into Telegram.
