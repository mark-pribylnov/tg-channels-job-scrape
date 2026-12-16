# Язык и фильтр образования до ручной выборки (#5, BL-14) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Автоматически определять язык сервиса (`ru`/`en`/`uk`) и отсеивать украиноязычные и
образовательные кандидаты (курсы, школы, изучение языков) до ручной выборки, сохраняя
английские сервисы по теме, подготовку к собеседованиям и карьерное обучение.

**Architecture:** Новые чистые правила в `scripts/services-signals.mjs`:
`detectServiceLanguage`, `isEducationalExcluded`, `isProposableService`, `isProposableEntry`.
`extractCandidates` применяет их при майнинге и пишет `language`; `mergeCandidates` переносит
язык в новую запись; `find-services.mjs --sample` фильтрует этим же правилом уже существующие
строки реестра. Существующие данные не переписываются.

**Tech Stack:** Node.js 22/23, ESM, встроенный `node:test` + `node:assert/strict`; новых
зависимостей нет.

**Spec:** `docs/superpowers/specs/2026-12-15-services-language-education-filter-design.md`

**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\5-language-education-filter`
**Branch:** `feat/5-language-education-filter`

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| Язык определяется по описанию/фрагменту карточки при майнинге и пишется в `language` | confirmed | пользователь одобрил дизайн 2026-12-15 |
| `uk` и образовательные кандидаты отбрасываются и при майнинге, и при показе `--sample` | confirmed | пользователь одобрил дизайн 2026-12-15 |
| Подготовка к собеседованиям и карьерное обучение остаются | confirmed | пользователь одобрил дизайн 2026-12-15 |
| Существующие записи `data/services.json` не переписываются и не удаляются | confirmed | пользователь одобрил дизайн 2026-12-15 |
| Новых зависимостей и сетевых запросов нет | confirmed | ограничение issue #5 |

## Global Constraints

- Никаких новых зависимостей: только встроенные модули Node.
- `data/services.json` не редактируется; существующие записи и их `language` не меняются.
- `scripts/services-signals.mjs` — единственный источник правил языка и образования;
  `docs/manuals/services-directory.ru.md` повторяет их для человека.
- `find-services.mjs` только добавляет: не меняет `status`, `checked`, `autoChecked`, `what`,
  `name`, `category` существующих записей.
- CLI, команды и формат вывода `--sample` не меняются; новых флагов и ошибок нет.
- Проверки: `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`,
  `npm run verify:services`.
- Документация по-русски; правки `README.md` маленькие.
- Коммиты в формате `<type>(#5): <imperative summary>`; `docs/issues.md` обновляется только
  после открытия PR (в этой ветке PR ещё нет).

## Review Focus

1. **Одна строка с несколькими ссылками:** `snippetAround` берёт всю строку, поэтому фильтр
   не должен ронять нормальные русские/английские кандидаты; существующий тест
   `extractCandidates finds a website and a bot in a bio` и новые тесты с кандидатами на
   разных строках это проверяют (Task 2).
2. **Английский сервис по теме** (`@CryptoJobsListBot`) остаётся и получает `language: "en"`,
   а не `ru`/`uk` (Task 1, Task 2).
3. **«Машинное обучение» в вакансии** не считается образованием (Task 1).
4. **`isProposableEntry` на реальных строках реестра** не падает без `snippet` и не скрывает
   нормальные строки; выборка не показывает `course-fast-ai`, `uk-bot` и старую украинскую
   строку `stale-uk` с `language: "ru"` (язык перепроверяется по имени и фрагментам), но
   показывает `boards-ok` (Task 2).
5. **Повторный `--sample` стабилен:** `slice(0, args.sample)` считается уже после фильтра, а
   формат таблицы не меняется (Task 2, Task 3).

---

### Task 1: Чистые правила языка и образования

**Files:**
- Modify: `scripts/services-signals.mjs` (добавить функции рядом с `guessCategory`, до
  `extractCandidates`)
- Test: `tests/services-signals.test.mjs`

**Interfaces:**
- Produces:
  - `detectServiceLanguage(text: string): 'ru' | 'en' | 'uk'`
  - `isEducationalExcluded(text: string): boolean`
  - `isProposableService({ text?: string, language?: string } = {}): boolean`
  - `isProposableEntry(service: { name?: string, language?: string, sources?: { snippet?: string }[] }): boolean`

- [ ] **Step 1: Write the failing tests**

В `tests/services-signals.test.mjs` добавить новые импорты `detectServiceLanguage`,
`isEducationalExcluded`, `isProposableService`, `isProposableEntry` и три теста:

```js
test('detectServiceLanguage finds uk, en and defaults to ru', () => {
  assert.equal(detectServiceLanguage('Бот для пошуку вакансій українською'), 'uk');
  assert.equal(detectServiceLanguage('Largest Web3 Job & Talent Community'), 'en');
  assert.equal(detectServiceLanguage('Вакансии: https://jobboard.test'), 'ru');
  assert.equal(detectServiceLanguage(''), 'ru');
  assert.equal(detectServiceLanguage('https://t.me/jobs_bot'), 'ru');
  assert.equal(detectServiceLanguage('@CryptoJobsListBot'), 'ru');
});

test('education and language-learning rules filter courses, apps and ukrainian, keep interview prep', () => {
  assert.equal(isEducationalExcluded('Наша платформа: Stanford AI courses'), true);
  assert.equal(isEducationalExcluded('Бот для изучения английского: @learn_english_bot'), true);
  assert.equal(isEducationalExcluded('Учить английский'), true);
  assert.equal(isEducationalExcluded('Учу английский'), true);
  assert.equal(isEducationalExcluded('Получу английский'), false);
  assert.equal(isEducationalExcluded('Прокачуємо англійську: добірка корисних ресурсів'), true);
  assert.equal(isEducationalExcluded('Gezellig Nederlands leren'), true);
  assert.equal(isEducationalExcluded('Онлайн-академия, созданная маркетологами'), true);
  assert.equal(isEducationalExcluded('Top academies for product managers'), true);
  assert.equal(isEducationalExcluded('Подготовка к собеседованиям: https://interview-prep.example'), false);
  assert.equal(isEducationalExcluded('Карьерное обучение и менторинг: https://career-edu.example'), false);
  assert.equal(isEducationalExcluded('Вакансии в машинном обучении: https://mljobs.example'), false);
  assert.equal(isEducationalExcluded('Platform for machine learning jobs'), false);
  assert.equal(isProposableService({ text: 'Бот для пошуку вакансій', language: 'uk' }), false);
  assert.equal(isProposableService({ text: 'Job board and resume help', language: 'en' }), true);
  assert.equal(isProposableService({ text: 'Подготовка к собеседованиям', language: 'ru' }), true);
  assert.equal(isProposableService({ text: 'Курсы для QA', language: 'ru' }), false);
});

test('isProposableEntry checks an existing registry row by name, snippets and language', () => {
  const course = {
    name: 'course.fast.ai',
    language: 'ru',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'бесплатные курсы' }],
  };
  assert.equal(isProposableEntry(course), false);
  assert.equal(isProposableEntry({
    name: 'jobs.example',
    language: 'en',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Job board and resume help' }],
  }), true);
  assert.equal(isProposableEntry({
    name: 'boards.example',
    language: 'ru',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Доска вакансий' }],
  }), true);
  assert.equal(isProposableEntry({
    name: 'robota.example',
    language: 'ru',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Пошук вакансій та роботи в Україні' }],
  }), false);
  assert.equal(isProposableEntry({ ...course, language: 'uk' }), false);
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `npx -y node@22 --test tests/services-signals.test.mjs`
Expected: FAIL при импорте — модуль не экспортирует `detectServiceLanguage`.

- [ ] **Step 3: Implement the four functions in `scripts/services-signals.mjs`**

Добавить константы и экспортируемые функции:

```js
const UKRAINIAN_RE = /[іїєґІЇЄҐ]/;
const EDUCATION_RE = /(?<![\p{L}])(?:курс\p{L}*|course\p{L}*|обучени\p{L}*|изучени\p{L}*|навчан\p{L}*|вивчен\p{L}*|educat\p{L}*|академ\p{L}*|academ\p{L}*|school\p{L}*|школ\p{L}*|университет\p{L}*|university|колледж\p{L}*|college|урок\p{L}*|lesson\p{L}*|tutorial\p{L}*|тренинг\p{L}*|вебинар\p{L}*|лекци\p{L}*|учебн\p{L}*|dictionary|словар\p{L}*|nederlands\p{L}*|leren|learn(?:ing)?[-_ ]?english|english[-_ ]?grammar)(?![\p{L}])/iu;
const LANGUAGE_LEARNING_RE = /(?<![\p{L}])(?:изуча\p{L}*|выуч\p{L}*|уч\p{L}*|прокач\p{L}*|подтян\p{L}*|навчан\p{L}*|вивчен\p{L}*|learn(?:ing)?|study(?:ing)?)\s+(?:\p{L}+\s+){0,2}(?:английск\p{L}*|англійськ\p{L}*|english|немецк\p{L}*|deutsch|german|spanish|испанск\p{L}*|французск\p{L}*|français|french|nederlands|dutch)/iu;
const KEEP_EDUCATION_RE = /собеседован\p{L}*|интервью|(?<![\p{L}])interview(?:s|ing)?(?![\p{L}])|(?:карьерн\p{L}*|career)\s+(?:обучени\p{L}*|образован\p{L}*|развити\p{L}*|рост\p{L}*|education|development|growth|coaching|mentoring)/iu;
const MACHINE_LEARNING_RE = /машинн\p{L}*\s+обучени\p{L}*|machine\s+learning/giu;

export function detectServiceLanguage(text) {
  const source = String(text ?? '');
  if (UKRAINIAN_RE.test(source)) return 'uk';
  const withoutUrls = source
    .replace(/https?:\/\/\S+/giu, ' ')
    .replace(/(?:t\.me|telegram\.me)\/\S+/giu, ' ')
    .replace(/@[A-Za-z][A-Za-z0-9_]{3,31}/g, ' ');
  const cyrillic = withoutUrls.match(/[\u0400-\u04FF]/g)?.length ?? 0;
  const latin = withoutUrls.match(/[A-Za-z]/g)?.length ?? 0;
  if (cyrillic === 0 && latin >= 4) return 'en';
  return 'ru';
}

export function isEducationalExcluded(text) {
  const source = String(text ?? '');
  if (KEEP_EDUCATION_RE.test(source)) return false;
  const withoutMl = source.replace(MACHINE_LEARNING_RE, ' ');
  return EDUCATION_RE.test(withoutMl) || LANGUAGE_LEARNING_RE.test(withoutMl);
}

export function isProposableService({ text = '', language = '' } = {}) {
  if (language === 'uk') return false;
  return !isEducationalExcluded(text);
}

export function isProposableEntry(service) {
  const text = [
    service?.name ?? '',
    ...(service?.sources ?? []).map((source) => source?.snippet ?? ''),
  ].join(' ');
  // Old rows were stored with language: "ru" even when their text is Ukrainian,
  // and data/services.json is not rewritten. Trust only an explicit "uk";
  // otherwise re-check the language from the name and snippets.
  const language = service?.language === 'uk' ? 'uk' : detectServiceLanguage(text);
  return isProposableService({ text, language });
}
```

`isEducationalExcluded` сначала проверяет исключение (собеседования/карьерное обучение),
затем вырезает фразы про машинное обучение и только потом ищет образовательные слова.
`detectServiceLanguage` считает буквы после удаления URL и `@handle`.

- [ ] **Step 4: Run it and verify it passes**

Run: `npx -y node@22 --test tests/services-signals.test.mjs`
Expected: PASS (все тесты файла зелёные).

- [ ] **Step 5: Commit**

```bash
git add scripts/services-signals.mjs tests/services-signals.test.mjs
git commit -m "feat(#5): add service language and education rules"
```

---

### Task 2: Встроить фильтр в майнинг и выборку

**Files:**
- Modify: `scripts/services-signals.mjs` (`upsert`, `addUrl`, `addBot` в `extractCandidates`)
- Modify: `scripts/find-services.mjs` (импорт в строке 6, `mergeCandidates` около строки 141,
  фильтр `--sample` около строки 271)
- Test: `tests/services-signals.test.mjs`, `tests/find-services.test.mjs`

**Interfaces:**
- Consumes: `detectServiceLanguage`, `isProposableService`, `isProposableEntry` из Task 1.
- Produces: кандидат теперь имеет `language: 'ru' | 'en' | 'uk'`; `extractCandidates` не
  возвращает непроходимых кандидатов; новая запись реестра получает
  `candidate.language ?? 'ru'`; `--sample` пропускает строки, для которых
  `isProposableEntry(s) === false`.

- [ ] **Step 1: Write the failing tests**

В `tests/services-signals.test.mjs` добавить:

```js
test('extractCandidates drops ukrainian and education candidates but keeps interview prep', () => {
  const candidates = extractCandidates({
    channel: 'x',
    description: [
      'Курсы для QA: https://courses.test',
      'Английский: @learnenglish_bot',
      'Пошук вакансій: https://robota.ua',
      'Подготовка к собеседованиям: https://interview-prep.example',
    ].join('\n'),
    posts: [],
  });
  assert.deepEqual(candidates.map((c) => c.url), ['https://interview-prep.example']);
  assert.equal(candidates[0].language, 'ru');
});

test('extractCandidates stores en for an english on-topic service', () => {
  const candidates = extractCandidates({
    channel: 'cryptojobslist',
    description: 'Largest Web3 Job & Talent Community ✨ @CryptoJobsListBot ← chat with our AI bot about jobs and your resume',
    posts: [],
  });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].url, 'https://t.me/CryptoJobsListBot');
  assert.equal(candidates[0].language, 'en');
});
```

В `tests/find-services.test.mjs` добавить три теста:

```js
test('mergeCandidates stores the detected candidate language', () => {
  const { registry } = mergeCandidates(base(), [
    candidate({ key: 'web:boards.test', url: 'https://boards.test', language: 'en' }),
    candidate({ key: 'web:local.test', url: 'https://local.test' }),
  ]);
  assert.equal(registry.services.find((s) => s.id === 'boards-test').language, 'en');
  assert.equal(registry.services.find((s) => s.id === 'local-test').language, 'ru');
});

