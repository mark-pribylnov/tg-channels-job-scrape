# Sorted vacancy selection (0_RESULTS.json and tables)

Date: 2026-12-16
Status: approved (issue #54; the user approved the design in the conversation)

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

- No changes to `start.mjs`, the channel dump format, `channels.json` or service data.
- No removal of views, reactions or media from the existing Markdown dumps.
- No AI calls, no network calls, no new dependencies.
- No proper digest parsing yet: a post that lists several vacancies as links is added
  to the table as link + link text; how to parse such posts is an open question in #54.

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Separate script `scripts/build-results.mjs` reads a results folder; `start.mjs` is unchanged | confirmed | user approved design 2026-12-16 |
| Output files `0_RESULTS.json`, `0_RESULTS.csv`, `0_RESULTS.md` live in the source folder or `--out` | confirmed | user |
| CSV is comma-separated UTF-8 with BOM for Google Sheets | confirmed | default call |
| Rows are sorted by role groups, newest first inside each group; date `DD.MM.YYYY` last | confirmed | user |
| Resume posts are excluded from the result; the JSON summary counts them | confirmed | user |
| Experience «не важен» is quoted in the tables, plain in JSON; otherwise as stated or `—` | confirmed | user |
| Table columns: Локация, Роль, Грейд, Опыт, Зарплата, Стек, Ссылка, Текст ссылки, Дата | confirmed | default call (link text column added for digest links) |
| Role labels and sort order live in `scripts/vacancy-fields.mjs` | confirmed | default call |
| Filters are optional; without filters the selection is all vacancies in the folder | confirmed | user |
| A post's "now" for `--days` is the newest post date in the folder (no wall clock) | confirmed | default call |
| Digest links: one row per external link with link and link text | confirmed | user (parsing deferred, noted in #54) |

## Approach chosen

`scripts/vacancy-fields.mjs` holds pure, deterministic rules: role dictionary and sort
order, grade, experience, work format and city, salary parser, stack dictionary, resume
detector. `scripts/build-results.mjs` parses the Markdown cards of a results folder,
runs the existing `analyze()` and `classifyPost()` from the project, builds records,
applies filters, sorts, writes the three files and prints progress.

The alternatives considered: flags inside `start.mjs` (rejected: changing the query
would mean re-downloading channels) and AI-first filtering (rejected: the user wants
the script to do the work without AI).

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
`Локация,Роль,Грейд,Опыт,Зарплата,Стек,Ссылка,Текст ссылки,Дата`, and the same rows as
`0_RESULTS.json`; in the table `не важен` is written in quotes (`"не важен"`), stack is
joined with `, `. `0_RESULTS.md` is the same table as a Markdown table with the link
clickable: `[Текст ссылки](ссылка)`.

## CLI

```
node scripts/build-results.mjs [папка] [--out папка] [--text слова] [--role роли]
  [--grade грейд] [--format удалёнка|гибрид|офис] [--city город] [--days N]
```

Without a folder the latest `results/YYYY-MM-DD_HHMM` folder is used. Unknown options
and a missing or empty folder exit with code 1 and a Russian error message.

Progress lines (stdout): start and folder, `читаю посты…` with file count, after reading
`прочитано постов: N`, `отбираю вакансии…`, `вакансий: X, резюме исключено: Y,
не вакансий: Z`, `создаю 0_RESULTS.json`, `создаю таблицу для Google Sheets (0_RESULTS.csv)`,
`создаю таблицу 0_RESULTS.md`, final `готово: …`.

## Evidence and tests

- `tests/vacancy-fields.test.mjs`: role, grade, experience, format/city, salary, stack,
  resume rules (real resume and vacancy snippets).
- `tests/build-results.test.mjs`: Markdown card parsing, sorting by role then date,
  resume exclusion, three output files, CLI progress lines, filters, missing-folder
  error, digest link rows.
- `README.md` gets a section and the quick-reference row; the script `--help` matches
  it; `tests/build-results.test.mjs` pins the README and help contract.
