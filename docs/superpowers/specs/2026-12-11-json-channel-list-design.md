# JSON channel list

## Purpose

The batch mode (`--list`) takes its channel list from JSON instead of plain
text, because the list is copied from the Chrome console and arrives as JSON.
The `source` field of that console output is irrelevant and is ignored.

## Decisions

- `--list FILE` accepts only a `.json` file. A `.txt` path is rejected before
  anything is downloaded or created.
- The documented shape is a flat array of Telegram links:

  ```json
  [
    "https://t.me/workvc",
    "https://t.me/workayte"
  ]
  ```

- Also accepted, because this is the current console shape: an array of
  objects with a `channels` array, and a top-level object with a `channels`
  array. `source` and every other key are ignored.
- Channel values are normalized by the existing `normalizeChannel`. Accepted
  spellings stay: `name`, `@name`, `t.me/name`, `t.me/s/name`, a full link,
  and `t.me/name/123`.
- The same channel twice, compared case-insensitively, is skipped after the
  first copy. It is not a failure.
- An entry that does not normalize to `^[a-z0-9_]{4,}$` is a failure. The
  batch prints the existing "Не похоже на имя канала" error and continues.
- A non-string entry inside `channels` is a failure with a clear message.
- `t.me/share/...` links are share buttons, not channels. They are ignored
  and do not become `@share`.
- Invalid JSON, an empty file, or a top-level value that is neither an array
  nor an object with `channels` is an error before any run folder is created.
- An empty channel list keeps the existing "В списке нет каналов." error.
- Batch output, checkpoint rules, exit codes, and single-channel behavior do
  not change.
- User-facing docs stay Russian, in `README.md` and `node start.mjs --help`.

## JSON parsing rules

- Read the file as UTF-8 and strip a leading BOM.
- Parse with `JSON.parse`. On failure throw
  `Файл списка должен быть корректным JSON: <parser message>`.
- If the top-level value is an array, each item is either:
  - a string: one channel entry;
  - an object with an array `channels`: every string in it is an entry, and
    all other keys are ignored;
  - anything else: one failed entry.
- If the top-level value is an object with an array `channels`, use it.
- Otherwise throw
  `Файл списка должен быть массивом ссылок t.me/<канал> или объектом с полем channels.`
- Trim each string. Ignore empty strings.
- Ignore a string that matches a `t.me/share` / `telegram.me/share` link.
- Normalize and validate every remaining string with the existing rules.

## Errors

| Condition | Message |
| --- | --- |
| `--list channels.txt` | `--list принимает только JSON-файл (.json): channels.txt` |
| File is not valid JSON | `Файл списка должен быть корректным JSON: <parser message>` |
| Top-level shape is wrong | `Файл списка должен быть массивом ссылок t.me/<канал> или объектом с полем channels.` |
| Entry is not a string | `Элемент списка должен быть строкой-ссылкой на канал.` |
| Entry is not a channel name | `Не похоже на имя канала: "<raw>". Пример: workvc` |

## Files

- `start.mjs`: JSON list parser, `.json` extension check, `usage()` text,
  summary line for ignored share links.
- `channels.example.json`: replaces `channels.example.txt`.
- `README.md`: sections 3, 4, 9, 10.
- `.gitignore`: add `channels.json`, because it is the person's own list.
- `tests/batch-list.test.mjs`: JSON fixtures and new error cases.

## Verification

- `node --check start.mjs`
- `node --test tests/batch-list.test.mjs`
- `node start.mjs --help` shows the JSON list and `channels.example.json`.
- A temporary `.json` with the flat-link shape downloads the same channels a
  `.txt` list used to.
- A temporary `.json` in the console-object shape downloads the same
  channels, ignoring `source`.
- `node start.mjs --list channels.txt` fails before creating a folder.

## Out of scope

- Per-channel counts, an index file, or a combined Markdown file.
- Changing the single-channel command or the batch output layout.
- Reading private channels.


## Update 2026-12-12: role-grouped list with sources

- `channels.json` is now role-grouped: `{ role, label, channels, sources }`.
- `start.mjs` still reads only the `channels` array; `role`, `label` and `sources` are ignored by the scraper.
- `sources` is a map from channel URL to the page URLs where it was found.
- Rationale: `sources` preserves per-channel provenance. A re-scan can then update only the pages it actually visited, remove a channel only when it has no sources left, and avoid duplicating channels that appear in several source lists. `start.mjs` ignores `sources`; the larger file is the cost of safe incremental updates.
- `scripts/extract-telegram-links.mjs` updates `sources` for role groups and puts newly found channels into `role: unclassified`.
- The verified `dead` group is left untouched by a re-scan; its manual dead list is not pruned automatically.
- The legacy `{ source, channels }` format is still accepted by the extractor.
- `evidence/channel-sources.json` keeps the previous source-grouped list for reference; commands do not read it.
- `evidence/` holds the proof artifacts (`channels-by-role.json`, `channels-audit.md`, `channels_check.json`, `channel-sources.json`); they are not runtime inputs.
- `evidence/README.md` explains what each artifact proves and how to inspect it.
- Tooling lives in `scripts/fetch-channel-previews.mjs`, `scripts/check-channels.mjs`, `scripts/classify-channels.mjs`, `scripts/audit-channels.mjs`.
- `docs/manuals/channel-classification.ru.md` documents the taxonomy, confidence rules, overrides, dead-link rule and refresh commands.
- The example JSON now demonstrates the role-grouped shape.
- Tests cover role-aware merges, source replacement, pruning orphan channels, new-channel classification and URL aliases.