test('--sample hides education and ukrainian rows already in the registry', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'find-services-sample-'));
  const channels = join(dir, 'raw.json');
  await writeFile(channels, '{}');
  const registry = join(dir, 'services.json');
  const data = base();
  data.services.push(
    {
      id: 'course-fast-ai', name: 'course.fast.ai', kind: 'website', url: 'https://course.fast.ai',
      category: 'other', what: '', price: '', language: 'ru',
      sources: [{ channel: 'x', foundIn: 'bio', snippet: 'бесплатные курсы' }],
      checked: '', autoChecked: '', status: 'candidate', statusReason: null,
    },
    {
      id: 'uk-bot', name: '@uk_bot', kind: 'bot', url: 'https://t.me/uk_bot',
      category: 'other', what: '', price: '', language: 'uk',
      sources: [{ channel: 'x', foundIn: 'bio', snippet: 'пошук роботи' }],
      checked: '', autoChecked: '', status: 'candidate', statusReason: null,
    },
    {
      id: 'stale-uk', name: 'robota.example', kind: 'website', url: 'https://robota.example',
      category: 'boards', what: '', price: '', language: 'ru',
      sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Пошук вакансій та роботи в Україні' }],
      checked: '', autoChecked: '', status: 'candidate', statusReason: null,
    },
    {
      id: 'boards-ok', name: 'boards.test', kind: 'website', url: 'https://boards.test',
      category: 'boards', what: '', price: '', language: 'ru',
      sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Доска вакансий' }],
      checked: '', autoChecked: '', status: 'candidate', statusReason: null,
    },
  );
  await writeFile(registry, JSON.stringify(data, null, 2));
  await mkdir(join(dir, 'results'), { recursive: true });
  const out = join(dir, 'sample.md');
  const script = new URL('../scripts/find-services.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  execFileSync(process.execPath, [script, '--channels', channels, '--results', join(dir, 'results'), '--registry', registry, '--sample', '10', '--out', out], { stdio: 'pipe' });
  const table = await readFile(out, 'utf8');
  assert.match(table, /\| boards-ok \|/);
  assert.doesNotMatch(table, /course-fast-ai/);
  assert.doesNotMatch(table, /uk-bot/);
  assert.doesNotMatch(table, /stale-uk/);
});

