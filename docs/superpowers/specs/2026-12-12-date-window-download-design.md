# Date-window download

## Purpose

Channels post at very different rates: 250 posts in 90 days on one, 90 on
another. A post count is the wrong unit for "give me the last quarter".
The dump should select posts by their publication date instead, for one
channel or for every channel in `channels.json`.

## CLI

```powershell
node start.mjs progjob --days 90
node start.mjs progjob --since 2026-09-13
node start.mjs --all --days 90
node start.mjs --all --since 2026-09-13
node start.mjs --all                      # every channel, last 100 posts
node start.mjs --all 500                  # every channel, last 500 posts
node start.mjs --list my.json --days 90   # custom list, same window
```

`--all` means **all channels in `channels.json`** — the same thing
`--list channels.json` does, with the path supplied for you. It never means
"all posts". Whole-archive for one channel stays the positional
`all`/`все`, e.g. `node start.mjs workvc all`. `--all` with a positional
channel is rejected with a hint to use that form. `--all` together with
`--list` is rejected as redundant.

`--days N` and `--since YYYY-MM-DD` are alternative selectors. Each is
mutually exclusive with: the other, a positional count, `all`/`все`, and
`--limit`. Conflicting or malformed values fail before any network call,
with a message naming the accepted form. `--all` may carry a count
positional like `--list` does.

## Semantics

- `--days N`: cutoff = run start − N × 86 400 000 ms (rolling 24 h units,
  not calendar days). Posts with `datetime >= cutoff` are kept.
- `--since YYYY-MM-DD`: cutoff = that date at `00:00:00Z`. Posts with
  `datetime >= cutoff` are kept. UTC matches the timestamps Telegram shows.
- The cutoff is computed once per invocation, so every channel in a `--all`
  run shares one window.
- A post without a parseable `<time datetime>` cannot be checked against
  the window. It is kept and counted; at the end the run prints
  `N постов без даты оставлены` so nothing disappears silently.
- The result is every matching post, with no slice and no default count.
- If nothing matches, a period returns an empty result reported as
  `@канал — нет постов <период>.` (not an error); without a period the
  existing "Сообщений не найдено." error is raised.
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

- `results/.partial/<channel>.state.json` gains `windowKey`
  (`days:90`, `since:2026-09-13`, `count:100`, `all`), `cutoffMs` and
  `windowLabel`.
- Resuming is allowed only when the stored `windowKey` matches the
  requested one. On a mismatch the checkpoint is discarded and the channel
  starts over, with a log line — this prevents mixing a 90-day dump with a
  30-day one. Count-mode resumes keep today's behavior.
- Within the same window, a resumed run reuses the stored `cutoffMs`, so an
  interrupted 90-day dump finishes the window it started with instead of
  sliding forward. `--fresh` discards it and recomputes.
- The final filter applies the cutoff to posts loaded from the checkpoint
  as well, so resumed runs cannot leak older posts.

## Batch

`runBatch` handles both `--list <file>` and `--all` (which resolves to
`channels.json`) and passes `windowKey`/`cutoffMs`/`windowLabel` into
`scrapeChannel`. Per-channel failure and partial messages use the window
label. With no window flag the count default (100) is unchanged. A missing
`channels.json` under `--all` fails with a hint to copy
`channels.example.json` or use `--list`.

## Tests

- `parseArgs`: accepts `--days`/`--since` with a channel, with `--list`, and
  with `--all`; `--all` sets the batch path to `channels.json`; rejects
  `--days 0`, negative/fractional days, `--since 2026-02-30`, `--since`
  junk, each forbidden selector combination, `--all` plus a positional
  channel, and `--all` plus `--list`.
- `resolveWindow`: day arithmetic and `--since` → UTC midnight, plus the
  window key/label.
- `scrapeChannel` with an injected page fetcher: page straddling the cutoff
  keeps only in-window posts; an old pinned post on page 1 does not stop
  paging; a page whose newest post is older ends the run; posts without
  `datetime` survive and are counted.
- Checkpoint resume: matching window reuses the stored cutoff; a different
  window discards the checkpoint.
- `runBatch`: `--all` reads `channels.json`, passes the cutoff/label
  through, and reports partials with the window label.
- README and `usage()` updated, including "`--all` = every channel from
  `channels.json`".

## Non-goals

- Per-channel windows in `channels.json` (one window per run).
- Calendar-day rounding for `--days`; no timezone option.
- Text search or any filter besides date.
- Changes to retry, throttling, Markdown layout, or file naming.

## Decided by the user

- Both `--days` and `--since`, each also running every channel.
- `node start.mjs --all --days 90` / `--all --since …` is the batch form;
  `--all` means all channels in `channels.json`.

## My calls (builder may change)

- UTC midnight for `--since`; rolling 24 h for `--days`.
- `--all` never means "all posts"; `workvc --all` now errors with a hint to
  use `workvc all` (the flag was undocumented).
- Untimestamped posts are kept with a warning, not dropped.
- Checkpoint keeps the cutoff it started with; a changed window starts over.
- `scrapeChannel` grows an injectable page fetcher so paging is testable
  offline.
