# Сортированная выборка вакансий (RESULTS.json и таблицы) (#54) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement
> this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Скрипт `scripts/build-results.mjs` читает папку с постами каналов и пишет
`RESULTS.json`, `RESULTS.csv` (Google Sheets) и `RESULTS.md` — отсортированные вакансии
с полями: локация, роль, грейд, опыт, зарплата, стек, ссылка, текст ссылки, дата.

**Architecture:** `scripts/vacancy-fields.mjs` — чистые правила разбора полей (роль, грейд,
опыт, формат/город, зарплата, стек, резюме). `scripts/build-results.mjs` парсит карточки
Markdown, вызывает существующие `analyze()` и `classifyPost()`, применяет фильтры,
сортирует по группам ролей и свежести, пишет три файла и печатает ход работы.

**Tech Stack:** Node.js 22/23, ESM, `node:test` + `node:assert/strict`; новых зависимостей нет.

**Spec:** `docs/superpowers/specs/2026-12-16-results-selection-design.md`

**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\54-results-selection`
**Branch:** `feat/54-results-selection`

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| Отдельный скрипт, `start.mjs` не меняется | confirmed | пользователь, 2026-12-16 |
| `RESULTS.json` / `RESULTS.csv` / `RESULTS.md` в папке исходных постов или `--out` | confirmed | пользователь |
| Сортировка: группы ролей (backend первой), внутри — свежие сверху, дата `DD.MM.YYYY` последняя | confirmed | пользователь |
| Резюме исключаются из результата, в сводке JSON считается их число | confirmed | пользователь |
| Опыт: «не важен» в кавычках в таблицах; иначе как в тексте; нет — `—` | confirmed | пользователь |
| Колонки: Локация, Роль, Грейд, Опыт, Зарплата, Стек, Ссылка, Текст ссылки, Дата | confirmed | решение исполнителя |
| `--days` отсчитывается от самого свежего поста папки (без системных часов) | confirmed | решение исполнителя |
| Посты-дайджесты: строка на каждую внешнюю ссылку; разбор отложен вопросом в #54 | confirmed | пользователь |

## Global Constraints

- Никаких новых зависимостей и сетевых запросов; `start.mjs`, `channels.json`, данные не трогаем.
- `scripts/vacancy-fields.mjs` — единственный источник правил полей и порядка ролей.
- Документация по-русски: `README.md`, `--help` скрипта; тест сверяет их друг с другом.
- Пользовательские сообщения скрипта по-русски, ход работы печатается.
- Проверки: `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, `npm run verify:services`.
- Коммиты: `<type>(#54): <imperative summary>`.

## Review Focus

1. **Пост-резюме не попадает в выборку** даже с словами «удалёнка», «зарплата», «Python»;
   настоящая вакансия со словом «резюме» («резюме присылайте на …») остаётся (Task 1, 2).
2. **Опыт «не важен»** пишется в таблицах в кавычках, в JSON — без кавычек; отсутствие
   опыта даёт `—`, а не пустую строку (Task 1, 3).
3. **Посты-дайджесты** с несколькими внешними ссылками дают строку на ссылку с текстом
   ссылки; обычная вакансия с ссылкой на hh.ru остаётся одной строкой (Task 4).
4. **Карточка с `###` заголовком** (режим `--jobs-only`) читается так же, как с `##`, и
   раздел «Ссылки-вакансии» не ломает разбор текста (Task 2).
5. **Пустая или несуществующая папка** завершает скрипт кодом 1 с русской ошибкой, а не
   пустым `RESULTS.json` (Task 4).

---

### Task 1: Правила полей `scripts/vacancy-fields.mjs`

**Files:**
- Create: `scripts/vacancy-fields.mjs`
- Test: `tests/vacancy-fields.test.mjs`