test('mining drops courses and ukrainian services but keeps interview prep', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'find-services-filter-'));
  const channels = join(dir, 'raw.json');
  await writeFile(channels, JSON.stringify({
    'https://t.me/bigtechjobs': {
      ok: true,
      title: 'Jobs',
      description: [
        'Курсы для QA: https://courses.test',
        'Пошук вакансій: https://robota.ua',
        'Подготовка к собеседованиям: https://interview-prep.example',
      ].join('\n'),
    },
  }));
  const registry = join(dir, 'services.json');
  await writeFile(registry, JSON.stringify(base(), null, 2));
  await mkdir(join(dir, 'results'), { recursive: true });
  const script = new URL('../scripts/find-services.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  execFileSync(process.execPath, [script, '--channels', channels, '--results', join(dir, 'results'), '--registry', registry], { stdio: 'pipe' });
  const written = JSON.parse(await readFile(registry, 'utf8'));
  const urls = written.services.map((s) => s.url);
  assert.ok(urls.includes('https://interview-prep.example'));
  assert.ok(!urls.includes('https://courses.test'));
  assert.ok(!urls.includes('https://robota.ua'));
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `npx -y node@22 --test tests/services-signals.test.mjs tests/find-services.test.mjs`
Expected: FAIL — новые тесты падают: `extractCandidates` не фильтрует и не пишет `language`,
`mergeCandidates` пишет `ru`, выборка показывает образовательные строки.

- [ ] **Step 3: Implement the wiring**

`scripts/services-signals.mjs`, внутри `extractCandidates`:

1. В `upsert({ key, kind, url, name, category, language, source })` сохранять `language` в
   новом объекте записи рядом с `category`.
2. В `addUrl`, после `const snippet = snippetAround(text, clean);`:
   - `const candidateText = \`${parsed.hostname} ${snippet}\`;`
   - `const language = detectServiceLanguage(candidateText);`
   - `if (!isProposableService({ text: candidateText, language })) return;`
   - передать `language` в `upsert`.
3. В `addBot`: один раз вычислить `const snippet = snippetAround(text, \`@${canonical}\`);`,
   затем `const candidateText = \`${canonical} ${snippet}\`;`,
   `const language = detectServiceLanguage(candidateText);`,
   `if (!isProposableService({ text: candidateText, language })) return;`, передать
   `language` и `snippet` в `upsert`.

`scripts/find-services.mjs`:

1. В импорте из `./services-signals.mjs` (строка 6) добавить `isProposableEntry`.
2. В `mergeCandidates` для новой записи заменить `language: 'ru'` на
   `language: candidate.language ?? 'ru'`.
3. В `main`, при формировании `rows` для `--sample`, заменить
   `result.services.filter((s) => s.status === 'candidate').slice(0, args.sample)` на
   `result.services.filter((s) => s.status === 'candidate' && isProposableEntry(s)).slice(0, args.sample)`.

- [ ] **Step 4: Run it and verify it passes**

Run: `npx -y node@22 --test tests/services-signals.test.mjs tests/find-services.test.mjs`
Expected: PASS (все тесты обоих файлов зелёные; существующий тест
`extractCandidates finds a website and a bot in a bio` тоже проходит).

- [ ] **Step 5: Commit**

```bash
git add scripts/services-signals.mjs scripts/find-services.mjs tests/services-signals.test.mjs tests/find-services.test.mjs
git commit -m "feat(#5): filter services by language and education"
```

---

### Task 3: Документация правил

**Files:**
- Modify: `docs/manuals/services-directory.ru.md`
- Modify: `README.md`
- Modify: `evidence/services-mining.md`
- Test: `tests/services-docs.test.mjs`

**Interfaces:**
- Consumes: имена функций из Task 1 (`detectServiceLanguage`, `isEducationalExcluded`,
  `isProposableService`) и поведение из Task 2.

- [ ] **Step 1: Add failing documentation tests**

В `tests/services-docs.test.mjs` добавить:

```js
test('the services manual documents the language and education filters', async () => {
  const doc = await read('docs/manuals/services-directory.ru.md');
  for (const needle of [
    'detectServiceLanguage', 'isEducationalExcluded', 'isProposableService',
    'language', '`uk`', 'собеседован',
  ]) assert.ok(doc.includes(needle), needle);
});

test('README states the language and education filters', async () => {
  const readme = await read('README.md');
  assert.match(readme, /Украинские сервисы, курсы/);
  assert.match(readme, /подготовка к собеседованиям/);
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `npx -y node@22 --test tests/services-docs.test.mjs`
Expected: FAIL — в документации ещё нет новых строк.

- [ ] **Step 3: Update the three documents**

В `docs/manuals/services-directory.ru.md` заменить два пункта в разделе «Что попадает в список,
а что нет» (строки 24–26) на:

```md
- сервисы на украинском языке: русский и английский допустимы, если сервис по теме, украинский —
  нет (решение пользователя 2026-12-13). Язык определяется по описанию или фрагменту карточки
  (`detectServiceLanguage` в `scripts/services-signals.mjs`) и хранится в поле `language`:
  `ru`, `en` или `uk`. Кандидаты с `uk` не добавляются и не попадают в выборку;
- обучение языкам и образовательные платформы: курсы, школы, академии, уроки, изучение
  иностранных языков исключаются по ключевым словам до выборки (`isEducationalExcluded`,
  `isProposableService` в `scripts/services-signals.mjs`). Исключение — подготовка к
  собеседованиям и карьерное обучение: они остаются;
```

В разделе «Однократное одобрение» (шаг 3, строки 214–215) заменить на:

```md
3. `node scripts/find-services.mjs --sample 40 --out evidence/services-sample.md` — выборка для
   разбора. В неё не попадают кандидаты с `language: "uk"` и образовательные сервисы по
   правилам из раздела «Что попадает в список, а что нет».
```

В `README.md` заменить абзац про `SERVICES.md` (строки 820–824) на:

```md
`SERVICES.md` — такой же отдельный справочник, но про сервисы: сайты и Telegram-боты, которые
помогают искать работу и откликаться. Он собирается из `data/services.json`. Найти новых
кандидатов — `node scripts/find-services.mjs`, проверить живость — `node scripts/check-services.mjs`,
правила и команды — `docs/manuals/services-directory.ru.md`. Украинские сервисы, курсы и
образовательные платформы отсеиваются до выборки; английские сервисы по теме остаются, как и
подготовка к собеседованиям. В `channels.json` сервисы не добавляются: это площадки, а не
источники вакансий.
```

В `evidence/services-mining.md` после пункта 5 в «Что изменилось после разбора» добавить:

```md
6. **Язык и образование отсеиваются правилами.** `detectServiceLanguage` определяет язык
   карточки (`ru`, `en`, `uk`) и пишет его в `language`; кандидаты с `uk` не добавляются и не
   показываются в выборке. `isEducationalExcluded` и `isProposableService` отбрасывают курсы,
   школы, академии и изучение языков, но оставляют подготовку к собеседованиям и карьерное
   обучение. Правила закреплены тестами в `tests/services-signals.test.mjs` и
   `tests/find-services.test.mjs`.
```

И в «Ограничениях» заменить конец пункта про «Полезно» (строки 54–55) на:

```md
- «Полезно» — субъективное решение: английский сервис принят, украинский отклонён, обучение
  языкам отклонено. Эти правила записаны в `docs/manuals/services-directory.ru.md` и применяются
  автоматически в `scripts/services-signals.mjs`.
```

- [ ] **Step 4: Run it and verify it passes**

Run: `npx -y node@22 --test tests/services-docs.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add docs/manuals/services-directory.ru.md README.md evidence/services-mining.md tests/services-docs.test.mjs
git commit -m "docs(#5): document language and education filters"
```

---

## Handoff

- **Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\5-language-education-filter`
- **Branch:** `feat/5-language-education-filter` (создана от `main` `7e206e9`)
- **Issue / PR:** GitHub issue #5 (BL-14); PR ещё не открыт. Открыть после всех задач с
  заголовком `feat(#5): add language and education filters to services` и телом
  `Closes #5` (разделы Summary / Why / Changes / Tests). После открытия PR добавить номер
  PR в строку `| BL-14 | [#5](...) | — |` в `docs/issues.md` (в той же ветке, коммит
  `docs(#5): link issue 5 to the PR`).
- **Already done:** спецификация и этот план закоммичены в ветке (посмотри
  `git -C <worktree> log --oneline -3`); реализация ещё не начата.
- **Start with:** Task 1. Перед стартом проверить
  `git -C <worktree> status --short` (должно быть чисто) и `git log --oneline -3`; если
  `main` ушёл вперёд — `git -C <worktree> rebase origin/main`.
- **Commands (inside the worktree):**
  - `npx -y node@22 scripts/run-tests.mjs` — ожидается `# fail 0`; после всех задач
    `# tests 345`, `# pass 345` (335 базовых + 10 новых).
  - `npm run verify` — ожидается `verify: OK`.
  - `npm run verify:services` — ожидается
    `verify:services: OK (16 verified, 246 candidates, 34 rejected)`.
  - `node scripts/check-pr.mjs --title "feat(#5): add language and education filters to services" --branch "feat/5-language-education-filter" --body "Closes #5"` — перед открытием PR.
- **Human approval:** открытых решений нет; все решения в таблице подтверждены 2026-12-15.
  Деструктивных изменений данных нет.
- **Finish:** все три задачи закоммичены, проверки зелёные, PR с `Closes #5` открыт, CI
  (`test` и `pr-lint`) зелёный, squash-merge в `main`, затем удалить worktree и ветку и
  проверить чистый `git status` на `main`.
- **Files touched:** `scripts/services-signals.mjs`, `scripts/find-services.mjs`,
  `tests/services-signals.test.mjs`, `tests/find-services.test.mjs`,
  `tests/services-docs.test.mjs`, `docs/manuals/services-directory.ru.md`, `README.md`,
  `evidence/services-mining.md`, `docs/issues.md` (после PR).
