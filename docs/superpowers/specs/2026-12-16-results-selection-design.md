# Sorted vacancy selection (0_RESULTS.json and tables)

Date: 2026-12-16
Status: approved (issue #54; the user approved the design in the conversation; amended by issue #61:
the selection also runs automatically after a batch download and writes `0_RESULTS.log`;
amended by issue #63: excluded posts are listed below the vacancies in the same tables;
amended by issue #65: `0_RESULTS.xlsx` adds column filters for Google Sheets;
amended by issue #66: the duplicate `Текст ссылки` column is dropped;
amended by issue #71: the xlsx has three Excel tables with their own filters and bold
larger section headings; amended by issue #81: the xlsx puts vacancies and both excluded
sections on separate tabs, each with one worksheet-level filter; amended by issue #85: the
«Не вакансии» section, its xlsx tab and the `0_RESULTS.md` intro field are called «Другое»
(`другое`); the JSON key `excluded.not_vacancies` is unchanged; amended by issue #87: every
cell in the `Ссылка` column of `0_RESULTS.xlsx` is a real hyperlink — the cell text stays
the URL, the style is blue underlined, and the target is an external relationship in
`xl/worksheets/_rels/sheetN.xml.rels`)

## Intent and why

After a `start.mjs` run the user has a folder of full channel dumps. Answering
«найди вакансии XXX» means an AI reads hundreds of full post texts to find a few dozen
suitable vacancies. The fields the user checks first are known and stable, so a script
can extract them and hand over a short sorted selection instead of the raw dumps.

The selection is written to `0_RESULTS.json`; the same records are also written as a table
for Google Sheets (`0_RESULTS.csv`) and a Markdown copy (`0_RESULTS.md`). The AI only reads
these small files, if it is needed at all.

## Goals

- One `0_RESULTS.json` per results folder: vacancies only, one record per post.
- Fields in the user's order: location (or remote), role, grade, experience, salary,
  stack, link, date (`DD.MM.YYYY`, last column).
- Resume posts are detected, marked internally and never added to the result: the
  project searches vacancies, not candidates.
- Experience column: as stated in the post; «не важен» in quotes when the post clearly
  says experience does not matter; `—` when not stated.
- Sorting: by role groups in a fixed order (backend first, then frontend, mobile, qa,
  ...); newest first inside each group.
- The script prints progress lines for the user («читаю посты…», «создаю таблицу для
  Google Sheets», ...).
- Optional filters: text words, role, grade, format, city, days.

## Non-goals