**Interfaces:**
- Produces: `ROLE_ORDER: string[]`, `ROLE_LABELS: Record<string,string>`,
  `extractRole(title: string, text: string): string`,
  `extractGrade(title: string): string`,
  `extractExperience(text: string): string`,
  `extractFormats(text: string): string`,
  `extractCity(location: string): string`,
  `parseSalary(salary: string): { from: number|null, to: number|null, currency: string }`,
  `extractStack(text: string): string[]`,
  `isResume(text: string): boolean`.

- [ ] **Step 1: Write the failing test** `tests/vacancy-fields.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLE_ORDER, ROLE_LABELS, extractRole, extractGrade, extractExperience,
  extractFormats, extractCity, parseSalary, extractStack, isResume,
} from '../scripts/vacancy-fields.mjs';

test('role comes from the title and falls back to text', () => {
  assert.equal(extractRole('Senior Python-разработчик', 'ищем...'), 'backend');
  assert.equal(extractRole('Middle+ Android-разработчик (SDK)', ''), 'mobile');
  assert.equal(extractRole('QA Automation Engineer (Python)', ''), 'qa');
  assert.equal(extractRole('Вакансия', 'Требуется фронтенд-разработчик на React'), 'frontend');
  assert.equal(extractRole('Официант', ''), 'other');
  assert.equal(ROLE_ORDER[0], 'backend');
  assert.equal(ROLE_ORDER[1], 'frontend');
  assert.equal(ROLE_LABELS.backend, 'Бэкенд');
});

test('grade is read from the title', () => {
  assert.equal(extractGrade('Senior Python-разработчик'), 'senior');
  assert.equal(extractGrade('Middle+ Android-разработчик'), 'middle+');
  assert.equal(extractGrade('Стажёр-аналитик'), 'junior');
  assert.equal(extractGrade('Tech Lead'), 'lead');
  assert.equal(extractGrade('Разработчик'), '');
});

test('experience: not important, explicit years, or dash', () => {
  assert.equal(extractExperience('Опыт работы не важен'), 'не важен');
  assert.equal(extractExperience('Можно без опыта'), 'не важен');
  assert.equal(extractExperience('Опыт: от 3 лет\nТребования'), 'от 3 лет');
  assert.equal(extractExperience('Опыт работы: более 5 лет'), 'более 5 лет');
  assert.equal(extractExperience('Требования: знание Python'), '—');
});

test('format and city', () => {
  assert.equal(extractFormats('Москва, гибрид'), 'гибрид');
  assert.equal(extractFormats('Удалённо или гибрид'), 'удалёнка, гибрид');
  assert.equal(extractFormats('Работа в офисе'), 'офис');
  assert.equal(extractCity('Москва, гибрид'), 'Москва');
  assert.equal(extractCity('Удалёнка'), '');
});

test('salary is parsed to numbers and currency', () => {
  assert.deepEqual(parseSalary('от 250 000 ₽'), { from: 250000, to: null, currency: '₽' });
  assert.deepEqual(parseSalary('150 000 – 200 000 ₽'), { from: 150000, to: 200000, currency: '₽' });
  assert.deepEqual(parseSalary('до 487 000 руб.'), { from: null, to: 487000, currency: '₽' });
  assert.deepEqual(parseSalary('$3000'), { from: 3000, to: null, currency: '$' });
  assert.deepEqual(parseSalary('не указана'), { from: null, to: null, currency: '' });
});

test('stack: canonical names, Go does not match Russian words', () => {
  assert.deepEqual(extractStack('Наш стек: Python, Django, PostgreSQL'), ['Python', 'PostgreSQL', 'Django']);
  assert.deepEqual(extractStack('Нужен Go-разработчик'), ['Go']);
  assert.deepEqual(extractStack('город Москва'), []);
});

test('resume posts are detected, vacancy posts mentioning a CV are not', () => {
  assert.equal(isResume('Всем привет! Ищу позицию QA Engineer (Manual).\nОпыт работы: более 5 лет\n#CV #resume #opentowork'), true);
  assert.equal(isResume('Рассматриваю предложения, зарплатные ожидания 200 000 ₽'), true);
  assert.equal(isResume('Вакансия: Python-разработчик\nРезюме присылайте на hr@acme.ru\nИщем в команду'), false);
  assert.equal(isResume('Ищем в команду разработчика'), false);
});
```

