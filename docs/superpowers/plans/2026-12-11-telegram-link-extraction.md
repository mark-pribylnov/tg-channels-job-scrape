# Telegram link extraction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fill `channels.json` with the Telegram links found on 14 article/listing pages, grouped by source URL.

**Architecture:** A pure module handles link clean-up/dedupe and the `channels.json` merge; a small Playwright CLI opens each page in a fresh headed context, scrolls, and collects `a[href*="t.me"]` exactly like the console snippet.

**Tech Stack:** Node 23, Playwright (`playwright-core`, dev dependency), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-11-telegram-link-extraction-design.md`

## Global Constraints

- `playwright-core` is a dev dependency only; `start.mjs` stays dependency-free.
- Default run is headed; `--headless` hides the window.
- A fresh browser context per page: no cookies, no accounts.
- Extract from the top-level document only, matching `a[href*="t.me"]`.
- Keep raw links (`http://`, query strings, `t.me/+invite`, post and bot links); drop only `t.me/share/...`.
- Dedupe input pages by exact URL; assign pages to `"PASTEHERE"` slots in order, then append.
- Re-running replaces the `channels` of an existing `source` instead of duplicating it.
- Write `channels.json` as 2-space JSON with a trailing newline.
- A failed page is reported and skipped; a zero-link page keeps `channels: []` with a warning.

## Review Focus

- A page that loads but yields 0 links (JS rendering or anti-bot) must still be reported clearly and must not crash the run.
- Duplicate page URLs in `sources.txt` must produce one entry, not two.
- `http://t.me/x` and `https://t.me/x` on the same page must dedupe to one link.
- Redirect wrappers carrying URL-encoded `t.me` links must yield the inner link.
- A second run over the same sources must not duplicate entries in `channels.json`.

---

### Task 1: Pure link utilities

**Files:**
- Create: `scripts/telegram-links.mjs`
- Test: `tests/telegram-links.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `collectTelegramLinks(hrefs: string[]) -> string[]`
  - `mergePages(entries: Array<{source: string, channels: string[]}>, pages: Array<{source: string, channels: string[]}>) -> { entries, filled, appended, updated }`

- [ ] **Step 1: Write the failing tests**

Cover: exact dedupe, http/https dedupe, share-link drop, URL-encoded redirect unwrap, non-t.me ignored, PASTEHERE fill order, append overflow, re-run replacement.

- [ ] **Step 2: Run the tests and confirm they fail** (`Cannot find module`).

- [ ] **Step 3: Implement the two functions in `scripts/telegram-links.mjs`.**

- [ ] **Step 4: Run `node --test tests/telegram-links.test.mjs`; expect all pass.**

### Task 2: Playwright CLI

**Files:**
- Create: `scripts/extract-telegram-links.mjs`
- Create: `scripts/sources.txt`
- Create: `package.json`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: `collectTelegramLinks`, `mergePages` from Task 1.
- Produces: an executable `node scripts/extract-telegram-links.mjs [--headed|--headless] [--file sources.txt] [--out channels.json] URL...`.

- [ ] **Step 1: Add `package.json` with `playwright-core` 1.66.0 as a dev dependency and `node_modules/` to `.gitignore`.**
- [ ] **Step 2: Write the CLI: parse args, read sources (file + positional, deduped), launch Chromium, fresh context per page, settle + auto-scroll, evaluate the snippet, `collectTelegramLinks`, `mergePages`, write `channels.json`, print a per-page count and summary.**
- [ ] **Step 3: `node --check scripts/extract-telegram-links.mjs`; expect no output.**
- [ ] **Step 4: Run the pure tests again; expect pass.**

### Task 3: Real run and verification

**Files:**
- Modify: `channels.json` (gitignored)

- [ ] **Step 1: `npm install`, then verify Chromium launches.**
- [ ] **Step 2: Run headed over `scripts/sources.txt`; expect 14 pages reported.**
- [ ] **Step 3: Validate `channels.json` parses and contains all 14 source URLs; spot-check two pages' link counts against the live pages.**
- [ ] **Step 4: Re-run headless (optional) to confirm no duplicate entries.**
