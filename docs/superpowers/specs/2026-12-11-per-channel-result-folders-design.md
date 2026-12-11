# Per-channel result folders

## Purpose

When single-channel runs produce more than one Markdown result for the same
channel, those files should live together in one folder for that channel.
A channel with only one result stays a single file at the top level. The point
is to hand an agent one deduplicated place per channel instead of a flat pile
of dated files.

## Rule

For a channel `X` in `--out` folder `R`:

- One result file for `X`: stays `R/X_YYYY-MM-DD[ _HHMM ...].md`.
- Two or more result files for `X`: all of them go into `R/X/`.
- Once `R/X/` exists, every later result for `X` goes into `R/X/`.
- A folder is not dissolved if it later holds only one file.
- `_partial` snapshots count as result files.
- Batch mode (`--list`) is unchanged; its run folders already hold one file
  per channel.

File names keep the channel prefix inside the folder, e.g.
`results/workayte/workayte_2026-11-29_1745.md`.

```text
results/
  workayte/
    workayte_2026-11-29.md
    workayte_2026-11-29_1745.md
    workayte_2026-11-29_1800.md
  workvc_2026-11-29.md
```

## Decisions

- The folder is named after the channel exactly as normalized for the run:
  `join(outDir, channel)`.
- Only top-level `.md` files whose names match this channel's result pattern
  are grouped. The pattern is anchored to the date, so channel `work` does not
  capture files of channel `work_vc`.
- Grouping happens after each single-channel write: the final file and the
  Ctrl+C `_partial` snapshot.
- `pickBase` checks both the top level and the channel folder before choosing a
  name, so a later run cannot overwrite a file already moved into the folder.
- `removePartials` looks in both the top level and the channel folder.
- Existing results in `results/` are reorganized once with the same helper.
- User-facing docs stay Russian, in `README.md` and `node start.mjs --help`.

## Verification

- `node --test tests\batch-list.test.mjs` passes.
- A temp folder with one file for a channel stays flat; with two files it
  becomes `<channel>/` holding both; a new file added while the folder exists
  moves in; another channel's similarly named files do not move.
- `pickBase` skips a name that already exists only inside the channel folder.
- Reorganizing the real `results/` moves the three `workayte` files into
  `results/workayte/` and leaves `workvc_2026-11-29.md` alone.