- [ ] **Step 2: Run the test and see it fail** — `npx -y node@22 --test tests/vacancy-fields.test.mjs`:
  FAIL with `Cannot find module`.

- [ ] **Step 3: Write `scripts/vacancy-fields.mjs`**

Pure functions, no imports from `start.mjs`. Rules:
- `ROLE_ORDER = ['backend','frontend','mobile','qa','data-ai','business-analysis','devops','security','design','product','project','leadership','hr','marketing','content','gamedev','web3','other']`
  with Russian `ROLE_LABELS`.
- Role dictionary order: qa, data-ai, security, devops, gamedev, web3, mobile, frontend,
  backend, design, hr, marketing, content, project, product, leadership,
  business-analysis; title first, then first 10 lines of text.
- `extractGrade`: junior (`junior|джун|стажёр|стажер|intern`), middle (`middle+?|мидл`,
  keep `+`), senior (`senior|сеньор|старший|ведущий`), lead (`lead|лид|head|руководитель|главный`);
  distinct matches joined with `/`; empty when none.
- `extractExperience`: `опыт ... (не важен|не требуется|не обязателен)` or `без опыта` ->
  `не важен`; a phrase with `опыт` and `от N лет` / `более N лет` / `N+ лет` -> the matched
  phrase lowercased, without the leading `Опыт:`, e.g. `от 3 лет`, `более 5 лет`;
  otherwise `—`.
- `extractFormats`: `удалёнка` (`удал[её]н|remote|из дома`), `гибрид` (`гибрид|hybrid`),
  `офис` (`офис|office`), joined `, ` in that order; empty when none.
- `extractCity`: first comma segment of location, dropped when it is a format word or
  `—`/`не указана`.
- `parseSalary`: numbers with spaces/dots, `к`/`k`/`тыс` multiply by 1000; `от` sets
  `from`, `до` sets `to`, a range `X – Y` sets both, a single number sets `from`;
  currency `₽` for `₽|руб|р.`, `$` for `$|usd`, `€` for `€|eur`.
- `extractStack`: dictionary `[canonical, source]` (Python, JavaScript, TypeScript, Java,
  Kotlin, Swift, Go, Rust, PHP, Ruby, Scala, Dart, C++, C#, SQL, PostgreSQL, MySQL,
  MongoDB, Redis, React, Vue, Angular, Next.js, Node.js, NestJS, Django, FastAPI, Flask,
  Spring, Laravel, Symfony, .NET, Android, iOS, Flutter, Docker, Kubernetes, Terraform,
  Ansible, AWS, GCP, Azure, Git, Linux, CI/CD, REST, GraphQL, gRPC, Kafka, RabbitMQ,
  Elasticsearch, ClickHouse, Prometheus, Grafana, Jenkins, GitLab, Figma, Redux);
  latin names match with `(?<![A-Za-z0-9])` / `(?![A-Za-z0-9+#])` lookarounds, `i` flag;
  result in dictionary order, each once.
- `isResume`: true on resume phrases (`ищу работу|позицию|вакансию|компанию|команду` in
  candidate form, `в поисках работы`, `рассматриваю предложения`,
  `размещаю ... резюме`, `зарплатные ожидания`, `открыт к предложениям`,
  `#cv|#резюме|#resume|#opentowork`) unless a strong vacancy marker is present
  (`ищем`, `требуется`, `вакансия`, `приглашаем`, `hiring`, `#вакансия`).

- [ ] **Step 4: Run the test and see it pass** — PASS.

