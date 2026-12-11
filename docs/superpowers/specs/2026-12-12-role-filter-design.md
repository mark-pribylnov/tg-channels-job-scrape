# Role filter for channel lists

## Purpose

`channels.json` groups channels by role, but `start.mjs` ignores `role` and
downloads every channel. Add a real `--role` option so a run can take only
selected categories without hand-editing a subset JSON file.

## Rule

- New option: `--role backend,qa` — comma-separated role slugs.
- The option is repeatable (`--role backend --role qa`), trims spaces, ignores
  case, and deduplicates.
- Without `--list`, `--role` reads `channels.json`, exactly like `--all`.
  `--all --role …` and `--list channels.json --role …` are equivalent.
- With `--list <file>`, the filter applies to that file, so custom role-grouped
  lists work.
- Only the top-level objects `{ "role": "...", "channels": [...] }` are
  filtered. Matching uses `role` only; `label` and `sources` are still ignored.
- A flat array of links or the old `{source, channels}` groups have no roles:
  using `--role` on such a file is an error.
- An unknown role is a hard error that lists the role slugs available in the
  file. A typo must not silently download nothing.
- If the selected roles exist but contain no channels, the existing
  «В списке нет каналов.» error applies.
- Single-channel mode is unchanged: `node start.mjs workvc --role backend` is
  an error, because roles belong to list files.
- `--days`, `--since`, `[сколько]`, `--limit`, `--out`, `--delay`, `--fresh`,
  output folders and per-channel checkpoints behave exactly as before.
- Batch output prints one line before the loop:
  `Роли: backend, qa — 110 каналов`.

## Decisions

- `--role` implies `channels.json`; requiring `--all --role` every time would
  add noise, and `--role` alone cannot mean a single channel.
- Comma-separated values are the documented form; repeating the flag is a
  harmless convenience.
- The available-role list comes from the file being read, not from a hardcoded
  table, so `--list custom.json --role …` stays honest.
- `readChannelList(text)` keeps its current behaviour when no roles are passed.

## Verification

- `parseArgs` tests: comma list, repeated flag, implicit `channels.json`,
  `--list` + role, single channel + role error, missing value error.
- `readChannelList` tests: selects only matching groups, preserves group order,
  lists available roles on a typo, rejects flat and old-format lists.
- `runBatch` test: a two-role temp list scrapes only the selected role's
  channels and writes only their files.
- Docs contract tests: `usage()` and README both document `--role`.
- Run `node --test tests\date-window.test.mjs tests\batch-list.test.mjs` and a
  manual temp-list run (no live full download).
