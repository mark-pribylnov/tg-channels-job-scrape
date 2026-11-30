# Batch channel list

## Purpose

Download the latest posts from a few dozen public Telegram job channels with one command, and leave one folder of Markdown files that an agent can read.

The person keeps the channel list in a text file, runs one command, and points the agent at the folder that command prints.

## Decisions

- The list is a plain text file, one channel per line. JSON is not used.
- Every channel in a batch uses the same post count. The default is 100.
- A batch writes Markdown only. It does not write `.jsonl` or `.csv`.
- Each batch run creates a new folder named with the UTC date and time.
- A channel that fails does not stop the rest of the list.
- There is no index file and no combined file. The agent reads the `.md` files in the run folder.
- A single-channel command stays as it is today, including its `.jsonl` and `.csv` files.
- User-facing docs stay in Russian, in `README.md` and in `node start.mjs --help`.

## List file

`channels.example.txt` ships in the project root. The person copies it to `channels.txt` and replaces the names. The tool never writes over `channels.txt`.

```text
# Список публичных каналов: одно имя на строку.
# Подходят workvc, @workvc, t.me/workvc и полная ссылка.
# Строки с # и пустые строки пропускаются.

workvc
workayte
```

Parsing rules:

- Read the file as UTF-8 and strip a leading BOM.
- Trim each line. Ignore empty lines and lines whose first non-space character is `#`.
- The rest of the line is one channel. Trailing comments are not supported.
- Accept the same spellings as a single run: `name`, `@name`, `t.me/name`, `t.me/s/name`, or a full link. Reuse `normalizeChannel`.
- A line that does not normalize to `^[a-z0-9_]{4,}$` is a failed entry. Print the existing "Не похоже на имя канала" error and continue.
- The same channel twice, compared case-insensitively, is skipped after the first copy. Mention the skip in the summary. It is not a failure.
- The output filename uses the spelling from the first accepted line.

## Command

```text
node start.mjs --list channels.txt
node start.mjs --list channels.txt 200
node start.mjs --list channels.txt --out dumps
node start.mjs --list channels.txt --delay 300
node start.mjs --list channels.txt --fresh
```

- `--list` takes the path of the text file. The path is required.
- With `--list`, the only positional allowed is a positive post count. Omitted, the count is 100. A channel name, `all`, or `все` in that position is an error. A full archive stays a single-channel command.
- `--out` is the parent folder. The default parent is `out`. The run folder is created inside it.
- `--delay` is the same pause between preview pages as today. There is no extra pause between channels.
- `--fresh` deletes batch checkpoints for the channels in this list, then downloads them again. It does not delete single-channel checkpoints. The resume section states the same rule.
- Passing a channel name and `--list` together is an error. The message says to use one mode.
- `--list` without a path, a missing file, or a path that is a directory is an error. No run folder is created.
- A list that has no channels after parsing is an error. No run folder is created.

## Output

The run folder is `<parent>/YYYY-MM-DD_HHMM`, using UTC, the same clock as the rest of the tool. Example: `out/2026-11-30_2259/workvc.md`. If that folder already exists, append `_2`, then `_3`.

Each successful channel becomes one file, `<channel>.md`, built with the current `buildMarkdown` cards. The mode line says `последние N`. The file contains the full post text.

Create the run folder when the first channel succeeds. If every channel fails, do not leave an empty folder.

At the end, print the success count, the failure count, and the run folder path when at least one file was written. Then list each failure as `<channel>: <reason>`. Print skipped duplicates on their own lines. Progress lines before that show `[3/30] @workvc`, then the existing per-page lines.

Exit codes:

- `0` when every channel produced a file. Skipped duplicates still allow `0`.
- `1` when the list cannot be read, or when any channel failed. Files for the channels that succeeded are kept.
- `130` when the user stops the run with Ctrl+C.

## Resume

Single-channel checkpoints stay at `<parent>/.partial/<channel>.posts.jsonl` and `<channel>.state.json`. Batch checkpoints are separate files so a batch of 100 posts cannot delete an unfinished full-archive checkpoint:

- `<parent>/.partial/<channel>.batch.posts.jsonl`
- `<parent>/.partial/<channel>.batch.state.json`

Ctrl+C behaves as it does today: finish the current preview page, then stop. Write Markdown for every channel finished in this run, and for the interrupted channel too. The interrupted file uses the current partial wording in its header (`частично: N из <limit>, остановлено пользователем`). Delete the batch checkpoint of each channel whose file was fully written. Keep the interrupted channel's batch checkpoint. The summary says the run was interrupted, and the process exits `130`. A second Ctrl+C exits immediately; pages already written to the checkpoint stay there.

The next `--list` run creates a new folder. The interrupted channel resumes from its batch checkpoint into that new folder. Channels whose checkpoints were deleted are downloaded again. `--fresh` clears the batch checkpoints for the listed channels before starting. It does not delete single-channel checkpoints.

## Single-channel behavior

`node start.mjs <channel> [count|all]` is unchanged: same flags, same three files, same names, same checkpoint paths, same resume rules.

## User docs

Update `README.md` in Russian. A new reader should find the batch path without reading the full-archive section.

- Opening paragraph: one command downloads one public channel, or every channel in a text list.
- New section immediately after the quick start, titled `Несколько каналов`, inserted as section 3. Renumber the later sections. The section tells the reader to copy `channels.example.txt` to `channels.txt`, shows `node start.mjs --list channels.txt`, shows the run folder with one `.md` per channel, and says a bad channel is reported while the others are saved.
- In that section, tell the reader to give the printed folder to an agent. Include this example: `Прочитай все файлы .md в папке out/2026-11-30_2259 и найди подходящие вакансии. Дай ссылки на посты.`
- State that a batch writes Markdown only, and that each run has its own folder, so older dumps in `out/` are not mixed in.
- State that rerunning the command resumes an interrupted channel and downloads the finished ones again into a new folder.
- Command section: add the `--list` form to the usage line and add rows for the default batch, a custom count, `--out`, and `--fresh`.
- "How to ask the AI" section: add the folder example next to the single-file examples.
- Troubleshooting: missing list file, a line that is not a channel name, and one failed channel with the rest saved.
- Files table: add `channels.example.txt`. Describe `out/<дата_время>/*.md` as the batch result. Keep the note that `start.mjs` is the tool that does the work.

Update `usage()` in `start.mjs` so `--help` matches these commands, the list format, the Markdown-only run folder, and the continue-on-error behavior.

## Verification

The project has no test runner. Check the work with Node directly.

- `node --check start.mjs` passes.
- `node start.mjs --help` prints the `--list` command.
- Export the list reader and check it on a temporary file: comments, blank lines, a BOM, mixed spellings of one channel, and an invalid line.
- Run `node start.mjs --list <temp-list> 5 --out <temp-parent>` against two public channels plus one name that has no preview. Expect two `.md` files in a new stamp folder, no `.jsonl` or `.csv` there, exit code 1, and both successes kept.
- Run `node start.mjs workvc 1 --out <temp-parent>` and confirm the single-channel trio (`.md`, `.jsonl`, `.csv`) is still written as `<parent>/workvc_<date>.md` and its siblings, outside any stamp folder.

## Out of scope

- A JSON config, per-channel counts, and names passed only on the command line.
- An index file, a combined Markdown file, or an agent launched by the script.
- Changing the single-channel default of 100, or the single-channel output formats.
- Reading private channels.