- [ ] **Step 5: Commit** — `git add scripts/vacancy-fields.mjs tests/vacancy-fields.test.mjs && git commit -m "feat(#54): add vacancy field extraction rules"`.

---

### Task 2: Разбор карточек и запись `RESULTS.json`

**Files:**
- Create: `scripts/build-results.mjs`
- Test: `tests/build-results.test.mjs`

**Interfaces:**
- Consumes: `scripts/vacancy-fields.mjs`, `analyze` from `../start.mjs`,
  `classifyPost` from `./job-filter.mjs`.
- Produces: exported `parseChannelMarkdown(markdown: string, fallbackChannel = ''): Card[]`
  where `Card = { channel, id, iso, url, text, links, contacts }`;
  exported `buildRecord(card): { resume: boolean, job: boolean, record: object|null }`;
  exported `sortRecords(records): object[]`;
  exported `formatDate(iso: string): string` (`DD.MM.YYYY`);
  exported `toCsv(records): string`; `toMarkdown(records): string`.

- [ ] **Step 1: Write failing tests** in `tests/build-results.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseChannelMarkdown, sortRecords, buildRecord, formatDate } from '../scripts/build-results.mjs';

const card = ({ id, date, url, title, text }) => [
  `## 1. ${date} | #${id}`,
  `- url: ${url}`,
  `- подсказка.должность: ${title}`,
  '- подсказка.зарплата: не указана',
  `- подсказка.локация: не указана`,
  '',
  '**Текст (дословно):**',
  '~~~~text',
  text,
  '~~~~',
].join('\n');

const SAMPLE = [
  '# t.me/test — Test',
  '',
  '---',
  card({ id: 1, date: '2026-12-10 07:03 UTC', url: 'https://t.me/test/1', title: 'Frontend-разработчик', text: 'Frontend-разработчик\nУдалённо\nЗарплата: от 100 000 ₽\nИщем в команду, отклик: @hr' }),
  '',
  '---',
  card({ id: 2, date: '2026-12-15 10:00 UTC', url: 'https://t.me/test/2', title: 'Senior Python-разработчик', text: 'Senior Python-разработчик\nМосква, гибрид\nЗарплата: от 250 000 ₽\nСтек: Python, Django\nОпыт от 3 лет\nТребования: ...\nПрисылайте резюме на hr@acme.ru' }),
  '',
  '---',
  card({ id: 3, date: '2026-12-14 10:00 UTC', url: 'https://t.me/test/3', title: 'Middle Python-разработчик', text: 'Middle Python-разработчик\nУдалённо\nЗарплата: от 200 000 ₽\nИщем в команду, отклик: @hr' }),
  '',
  '---',
  card({ id: 4, date: '2026-12-13 10:00 UTC', url: 'https://t.me/test/4', title: 'QA Engineer', text: '#CV #resume #opentowork\nВсем привет! Ищу позицию QA Engineer.\nУдалённо\nЗарплата: 150 000 ₽' }),
  '',
  '---',
  card({ id: 5, date: '2026-12-12 10:00 UTC', url: 'https://t.me/test/5', title: 'Заметка', text: 'Новости рынка труда: зарплаты выросли' }),
  '',
].join('\n');

test('cards are parsed from markdown, grade/format/date fields filled', () => {
  const cards = parseChannelMarkdown(SAMPLE, 'test');
  assert.equal(cards.length, 5);
  assert.equal(cards[1].url, 'https://t.me/test/2');
  const { resume, job, record } = buildRecord(cards[1]);
  assert.equal(resume, false);
  assert.equal(job, true);
  assert.equal(record.role, 'backend');
  assert.equal(record.grade, 'senior');
  assert.equal(record.experience, 'от 3 лет');
  assert.equal(record.location, 'Москва, гибрид');
  assert.equal(record.date, '15.12.2026');
  assert.deepEqual(record.stack, ['Python', 'Django']);
  assert.equal(record.salary, 'от 250 000 ₽');
  assert.equal(record.salary_from, 250000);
});

