# Date-window download

## Purpose

Channels post at very different rates: 250 posts in 90 days on one, 90 on
another. A post count is the wrong unit for "give me the last quarter".
The dump should select posts by their publication date instead, on one
channel or on a whole `--list`.

## CLI

```powershell
node start.mjs progjob --days 90
node start.mjs progjob --since 2026-09-13
node start.mjs --list channels.json --days 90
node start.mjs --list channels.json --since 2026-09-13
```

`--days N` and `--since YYYY-MM-DD` are alternative selectors. Each is
mutually exclusive with: the other, a positional count, `all`/`все`, and
`--limit`. Conflicting or malformed values fail before any network call,
with a message naming the accepted form.

## Semantics

- `--days N`: cutoff = run start − N × 86 400 000 ms (rolling 24 h units,
  not calendar days). Posts with `datetime >= cutoff` are kept.
- `--since YYYY-MM-DD`: cutoff = that date at `00:00:00Z`. Posts with
  `datetime >= cutoff` are kept. UTC matches the timestamps Telegram shows.
- A post without a parseable `<time datetime>` is kept — it cannot be
  judged against the cutoff.
- The result is every matching post, with no slice and no default count.
- If nothing matches, the existing "Сообщений не найдено." error is raised.
- Header mode text: `последние 90 дней`, `с 2026-09-13`; partial snapshots
  say `частично: N постов, остановлено пользователем`.

## Paging

`scrapeChannel` currently stops on `seen.size >= limit`, then slices. With
a window it stops when the **newest** post on a fetched page is older than
the cutoff: pages are chronological ascending, so every later page is older
too. Using the newest post (not the oldest) keeps an old pinned post on
page 1 from ending the run early. Reaching the end of the archive
(no `data-before`) also ends it, as today. Count and `all` modes are
unchanged.

## Checkpoint

- `results/.partial/<channel>.state.json` gains `cutoffMs` and
  `windowLabel`.
- A resumed run keeps the cutoff recorded in the checkpoint, even if the
  new invocation names a different window, so an interrupted dump stays one
  coherent window. `--fresh` discards it and starts over. When the stored
  cutoff is used, the script says so.
- The final filter applies the cutoff to posts loaded from the checkpoint
  as well, so resumed runs cannot leak older posts.

## Batch

`runBatch` passes the same window into `scrapeChannel`; per-channel failure
and partial messages use the window label. With no window flag the count
default (100) is unchanged.

## Tests

- `parseArgs`: accepts both flags in single and `--list` mode; rejects
  `--days 0`, negative/fractional days, `--since 2026-02-30`, `--since`
  junk, and each forbidden combination.
- `resolveWindow`: day arithmetic and `--since` → UTC midnight.
- `scrapeChannel` with an injected page fetcher: page straddling the cutoff
  keeps only in-window posts; an old pinned post on page 1 does not stop
  paging; a page whose newest post is older ends the run; posts without
  `datetime` survive.
- Checkpoint resume: stored cutoff wins over the requested one.
- `runBatch`: passes the cutoff/label through and reports partials with the
  window label.
- README and `usage()` updated with the new commands.

## Non-goals

- Per-channel windows in `channels.json` (one window per run).
- Calendar-day rounding for `--days`; no timezone option.
- Text search or any filter besides date.
- Changes to retry, throttling, Markdown layout, or file naming.

## Decided by the user

- Both `--days` and `--since` (options A and C), each also for `--list`.

## My calls (builder may change)

- UTC midnight for `--since`; rolling 24 h for `--days`.
- Checkpoint keeps the cutoff it started with.
- `scrapeChannel` grows an injectable page fetcher so paging is testable
  offline.