- No changes to the channel dump format, `channels.json` or service data. (`start.mjs`
  builds the selection after a batch download since #61; the dump format is unchanged.)
- No removal of views, reactions or media from the existing Markdown dumps.
- No AI calls, no network calls, no new dependencies.
- No proper digest parsing yet: a post that lists several vacancies as links is added
  to the table one row per link (the link with its anchor text); how to parse such
  posts is an open question in #54.

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Separate script `scripts/build-results.mjs` reads a results folder | confirmed | user approved design 2026-12-16 |
| A finished batch download (`--all`, `--list`, `--role`) runs the selection itself on the run folder; `--no-results` skips it; a selection error does not change the exit code (#61) | confirmed | user asked for tables, logs and progress right after the download |
| Selection progress is saved to `0_RESULTS.log` in the run folder, each line with a local date and time (#61) | confirmed | default call for the user's «логи для них» |
| Single-channel runs do not build tables (#61) | confirmed | default call: there is no per-run folder |
| Output files `0_RESULTS.json`, `0_RESULTS.csv`, `0_RESULTS.md` live in the source folder or `--out` | confirmed | user |
| CSV is comma-separated UTF-8 with BOM for Google Sheets | confirmed | default call |
| Rows are sorted by role groups, newest first inside each group; date `DD.MM.YYYY` last | confirmed | user |
| Resume posts are excluded from the result; the JSON summary counts them | confirmed | user |
| Experience «не важен» is quoted in the tables, plain in JSON; otherwise as stated or `—` | confirmed | user |
| Table columns: Локация, Роль, Грейд, Опыт, Зарплата, Стек, Ссылка, Дата (#66 dropped the duplicate Текст ссылки) | confirmed | user asked to keep only Ссылка, because in `0_RESULTS.md` it already carries both the text and the URL |
| Role labels and sort order live in `scripts/vacancy-fields.mjs` | confirmed | default call |
| Filters are optional; without filters the selection is all vacancies in the folder | confirmed | user |
| A post's "now" for `--days` is the newest post date in the folder (no wall clock) | confirmed | default call |
| Digest links: one row per external link, the anchor text is the `link_text` of that row | confirmed | user (parsing deferred, noted in #54) |
| Below the vacancy rows the tables show two sections with the same columns plus a leading `Вид` column: `Другое (N)` (посты не о вакансиях — реклама, новости и т.д.) then `Резюме (N)` (#63, #69, #85) | confirmed | user asked to see what the script excluded to check it and what each excluded post is (реклама, резюме, ...); #85 renamed the first section and its tab to «Другое» |
| Excluded rows ignore --role/--grade/--format/--city/--text/--days; sorted by date, newest first (#63) | confirmed | default call: the sections exist for checking the script |
| In `0_RESULTS.json` excluded rows live in `excluded.not_vacancies` and `excluded.resumes`; `results` stays vacancies only (#63) | confirmed | default call |
| `0_RESULTS.xlsx` has three tabs — «Вакансии», «Другое», «Резюме» — each with a frozen header row and one worksheet-level AutoFilter over its rows, so Google Sheets keeps filter dropdowns over the values already in cells (Роль, Грейд, Локация, ...) on every tab (#65, #81, #85) | confirmed | user asked to filter by frontend / middle / remote or Minsk in Google Sheets, to filter checked-out excluded posts too, and to put excluded sections on separate tabs because Google Sheets allows one filter per worksheet; #85 renamed «Не вакансии» to «Другое» |
| The xlsx is written by the project itself (zip + SpreadsheetML in Node) without new dependencies (#65) | confirmed | default call: project rule, no new dependencies |
| Every cell in the `Ссылка` column of `0_RESULTS.xlsx` is a clickable hyperlink that still shows the URL text (`<hyperlink ref=… r:id=…>` + external relationship per sheet, link style blue underlined) (#87) | confirmed | user asked to click the link in the sheet without copying it into the browser |

## Approach chosen

`scripts/vacancy-fields.mjs` holds pure, deterministic rules: role dictionary and sort
order, grade, experience, work format and city, salary parser, stack dictionary, resume
detector. `scripts/build-results.mjs` parses the Markdown cards of a results folder,
runs the existing `analyze()` and `classifyPost()` from the project, builds records,
applies filters, sorts, writes the three files and prints progress.

The alternatives considered: flags inside `start.mjs` (rejected: changing the query
would mean re-downloading channels) and AI-first filtering (rejected: the user wants
the script to do the work without AI).

Since #61 `start.mjs` calls the same `buildResults()` function after a finished batch
download, so the owner gets the tables without a second command. The progress lines are
printed in the download log under the heading `Собираю таблицы вакансий…` and saved to
`0_RESULTS.log` with a local `YYYY-MM-DD HH:MM:SS` prefix on every line.

## Rule sketch

- Resume: resume phrases (ищу работу, ищу позицию, размещаю резюме, зарплатные ожидания,
  #cv/#резюме/#opentowork, рассматриваю предложения, открыт к предложениям) and no
  strong vacancy marker (ищем, требуется, вакансия, приглашаем, hiring).
- Role: dictionary regex over the title first, then the first lines of text.
- Grade: junior / middle / middle+ / senior / lead in the title; empty when absent.
- Experience: explicit "опыт ... не важен"/"без опыта" -> `не важен`; an "опыт ... N лет"
  phrase -> that phrase (`от 3 лет`, `более 5 лет`); otherwise `—`.
- Format: удалёнка / гибрид / офис detected from the location hint and first lines.
- Salary: text kept; `salary_from`, `salary_to`, `currency` parsed when numbers exist.
- Stack: dictionary match over the whole text, canonical names, dictionary order.
- Link rows: `[текст](url)` anchors and bare urls; for digest posts every external
  http(s) link becomes a row with the anchor text as `link_text` (post title if no
  anchor).

## Output contract

`0_RESULTS.json`:

```json
{
  "source": "results/2026-12-16_1824",
  "generated_at": "2026-12-16T19:00:00.000Z",
  "summary": { "posts": 100, "vacancies": 42, "resumes": 5, "other": 53 },
  "filters": {},
  "results": [
    {
      "channel": "backend_frontend_jobs",
      "date": "10.12.2026",
      "posted_at": "2026-12-10T07:03:00.000Z",
      "title": "Middle+ Android-разработчик (SDK / BDUI-плеер)",
      "company": "",
      "location": "Москва, гибрид",
      "format": "гибрид",
      "city": "Москва",
      "role": "mobile",
      "role_label": "Мобильная разработка",
      "grade": "middle+",
      "experience": "—",
      "salary": "не указана",
      "salary_from": null,
      "salary_to": null,
      "currency": "",
      "stack": ["Kotlin", "Android"],
      "link": "https://t.me/backend_frontend_jobs/1047",
      "link_text": "Middle+ Android-разработчик (SDK / BDUI-плеер)",
      "links": []
    }
  ]
}
```

The order of `results` is the table order.

`0_RESULTS.csv` has a UTF-8 BOM, comma separator, a header row
`Локация,Роль,Грейд,Опыт,Зарплата,Стек,Ссылка,Дата`, and the same rows as
`0_RESULTS.json`; in the table `не важен` is written in quotes (`"не важен"`), stack is
joined with `, `. `0_RESULTS.md` is the same table as a Markdown table with the link
clickable: `[Текст ссылки](ссылка)` — the JSON field `link_text` stays and is used as
the anchor text, there is no separate link-text column (#66).

`0_RESULTS.xlsx` (#65, #81) has three worksheets. The `Вакансии` tab has the same 8
columns and rows as `0_RESULTS.csv`; the `Другое` and `Резюме` tabs repeat the
excluded columns (with `Вид` first) and rows. Every tab freezes its header row and has
one worksheet-level `autoFilter` over its header and data rows. In every tab each
`Ссылка` cell (column `G` on `Вакансии`, `H` on the excluded tabs) is a hyperlink: the
cell holds the URL as inline text with the link style (`s="2"`, blue underlined), the
worksheet carries `<hyperlinks><hyperlink ref="…" r:id="…"/></hyperlinks>` after
`autoFilter`, and `xl/worksheets/_rels/sheetN.xml.rels` maps each `rId` to the URL with
`TargetMode="External"` (#87). Google Sheets allows only
one basic filter per worksheet, so separate tabs are what keeps a filter on every table;
Excel table parts are not used. Column widths and the base font live as constants at the
start of the xlsx block in `scripts/build-results.mjs` (`XLSX_WIDTHS`, `XLSX_FONT_NAME`,
`XLSX_FONT_SIZE`). There are no new dependencies: the file is a small zip (deflate) of
SpreadsheetML parts written by `scripts/build-results.mjs`.

In Markdown and CSV the excluded posts follow the vacancy table (#63): in Markdown they
have the headings `## Другое (N)` and `## Резюме (N)`, in
CSV each is a row whose first cell is the heading (quoted) and the rest are empty,
preceded by an empty line; in JSON they live in `excluded.not_vacancies` and
`excluded.resumes`. Excluded rows use the same record shape as vacancies (`buildRecord`
returns `row` for them); when no title hint exists the first line of the post (up to
120 chars) is used. `results` in JSON never contains excluded rows.

Excluded sections prepend a `Вид` column (#69): `реклама`, `резюме`, `новость`,
`статья`, `обучение`, `конкурс/опрос`, `история/отзыв` or `прочее`, derived by
`excludedKind(text, { resume, signals })` in `scripts/vacancy-fields.mjs` from
`isResume` and the `classifyPost` signal ids (`candidate_resume`, `service_ad`,
`education`, `news`/`policy_news`, `article`, `community`, `case_study`, plus a small
ad-marker regex). The same value lives in JSON as `kind` on each excluded record;
vacancy records have no `kind`. CSV repeats a `Вид,...` header row inside each excluded
section; XLSX uses it as the header row of each excluded tab; Markdown uses it as the
section table header. Resume markers now also
include `#ищуработу`, `#opentowork`/`#open_to_work`, `#lookingforwork`, «Ожидания по
ЗП» and «Резюме: по запросу» lines.

## CLI

```text
node scripts/build-results.mjs [папка] [--out папка] [--text слова] [--role роли]
  [--grade грейд] [--format удалёнка|гибрид|офис] [--city город] [--days N]
```

Without a folder the latest `results/YYYY-MM-DD_HHMM` folder is used. Unknown options
and a missing or empty folder exit with code 1 and a Russian error message. Every run
writes `0_RESULTS.log` next to the tables; on an error the log gets an `ошибка: …` line.

Progress lines (stdout and `0_RESULTS.log`): start and folder, `читаю посты…` with
file count, after reading `прочитано постов: N`, `отбираю вакансии…`, `Найдено записей:
T. Из них вакансий: X; резюме: Y; другое: Z` (T = X + Y + Z), `создаю 0_RESULTS.json`, `создаю таблицу для
Google Sheets (0_RESULTS.csv)`, `создаю таблицу 0_RESULTS.xlsx`, `создаю таблицу 0_RESULTS.md`,
final `готово: …`.
The automatic run after a batch adds the heading `Собираю таблицы вакансий…` first;
a failure prints `Таблицы не собраны: <причина>` and leaves the download exit code.

## Evidence and tests

- `tests/vacancy-fields.test.mjs`: role, grade, experience, format/city, salary, stack,
  resume rules (real resume and vacancy snippets).
- `tests/build-results.test.mjs`: Markdown card parsing, sorting by role then date,
  resume exclusion, output files, CLI progress lines, filters, missing-folder
  error, digest link rows, xlsx zip parts, frozen header, per-table AutoFilter ranges,
  section heading style and cell escaping.
- `README.md` gets a section and the quick-reference row; the script `--help` matches
  it; `tests/build-results.test.mjs` pins the README and help contract.