test('resume is marked and not a job result', () => {
  const cards = parseChannelMarkdown(SAMPLE, 'test');
  const built = buildRecord(cards[3]);
  assert.equal(built.resume, true);
  assert.equal(built.record, null);
  assert.equal(formatDate('2026-12-01T00:00:00.000Z'), '01.12.2026');
});

test('sorting: backend before frontend, newest first inside a role', () => {
  const cards = parseChannelMarkdown(SAMPLE, 'test');
  const records = cards.map(buildRecord).filter((b) => b.record).map((b) => b.record);
  const sorted = sortRecords(records);
  assert.deepEqual(sorted.map((r) => r.title), [
    'Senior Python-разработчик',
    'Middle Python-разработчик',
    'Frontend-разработчик',
  ]);
});

test('CLI writes RESULTS.json, RESULTS.csv and RESULTS.md and prints progress', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'results-'));
  await writeFile(join(dir, 'test.md'), SAMPLE, 'utf8');
  const out = execFileSync(process.execPath, ['scripts/build-results.mjs', dir], { encoding: 'utf8' });
  assert.match(out, /читаю посты/);
  assert.match(out, /отбираю вакансии/);
  assert.match(out, /создаю таблицу для Google Sheets \(RESULTS\.csv\)/);
  assert.match(out, /создаю таблицу RESULTS\.md/);
  const json = JSON.parse(await readFile(join(dir, 'RESULTS.json'), 'utf8'));
  assert.equal(json.summary.posts, 5);
  assert.equal(json.summary.vacancies, 3);
  assert.equal(json.summary.resumes, 1);
  assert.equal(json.summary.other, 1);
  assert.equal(json.results.length, 3);
  assert.equal(json.results[0].title, 'Senior Python-разработчик');
  const csv = await readFile(join(dir, 'RESULTS.csv'), 'utf8');
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /^Локация,Роль,Грейд,Опыт,Зарплата,Стек,Ссылка,Текст ссылки,Дата/);
  assert.match(csv, /Бэкенд,senior,от 3 лет/);
  const md = await readFile(join(dir, 'RESULTS.md'), 'utf8');
  assert.match(md, /\| Локация \| Роль \| Грейд \| Опыт \| Зарплата \| Стек \| Ссылка \| Текст ссылки \| Дата \|/);
  assert.match(md, /\[Senior Python-разработчик\]\(https:\/\/t\.me\/test\/2\)/);
  await rm(dir, { recursive: true, force: true });
});
```

Add three more tests in the same file:
- filters `--role backend --format удалёнка --text python` keep only the Middle backend
  row; `--days 3` keeps only posts from the newest date back 3 days;
- experience «не важен» appears as `"не важен"` in CSV and md but as `не важен` in JSON
  (post text `Опыт не важен`);
- missing folder and unknown option exit non-zero with a Russian message on stderr.

- [ ] **Step 2: Run tests, see them fail** (`Cannot find module`).

- [ ] **Step 3: Implement `scripts/build-results.mjs`**

- `parseChannelMarkdown`: split cards at lines `/^#{2,3} \d+\. /`, read header date
  `YYYY-MM-DD HH:MM` (UTC), `- url:`, `- ссылки:` (comma separated), `- контакты:`
  (comma separated), and the text between `~~~~text` and the closing `~~~~`. Ignore any
  other lines. Skip a card with no url or text.
- `buildRecord(card)`: `hints = analyze(card.text)`; `job = classifyPost({ text, links,
  hints }).isJob`; if `isResume(card.text)` -> `{ resume: true, job, record: null }`;
  if `!job` -> `{ resume: false, job: false, record: null }`; else build the record from
  the spec: `title: hints.title`, `company: hints.company`, `location: hints.location ||
  (format includes удалёнка ? 'Удалённо' : '—')`, `format: extractFormats(hints.location
  + ' ' + text)`, `city: extractCity(location)`, `role`, `role_label`, `grade`,
  `experience`, `salary: hints.salary || 'не указана'`, salary numbers, `stack`,
  `link: card.url`, `link_text: hints.title || card.url`, `date: formatDate(iso)`,
  `posted_at: iso`, `channel`, `links`.
