# Empty-period reporting and «окно» → «период» rename

Date: 2026-12-13
Status: proposed (awaiting approval)

## Intent and why

The date window is a normal feature, but an empty window currently looks like a
broken scraper: `Сообщений не найдено.` is thrown, printed under `Ошибки:` in the
batch summary, and the run exits 1. The user wants the output to say plainly that
the channel simply did not post during the selected period, without the word
«ошибка», and without a separate summary section — each channel already prints
its own report line.

The user also asked to rename the user-facing term «окно» → «период» globally
(usage, README, messages, tests), because «период» is understandable without
explanation.

## Decisions

- An empty period is a **normal result**, not a failure. It is reported on the
  channel's own line and does not appear in the failure list.
- The line is:
  - `@forfrontend — нет постов за последние 1 день.` (`--days`)
  - `@forfrontend — нет постов с 2026-09-13.` (`--since`)
  - in batch mode it keeps the usual two-space indent of per-channel lines.
- The log line `Страница старее окна — останавливаюсь.` is removed entirely:
  the next channel (or the empty-period line) already shows what happened.
- The word «ошибка» is not used for report messages. It may remain for real
  script failures (unreadable list, malformed JSON, network failure, etc.).
- A closed/unavailable channel is reported as access, not as a generic failure:
  `Нет доступа: ...` with a short explanation.
- No new exit-code semantics. An empty period does not change the exit code
  (the run stays successful). Real failures keep the current nonzero code —
  that is machine detail, not something the user has to read.

## Behaviour

### `scrapeChannel`

- After filtering, when `raw.length === 0`:
  - with a period: return `{ empty: true, posts: [], ... }` instead of throwing.
    Clear the checkpoint like a successful run (the finished period must not be
    resumed later).
  - without a period: keep it as a real error, because a reachable channel
    always has posts. Message: `Не удалось прочитать ни одного сообщения @<channel>.`
- Remove the `Страница старее окна — останавливаюсь.` log line.

### Single channel (`main`)

- On `result.empty`, print `@<channel> — нет постов за <период>.` and return
  without writing a file, without `Готово ...` and without an error prefix.

### Batch (`runBatch`)

- On `result.empty`, print the same line and continue. Do not add the channel to
  `failures`, do not create the run folder for it.
- Summary line and `Ошибки:` section stay as they are for real failures; empty
  channels are simply not counted there.
- If every channel is empty, no run folder is created. The usual
  `Готово: <N> каналов, 0 с ошибкой.` line is followed by one short line so the
  user does not have to reread every channel line:
  - `Итог: за последние 1 день постов не было ни в одном из 12 каналов.`
  - `Итог: с 2026-09-13 постов не было ни в одном из 12 каналов.`
  This extra line is printed only when every processed channel is empty and the
  list itself had no errors; a mixed run keeps the per-channel lines and the
  normal summary.

### Access message

```
Нет доступа: у канала @<channel> нет открытого веб-превью.
Приватный канал/группа, неверное имя или превью отключено.
Такие чаты читаются только со своего аккаунта (MTProto) — скрипт так не умеет.
```

### Rename «окно» → «период»

User-facing strings only; internal identifiers (`window`, `windowKey`,
`cutoffMs`) and checkpoint file formats are unchanged.

- `usage()`: `--days N ... (период от момента запуска)`;
  `Прерванный запуск ... продолжает тот же период; если поменять период, ...`.
- `Выберите один период: --days или --since.`
- `Сохранённый прогресс относится к другому периоду (...) — начинаю заново.`
- `Продолжаю период, начатый раньше: ...`
- `Постов без даты: N (оставлены, проверить период нельзя).`
- README: §4 (`--days/--since заменяют число постов`), §7 heading
  «Период дат и продолжение», §8 «Период дат», §9 table rows, plus a new row
  for the empty-period line and one for `Нет доступа:`.
- Tests: `/одно окно/` → `/один период/`; date-window test now asserts an empty
  result instead of a rejection.

## Approaches considered

1. **Wording only** (still a failure, still exit 1, still under `Ошибки:`).
   Rejected: the user explicitly wants it to read as "nothing was published",
   not as a problem.
2. **Separate `Нет постов за период:` summary section.** Rejected: every channel
   already prints its own report line, the extra section is noise.
3. **Chosen:** per-channel status line, empty result is not a failure, no new
   exit-code behaviour.

## Non-goals

- No rename of internal code identifiers or checkpoint formats.
- No change to how failed channels (bad name, private channel, network) are
  counted in the summary.
- No new flags.

## Docs and tests to update in the same change

- `start.mjs`: messages, removed log line, empty-result handling.
- `README.md`: §2/§4/§7/§8/§9 wording, new troubleshooting rows.
- `usage()`: match the README.
- `tests/date-window.test.mjs`: empty-result test, rename regex.
- `tests/batch-list.test.mjs`: add a test that an empty channel is reported,
  not counted as a failure, and produces no `.md` file.
- `docs/superpowers/specs/2026-12-12-date-window-download-design.md` and the
  matching plan: amend the sentence about the old error and the removed log
  line where they describe current behaviour.