- Digest expansion: when the post text has 2+ external (`http`, not `t.me`, not
  `telegram.me`) links, each such link becomes an extra record with that link as `link`
  and the text around it (line without the url, markdown anchor text when present) as
  `link_text`; other fields keep the post's parsed values; the original post row is kept
  only when it has its own t.me link (it always does) — digest rows are appended to
  `results` at the same sort position as the post.
- `sortRecords`: role index in `ROLE_ORDER` (unknown last), then `posted_at` descending,
  then link ascending.
- `toCsv`: BOM, header from the spec, quote every field, comma separator, `\r\n`.
  Table cells: `role_label`, grade or `—`, experience `"не важен"` quoted when its value
  is `не важен` else value, stack `join(', ')`, date.
- `toMarkdown`: heading `# RESULTS` and the same header row/rows, escaping `|` in cells,
  link cell `[text](url)`.
- CLI: parse folder (default latest `results/*` directory with `.md` files) and options
  from the spec; unknown option or missing/empty folder -> `console.error(...)` Russian
  message and `process.exit(1)`. Print progress lines from the spec with `console.log`.
  `RESULTS.json` includes `source`, `generated_at`, `summary`, `filters`, `results`.
- Guard the CLI entry so importing the module for tests does not run it
  (`import.meta.url === pathToFileURL(process.argv[1]).href`).

- [ ] **Step 4: Run tests** — PASS.

- [ ] **Step 5: Commit** — `git add scripts/build-results.mjs tests/build-results.test.mjs && git commit -m "feat(#54): build sorted RESULTS.json and tables from a results folder"`.

---

### Task 3: Документация — README, `--help`, контрактный тест

**Files:**
- Modify: `README.md`
- Modify: `tests/build-results.test.mjs`

- [ ] **Step 1:** Add to `tests/build-results.test.mjs` a contract test:
  `node scripts/build-results.mjs --help` prints usage with `--role`, `--grade`,
  `--format`, `--city`, `--text`, `--days`, `--out`, `RESULTS.json`, `RESULTS.csv`,
  `RESULTS.md`; README has a `### Вакансии в таблицу: RESULTS.json` section mentioning
  `node scripts/build-results.mjs`, `RESULTS.json`, `RESULTS.csv`, `RESULTS.md` and the
  column list. Run it and see it fail.
- [ ] **Step 2:** Add `--help` to `scripts/build-results.mjs` printing Russian usage that
  matches the README; update README: new section in the "Как спрашивать ИИ" area with
  copy-pasteable commands, field order, filters, output files, and a row in the command
  table; add `scripts/build-results.mjs` to the scripts table in README § (the
  `vacancies-to-list.mjs` row area).
- [ ] **Step 3:** Run the full suite with Node 22 — PASS.
- [ ] **Step 4: Commit** — `git add README.md scripts/build-results.mjs tests/build-results.test.mjs && git commit -m "docs(#54): document RESULTS.json and the results tables"`.

---

### Task 4: Проверка на реальной папке

- [ ] **Step 1:** Run `node scripts/build-results.mjs results/2026-12-16_1824` against a
  copy of the real folder in the main checkout (write outputs to a scratch copy with
  `--out` so the ignored `results/` folder is not modified).
- [ ] **Step 2:** Inspect `RESULTS.json` counts and a few rows: roles, grades, experience
  values, resumes excluded; check `RESULTS.md` renders the table.
- [ ] **Step 3:** Run the full checks: `npx -y node@22 scripts/run-tests.mjs`,
  `npm run verify`, `npm run verify:services`; fix any rule gaps found on real data and
  add a regression test for each fix.
