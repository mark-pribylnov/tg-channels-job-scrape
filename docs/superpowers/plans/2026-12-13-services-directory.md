# Каталог сервисов (BL-7) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Собрать `SERVICES.md` — справочник сервисов для поиска работы (сайты и Telegram-боты) — из кандидатов, найденных в описаниях каналов и скачанных постах, с человеческим подтверждением и машинным реестром `data/services.json`.

**Architecture:** Чистый модуль правил (`scripts/services-signals.mjs`) находит сайты и боты и объясняет, откуда они взяты; `scripts/find-services.mjs` дописывает кандидатов в реестр, не трогая решения человека; `scripts/enrich-services.mjs` один раз скачивает публичную страницу; `scripts/services-registry.mjs` проверяет реестр и детерминированно рисует `SERVICES.md`; `verify-services` не даёт закоммитить расхождение файла и реестра.

**Tech Stack:** Node.js 23, ESM, встроенный `node:test` + `node:assert/strict`, `fetch` (без новых зависимостей). Windows/PowerShell для команд.

**Spec:** `docs/superpowers/specs/2026-12-13-services-directory-design.md`

**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\bl7-services-directory`
**Branch:** `feature/bl7-services-directory`

## Status and Decisions

| Decision | Status | Gate / owner |
|---|---|---|
| Гибрид: авто-поиск кандидатов, ручное подтверждение, `SERVICES.md` из реестра | confirmed | — |
| «Полезное» = фиксированные категории; остальное в `other` и только с человеческим «да» | confirmed 2026-12-13 | человеческое «да» = `status: verified` |
| Неподтверждённые кандидаты не попадают в `SERVICES.md` | confirmed 2026-12-13 | — |
| Закрепы: описания и посты сейчас, закреп вручную как `pinned (manual)` | confirmed 2026-12-13 | BL-2 позже |
| Скрипт не решает, жив ли сервис: `checked` ставит человек, скрипт предупреждает после 90 дней | confirmed 2026-12-13 | — |
| Стартовые записи из BL-1/BL-5 и находки пользователя — сразу `verified` | proposed | пользователь может отклонить строку правкой |
| `digitalcv` остаётся в BL-5, не в этом реестре | proposed | пользователь может добавить |
| Точность измерена на ручной выборке | open | Task 8: пользователь размечает выборку |

## Global Constraints

- Никаких новых зависимостей: только `node:` модули и глобальный `fetch`.
- `start.mjs <канал>` и `--list` вывод `.md` не меняется; нового флага в `usage()` нет.
- `results/` и `.cache/` остаются в `.gitignore`; `data/` и `SERVICES.md` коммитятся.
- Правила и пороги — только в `scripts/services-signals.mjs`; ни один другой файл не
  повторяет регулярки.
- `data/services.json` детерминирован: сортировка по `id`, без дат, кроме `checked`.
- `SERVICES.md` детерминирован: одинаковый реестр даёт байт-в-байт тот же файл.
- `npm test` и `npm run verify` зелёные после каждой задачи; в конце ещё
  `npm run verify:services`.
- Документация — по-русски, в голосе README; новые ошибки — строка в
  `README.md` §9 только если они видны пользователю из CLI.
- Параллельно работают BL-5 и BL-6: правки `README.md`, `evidence/README.md`,
  `BACKLOG.md`, `docs/DONE.md` держать минимальными и мержить `main` до финиша.

## Review Focus

1. **Повторный запуск майнинга не должен затирать решения человека** — `verified`,
   `checked`, `what`, `name`, `category` и `rejected` остаются как были. Тест: Task 4.
2. **Сокращённая ссылка (`clck.ru`) не должна создавать второй сервис** рядом с настоящим
   доменом и не должна тянуться в реестр. Тест: Task 1.
3. **Своя ссылка канала, ссылка на вакансию hh.ru и соцпрофиль — не сервис.** Тест: Task 1.
4. **Пустые входные данные не ломают прогон** — нет описаний, нет дампов, битый дамп:
   майнинг печатает нули и не трогает реестр. Тест: Task 4.
5. **Бот — полноценная запись без сайта** — валидируется, рисуется и не требует `http`
   домена. Тест: Task 3 и Task 6.

---

### Task 1: Модуль правил — что считать сервисом

**Files:**
- Create: `scripts/services-signals.mjs`
- Create: `tests/services-signals.test.mjs`
- Create: `tests/fixtures/channel-dump.md`

**Interfaces:**
- Produces:
  - `SERVICE_PHRASES: RegExp`
  - `EXCLUDED_HOSTS: string[]`
  - `normalizeServiceUrl(raw: string): string | null`
  - `isExcludedServiceUrl(url: string): boolean`
  - `botHandle(value: string): string | null` — первый `@…bot` или `t.me/<…bot>`
  - `serviceKey({ kind: 'website'|'bot', url: string }): string` — `web:<host><path>` или `bot:<handle>`
  - `slugifyServiceId(key: string): string` — `^[a-z0-9][a-z0-9-]*$`
  - `guessCategory(text: string, kind?: 'website'|'bot'): string`
  - `snippetAround(text: string, needle: string, max?: number): string` — ≤ 200 символов
  - `extractCandidates({ channel, description, posts }): Candidate[]`
    where `Candidate = { key, kind, url, name, category, sources: [{ channel, foundIn, snippet }] }`
  - `parseResultDump(markdown: string): { channel, posts: [{ id, links, text }] }`

- [ ] **Step 1: Write the failing tests**

`tests/services-signals.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  normalizeServiceUrl, isExcludedServiceUrl, serviceKey, slugifyServiceId,
  guessCategory, extractCandidates, parseResultDump,
} from '../scripts/services-signals.mjs';

test('normalizeServiceUrl strips www, query, hash and a trailing slash', () => {
  assert.equal(
    normalizeServiceUrl('https://WWW.H.Careers/for-business/?utm=1#x'),
    'https://h.careers/for-business',
  );
  assert.equal(normalizeServiceUrl('https://youngjunior.ru/'), 'https://youngjunior.ru');
  assert.equal(normalizeServiceUrl('tg://resolve?domain=x'), null);
  assert.equal(normalizeServiceUrl('mailto:a@b.c'), null);
});

test('excluded hosts are short links, hh vacancies, socials and telegram', () => {
  for (const url of [
    'https://clck.ru/3XFKmo', 'https://hh.ru/vacancy/123',
    'https://vk.com/x', 'https://t.me/bigtechjobs', 'https://u.habr.com/3epVc',
  ]) assert.equal(isExcludedServiceUrl(url), true, url);
  assert.equal(isExcludedServiceUrl('https://h.careers/'), false);
});

test('serviceKey and slugifyServiceId are stable for websites and bots', () => {
  assert.equal(serviceKey({ kind: 'website', url: 'https://h.careers/for-business' }), 'web:h.careers/for-business');
  assert.equal(slugifyServiceId('web:h.careers'), 'h-careers');
  assert.equal(slugifyServiceId('web:youngjunior.ru'), 'youngjunior-ru');
  assert.equal(serviceKey({ kind: 'bot', url: 'https://t.me/h4companies_bot' }), 'bot:h4companies_bot');
  assert.equal(slugifyServiceId('bot:h4companies_bot'), 'bot-h4companies-bot');
});

test('extractCandidates finds a website and a bot in a bio', () => {
  const candidates = extractCandidates({
    channel: 'hcareers_jobs',
    description: 'Подборка вакансий для продактов и проджект-менеджеров — https://h.careers . Размещение: https://h.careers/for-business . Бот: @h4companies_bot . Короткая: https://clck.ru/3GMYg6',
    posts: [],
  });
  assert.deepEqual(candidates.map((c) => c.url).sort(), [
    'https://h.careers', 'https://h.careers/for-business', 'https://t.me/h4companies_bot',
  ]);
  assert.equal(candidates[0].sources[0].channel, 'hcareers_jobs');
  assert.equal(candidates[0].sources[0].foundIn, 'bio');
});

test('a post URL needs a service phrase; a bot handle does not', () => {
  const plain = extractCandidates({
    channel: 'x', description: '', posts: [{ id: 7, text: 'Свежая подборка', links: ['https://example.com/a'] }],
  });
  assert.deepEqual(plain, []);
  const phrase = extractCandidates({
    channel: 'x', description: '', posts: [{ id: 7, text: 'Наша платформа: https://example.com/a', links: ['https://example.com/a'] }],
  });
  assert.equal(phrase.length, 1);
  assert.equal(phrase[0].sources[0].foundIn, 'post #7');
  const bot = extractCandidates({
    channel: 'x', description: '', posts: [{ id: 8, text: 'Отклики: @refer_me_it_bot', links: [] }],
  });
  assert.equal(bot[0].url, 'https://t.me/refer_me_it_bot');
});

test('one service keeps two sources and the channel own link is skipped', () => {
  const candidates = extractCandidates({
    channel: 'bigtechjobs',
    description: 'Вакансии: https://youngjunior.ru/',
    posts: [{ id: 3, text: 'Платформа: https://youngjunior.ru/', links: ['https://youngjunior.ru/'] }],
  });
  assert.equal(candidates.length, 1);
  assert.deepEqual(candidates[0].sources.map((s) => s.foundIn), ['bio', 'post #3']);
});

test('guessCategory uses fixed keywords', () => {
  assert.equal(guessCategory('Проверка резюме и сопроводительное письмо'), 'resume');
  assert.equal(guessCategory('Зарплаты в IT'), 'salary');
  assert.equal(guessCategory('Размещение вакансий', 'bot'), 'posting');
  assert.equal(guessCategory('Менторинг и карьерные консультации'), 'community');
});

test('parseResultDump reads card ids, links and the full text', async () => {
  const md = await readFile(new URL('./fixtures/channel-dump.md', import.meta.url), 'utf8');
  const dump = parseResultDump(md);
  assert.equal(dump.channel, 'hcareers_jobs');
  assert.deepEqual(dump.posts.map((p) => p.id), [101, 102]);
  assert.deepEqual(dump.posts[0].links, ['https://h.careers', 'https://h.careers/for-business']);
  assert.match(dump.posts[1].text, /Резюме|резюме/);
});
```

`tests/fixtures/channel-dump.md` — two real-shaped cards:

```markdown
# t.me/hcareers_jobs — h.careers

## 1. 2026-12-02 10:00 UTC | #101
- url: https://t.me/hcareers_jobs/101
- просмотры: 1.2K
- медиа: нет
- подсказка.зарплата: не указана
- ссылки: https://h.careers, https://h.careers/for-business

**Текст (дословно):**
~~~~text
Подборка вакансий для продактов: https://h.careers
~~~~

## 2. 2026-12-03 10:00 UTC | #102
- url: https://t.me/hcareers_jobs/102
- медиа: нет
- ссылки: https://sofi-assistant.com/landing/

**Текст (дословно):**
~~~~text
Сервис проверяет резюме: https://sofi-assistant.com/landing/
~~~~
```

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/services-signals.test.mjs`
Expected: FAIL with `Cannot find module .../scripts/services-signals.mjs`.

- [ ] **Step 3: Implement the rule set in `scripts/services-signals.mjs`**

One file, no imports except nothing. Order of categories in `guessCategory`: `resume`,
`salary`, `interview`, `relocation`, `community`, `ai-search`, then `posting` (bots with
«размещ|опублик» first), then `boards`, else `other`. URLs in a bio are always candidates;
a post URL only when `SERVICE_PHRASES` matches the post text; a bot handle is always a
candidate. `snippetAround` returns the line containing the finding, truncated to 200 chars
with `…`; falling back to the first 160 chars of the text.

- [ ] **Step 4: Run and verify it passes**

Run: `node --test tests/services-signals.test.mjs`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/services-signals.mjs tests/services-signals.test.mjs tests/fixtures/channel-dump.md
git commit -m "feat: add service mining rules"
```

---

### Task 2: Захват описания канала без изменения дампа

**Files:**
- Modify: `start.mjs` (`readPage` around line 1077, `scrapeChannel` return, `runSingle` after `writeOutputs`, `runBatch` after `writeMarkdownFile`, the export list)
- Create: `tests/fixtures/preview-bio-no-pin.html`
- Create: `tests/channel-meta.test.mjs`

**Interfaces:**
- Consumes: `toPlainText`, `decodeEntities` (already in `start.mjs`).
- Produces:
  - `parseChannelMeta(html: string): { title: string, description: string }`
  - `saveChannelMeta(outDir: string, channel: string, { title, description }): Promise<void>` —
    merges into `<outDir>/.cache/channels.json` under `https://t.me/<channel>`, keeps an
    earlier non-empty description when the new one is empty.
  - `scrapeChannel(...)` result gains `description: string` (`''` for invites).
  - Both `parseChannelMeta` and `saveChannelMeta` are exported from `start.mjs`.

- [ ] **Step 1: Write the failing tests**

`tests/channel-meta.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseChannelMeta, saveChannelMeta, scrapeChannel } from '../start.mjs';

const fixture = await readFile(new URL('./fixtures/preview-bio-no-pin.html', import.meta.url), 'utf8');

test('parseChannelMeta reads the bio and og:title', () => {
  const meta = parseChannelMeta(fixture);
  assert.equal(meta.title, 'Хабр Карьера');
  assert.match(meta.description, /h\.careers/);
  assert.match(meta.description, /@habrcareer_bot/);
});

test('the public preview has a bio but no pinned marker', () => {
  const meta = parseChannelMeta(fixture);
  assert.ok(meta.description.length > 0);
  assert.doesNotMatch(fixture, /pinned|is_pinned/);
});

test('scrapeChannel returns the channel description', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'scrape-bio-'));
  const result = await scrapeChannel(
    { channel: 'habr_career', limit: 1, all: false, window: null, outDir, delay: 0, fresh: true },
    { fetchPage: async () => fixture },
  );
  assert.match(result.description, /h\.careers/);
  assert.equal(result.posts.length, 1);
});

test('saveChannelMeta merges and keeps an earlier description', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'channel-meta-'));
  await saveChannelMeta(dir, 'a', { title: 'A', description: 'bio a' });
  await saveChannelMeta(dir, 'b', { title: 'B', description: 'bio b' });
  await saveChannelMeta(dir, 'a', { title: 'A', description: '' });
  const saved = JSON.parse(await readFile(join(dir, '.cache', 'channels.json'), 'utf8'));
  assert.deepEqual(Object.keys(saved).sort(), ['https://t.me/a', 'https://t.me/b']);
  assert.equal(saved['https://t.me/a'].description, 'bio a');
});
```

`tests/fixtures/preview-bio-no-pin.html` — a minimal `t.me/s` page:

```html
<!DOCTYPE html><html><head>
<meta property="og:title" content="Хабр Карьера">
</head><body>
<div class="tgme_channel_info">
  <div class="tgme_channel_info_description">Вакансии IT: https://h.careers<br>Бот: @habrcareer_bot</div>
</div>
<div class="tgme_widget_message_wrap js-widget_message_wrap">
  <div class="tgme_widget_message" data-post="habr_career/5">
    <div class="tgme_widget_message_text js-message_text">Ищем разработчика</div>
    <time datetime="2026-12-04T10:00:00+00:00"></time>
  </div>
</div>
</body></html>
```

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/channel-meta.test.mjs`
Expected: FAIL — `parseChannelMeta is not a function`.

- [ ] **Step 3: Implement in `start.mjs`**

`parseChannelMeta` uses the existing `toPlainText` on
`<div class="tgme_channel_info_description">…</div>` and `decodeEntities` on `og:title`.
`readPage` returns `description` in both branches (`''` for invite). `scrapeChannel` keeps
the first non-empty description and returns it. Call `saveChannelMeta` after a successful
`writeOutputs` in `runSingle` and after `writeMarkdownFile` in `runBatch`, only for
`ref.kind !== 'invite'`. `writeOutputs` signature does not change; the `.md` bytes do not
change. Add both helpers to the export block at the end of `start.mjs`.

- [ ] **Step 4: Run and verify it passes**

Run: `node --test tests/channel-meta.test.mjs`
Expected: PASS (4 tests). Then `npm test` → still 199+ passing.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/channel-meta.test.mjs tests/fixtures/preview-bio-no-pin.html
git commit -m "feat: capture the channel bio without changing the dump"
```

---

### Task 3: Реестр, категории и стартовые записи

**Files:**
- Create: `data/services.json`
- Create: `scripts/services-registry.mjs`
- Create: `tests/services-registry.test.mjs`

**Interfaces:**
- Consumes: `serviceKey` from `scripts/services-signals.mjs`.
- Produces:
  - `REGISTRY_PATH: string`
  - `loadRegistry(file?): Promise<object>`
  - `validateRegistry(data: object): string[]` — `[]` means valid; each error names the
    service id and the broken rule.
  - `renderServices(data: object): string` (implemented now, first tested in Task 6)
  - Category ids in this exact order: `boards`, `ai-search`, `resume`, `salary`,
    `interview`, `community`, `relocation`, `posting`, `other`.

- [ ] **Step 1: Write the failing tests**

`tests/services-registry.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRegistry, validateRegistry, REGISTRY_PATH } from '../scripts/services-registry.mjs';

const seed = await loadRegistry();

test('the seed registry is valid with 9 categories and the known services', () => {
  assert.deepEqual(validateRegistry(seed), []);
  assert.equal(seed.categories.length, 9);
  assert.deepEqual(seed.services.map((s) => s.id), [...seed.services.map((s) => s.id)].sort());
  for (const id of ['sofi', 'youngjunior', 'h-careers', 'bot-h4companies-bot', 'bot-it-jobs-resumes-bot', 'solvery']) {
    assert.ok(seed.services.some((s) => s.id === id), id);
  }
});

test('validateRegistry rejects duplicate ids and unknown categories', () => {
  const dup = structuredClone(seed);
  dup.services.push(structuredClone(dup.services[0]));
  assert.match(validateRegistry(dup).join('\n'), /duplicate id/);
  const bad = structuredClone(seed);
  bad.services[0].category = 'nope';
  assert.match(validateRegistry(bad).join('\n'), /unknown category/);
});

test('validateRegistry requires what, sources and checked on verified entries', () => {
  const bad = structuredClone(seed);
  bad.services[0].what = '';
  assert.match(validateRegistry(bad).join('\n'), /what/);
  const noSource = structuredClone(seed);
  noSource.services[0].sources = [];
  assert.match(validateRegistry(noSource).join('\n'), /source/);
  const noDate = structuredClone(seed);
  noDate.services[0].checked = '';
  assert.match(validateRegistry(noDate).join('\n'), /checked/);
});

test('a bot needs a t.me handle and no website', () => {
  const bot = seed.services.find((s) => s.kind === 'bot');
  assert.match(bot.url, /^https:\/\/t\.me\/[A-Za-z][A-Za-z0-9_]{3,31}$/);
  const bad = structuredClone(seed);
  bad.services.find((s) => s.kind === 'bot').url = 'https://example.com';
  assert.match(validateRegistry(bad).join('\n'), /bot url/);
});

test('a price carries the date it was checked', () => {
  const bad = structuredClone(seed);
  bad.services.find((s) => s.id === 'sofi').price = 'от 245 ₽/неделю';
  assert.match(validateRegistry(bad).join('\n'), /price date/);
});

test('rejected, stale and dead need a reason', () => {
  const bad = structuredClone(seed);
  bad.services[0].status = 'dead';
  bad.services[0].statusReason = '';
  assert.match(validateRegistry(bad).join('\n'), /statusReason/);
});

test('REGISTRY_PATH points at data/services.json', () => {
  assert.match(REGISTRY_PATH.replaceAll('\\', '/'), /data\/services\.json$/);
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/services-registry.test.mjs`
Expected: FAIL — `Cannot find module .../data/services.json` or the registry module.

- [ ] **Step 3: Write `data/services.json`**

Nine categories in the order above; nine `verified` seed entries:

| id | name | kind | url | category | source |
|---|---|---|---|---|---|
| `sofi` | Софи | website | `https://sofi-assistant.com/landing/` | `ai-search` | `chat (manual)` |
| `youngjunior` | Young Junior | website | `https://youngjunior.ru/` | `boards` | `@bigtechjobs` bio |
| `h-careers` | h.careers | website | `https://h.careers/` | `boards` | `@hcareers_jobs` bio |
| `budu-jobs` | budu.jobs | website | `https://budu.jobs/` | `boards` | `@budujobs` bio |
| `bot-h4companies-bot` | @h4companies_bot | bot | `https://t.me/h4companies_bot` | `posting` | `@hcareers_jobs` bio |
| `bot-habrcareer-bot` | @habrcareer_bot | bot | `https://t.me/habrcareer_bot` | `posting` | `@habr_career` bio |
| `bot-refer-me-it-bot` | @refer_me_it_bot | bot | `https://t.me/refer_me_it_bot` | `community` | `@refer_me_it` bio |
| `bot-it-jobs-resumes-bot` | @it_jobs_resumes_bot | bot | `https://t.me/it_jobs_resumes_bot` | `resume` | `file (manual)`, `POST-CV-HERE.md` |
| `solvery` | Solvery | website | `https://solvery.io/` | `community` | `@Solvery` bio |

Facts for `what`/`price` come from the BL-7 item and the cached bios:
- Sofi: «Ищет вакансии, пишет письмо под каждую, откликается, оценивает резюме»;
  price «3 дня бесплатно, затем от 245 ₽/неделю (2026-12-13)» — the dates are part of the
  strings, not a timestamp field.
- Young Junior: «Платформа вакансий и стажировок для начинающих в IT».
- h.careers: «Доска вакансий для продактов и проджект-менеджеров; размещение —
  h.careers/for-business».
- budu.jobs: «Доска вакансий budu.jobs».
- h4companies bot: «Бот для размещения вакансий на h.careers».
- habrcareer bot: «Бот «Хабр Карьеры» для размещения вакансий».
- refer_me_it bot: «Реферальные рекомендации: сотрудники рекомендуют кандидатов».
- it_jobs_resumes bot: «GeekLink: размещение резюме кандидата».
- Solvery: «Менторинг и карьерные консультации для IT-специалистов».
All `checked: "2026-12-13"`, `status: "verified"`, `language: "ru"`, `statusReason: null`,
`snippet` is the cached bio phrase that named the service.

- [ ] **Step 4: Implement `validateRegistry`**

Checks, one error string per violation: `version === 1`; unique category ids; unique
service ids matching `^[a-z0-9][a-z0-9-]*$`; unique normalized URL per kind; `kind` in
`website|bot`; `url` is `https://` (and `https://t.me/<handle>` for a bot); `category` in
the list; `what` ≤ 200 and non-empty for `verified|stale|dead`; `sources` non-empty with
`foundIn` in the allowed set; `checked` matching `^\d{4}-\d{2}-\d{2}$` for
`verified|stale|dead`; `status` in the five values; `statusReason` non-empty for
`rejected|stale|dead`; a non-empty `price` ends with `(YYYY-MM-DD)`.

- [ ] **Step 5: Run and verify it passes**

Run: `node --test tests/services-registry.test.mjs`
Expected: PASS (7 tests).

- [ ] **Step 6: Commit**

```bash
git add data/services.json scripts/services-registry.mjs tests/services-registry.test.mjs
git commit -m "feat: add the services registry with seed entries"
```

---

### Task 4: Майнинг кандидатов из описаний и дампов

**Files:**
- Create: `scripts/find-services.mjs`
- Create: `tests/find-services.test.mjs`

**Interfaces:**
- Consumes: `extractCandidates`, `parseResultDump`, `serviceKey`, `slugifyServiceId` from
  Task 1; `loadRegistry`, `validateRegistry`, `REGISTRY_PATH` from Task 3.
- Produces:
  - `mergeCandidates(registry: object, candidates: Candidate[]): { registry, added: number, updated: number }`
    — pure; never mutates the input; new entry shape:
    `{ id, name, kind, url, category, what: '', price: '', language: 'ru', sources, checked: '', status: 'candidate', statusReason: null }`
  - `parseArgs(argv: string[]): { channels, results, registry, sample, out, dryRun }` with
    defaults `.cache/channels-raw.json`, `results`, `data/services.json`.
  - CLI:
    `node scripts/find-services.mjs [--channels FILE] [--results DIR] [--registry FILE] [--sample N] [--out FILE] [--dry-run]`.
- Behaviour: read the bio cache (`.cache/channels-raw.json`, values with `ok` and a
  description), then `results/.cache/channels.json` (overrides a bio only when non-empty),
  then every `results/**/*.md` except `invite_*`. Merge. Write the registry sorted by `id`
  with 2-space indent and a trailing newline unless `--dry-run`.

- [ ] **Step 1: Write the failing tests**

`tests/find-services.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { mergeCandidates } from '../scripts/find-services.mjs';

const base = () => ({
  version: 1,
  categories: [{ id: 'boards', label: 'Доски' }, { id: 'other', label: 'Другое' }],
  services: [{
    id: 'h-careers', name: 'h.careers', kind: 'website', url: 'https://h.careers/',
    category: 'boards', what: 'Доска', price: '', language: 'ru',
    sources: [{ channel: 'hcareers_jobs', foundIn: 'bio', snippet: 'h.careers' }],
    checked: '2026-12-13', status: 'verified', statusReason: null,
  }],
});
const candidate = (overrides = {}) => ({
  key: 'web:youngjunior.ru', kind: 'website', url: 'https://youngjunior.ru',
  name: 'youngjunior.ru', category: 'boards',
  sources: [{ channel: 'bigtechjobs', foundIn: 'bio', snippet: 'youngjunior.ru' }],
  ...overrides,
});

test('mergeCandidates adds a new candidate and keeps the registry immutable', () => {
  const registry = base();
  const before = structuredClone(registry);
  const { registry: merged, added, updated } = mergeCandidates(registry, [candidate()]);
  assert.deepEqual(registry, before);
  assert.equal(added, 1);
  assert.equal(updated, 0);
  const entry = merged.services.find((s) => s.id === 'youngjunior-ru');
  assert.equal(entry.status, 'candidate');
  assert.equal(entry.checked, '');
  assert.equal(merged.services.map((s) => s.id).join(), 'h-careers,youngjunior-ru');
});

test('mergeCandidates keeps verified status and appends a new source only', () => {
  const { registry, updated } = mergeCandidates(base(), [
    candidate({ key: 'web:h.careers', url: 'https://h.careers', sources: [{ channel: 'habr_career', foundIn: 'post #9', snippet: 'h.careers' }] }),
  ]);
  const entry = registry.services.find((s) => s.id === 'h-careers');
  assert.equal(updated, 1);
  assert.equal(entry.status, 'verified');
  assert.equal(entry.what, 'Доска');
  assert.deepEqual(entry.sources.map((s) => s.channel), ['hcareers_jobs', 'habr_career']);
});

test('mergeCandidates is idempotent and does not resurrect a rejected service', () => {
  const first = mergeCandidates(base(), [candidate()]).registry;
  assert.deepEqual(mergeCandidates(first, [candidate()]).registry, first);
  const rejected = structuredClone(first);
  rejected.services.find((s) => s.id === 'youngjunior-ru').status = 'rejected';
  rejected.services.find((s) => s.id === 'youngjunior-ru').statusReason = 'реклама';
  const again = mergeCandidates(rejected, [candidate()]).registry;
  assert.equal(again.services.find((s) => s.id === 'youngjunior-ru').status, 'rejected');
});

test('the CLI writes the registry and --dry-run does not', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'find-services-'));
  const channels = join(dir, 'raw.json');
  await writeFile(channels, JSON.stringify({
    'https://t.me/bigtechjobs': { ok: true, title: 'Jobs', description: 'Вакансии: https://youngjunior.ru/' },
  }));
  const registry = join(dir, 'services.json');
  await writeFile(registry, JSON.stringify(base(), null, 2));
  await mkdir(join(dir, 'results'), { recursive: true });
  const script = new URL('../scripts/find-services.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  execFileSync(process.execPath, [script, '--channels', channels, '--results', join(dir, 'results'), '--registry', registry], { stdio: 'pipe' });
  const written = JSON.parse(await readFile(registry, 'utf8'));
  assert.ok(written.services.some((s) => s.id === 'youngjunior-ru'));
  execFileSync(process.execPath, [script, '--channels', channels, '--results', join(dir, 'results'), '--registry', registry, '--dry-run'], { stdio: 'pipe' });
  assert.deepEqual(JSON.parse(await readFile(registry, 'utf8')), written);
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/find-services.test.mjs`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `scripts/find-services.mjs`**

Walk `--results` recursively, ignore `.cache`, `invite_*` and files not ending in `.md`.
A broken dump is skipped with a warning, never fatal. Print one summary line:
`каналов: N, кандидатов: M, новых: A, дополнено: U`. `--sample N` prints (or writes to
`--out` as UTF-8) a Markdown table `| id | сервис | тип | категория | источник | фрагмент |`
for the first N `candidate` entries in `id` order. `--registry` may be a missing file:
create the skeleton with the nine categories. If two different keys slugify to the same id,
append `-2`, `-3` (never overwrite an existing entry).

- [ ] **Step 4: Run and verify it passes**

Run: `node --test tests/find-services.test.mjs`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/find-services.mjs tests/find-services.test.mjs
git commit -m "feat: mine service candidates from bios and post dumps"
```

---

### Task 5: Один кэшированный запрос страницы на кандидата

**Files:**
- Create: `scripts/enrich-services.mjs`
- Create: `tests/enrich-services.test.mjs`

**Interfaces:**
- Consumes: `loadRegistry`, `validateRegistry`, `REGISTRY_PATH`.
- Produces:
  - `enrich({ registry, cache = {}, fetchText, limit = 0, force = false }): Promise<{ registry, cache, report }>`
    where `fetchText(url) => Promise<{ status, finalUrl, html }>` and
    `report: [{ url, ok, error }]`.
  - `pageMeta(html: string, url: string): { title, description }` — `og:title` /
    `<title>` and `og:description` / `<meta name="description">`, HTML-entity decoded.
  - CLI: `node scripts/enrich-services.mjs [--registry FILE] [--cache FILE] [--limit N] [--force]`
    with cache `.cache/services-pages.json`.
- Rules: cache key is the entry `url`; a cached ok/error is reused unless `--force`.
  Website and bot both go through the same `fetchText` (the bot URL is its `t.me` card).
  Backfill `name` only when empty and `what` only when empty; ignore the `Telegram: Contact @…`
  heading. A failure is recorded and printed, never thrown. No timestamp is written into
  `data/services.json`.

- [ ] **Step 1: Write the failing tests**

`tests/enrich-services.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { enrich } from '../scripts/enrich-services.mjs';

const registry = () => ({
  version: 1,
  categories: [{ id: 'other', label: 'Другое' }],
  services: [{
    id: 'x', name: '', kind: 'website', url: 'https://x.test/', category: 'other',
    what: '', price: '', language: 'ru',
    sources: [{ channel: 'c', foundIn: 'bio', snippet: 'x.test' }],
    checked: '', status: 'candidate', statusReason: null,
  }],
});

test('a 200 page backfills name and what', async () => {
  const { registry: out, report } = await enrich({
    registry: registry(),
    fetchText: async () => ({
      status: 200,
      finalUrl: 'https://x.test/',
      html: '<title>X Jobs</title><meta name="description" content="Вакансии для дизайнеров">',
    }),
  });
  assert.equal(out.services[0].name, 'X Jobs');
  assert.equal(out.services[0].what, 'Вакансии для дизайнеров');
  assert.deepEqual(report, [{ url: 'https://x.test/', ok: true, error: null }]);
});

test('a 404 is recorded and the run continues', async () => {
  const two = registry();
  two.services.push({ ...structuredClone(two.services[0]), id: 'y', url: 'https://y.test/' });
  const { registry: out, report } = await enrich({
    registry: two,
    fetchText: async (url) => (url.includes('x.test') ? { status: 404, finalUrl: url, html: '' } : { status: 200, finalUrl: url, html: '<title>Y</title>' }),
  });
  assert.equal(out.services.find((s) => s.id === 'y').name, 'Y');
  assert.deepEqual(report.map((r) => r.ok), [false, true]);
});

test('a cached result is not fetched again; --force refetches', async () => {
  let calls = 0;
  const fetchText = async () => { calls++; return { status: 200, finalUrl: 'https://x.test/', html: '<title>X</title>' }; };
  const cache = { 'https://x.test/': { ok: true, status: 200, finalUrl: 'https://x.test/', title: 'Cached', description: 'd' } };
  const first = await enrich({ registry: registry(), cache, fetchText });
  assert.equal(calls, 0);
  assert.equal(first.registry.services[0].name, 'Cached');
  await enrich({ registry: registry(), cache, fetchText, force: true });
  assert.equal(calls, 1);
});

test('an existing what is never overwritten', async () => {
  const reg = registry();
  reg.services[0].what = 'руками написано';
  const { registry: out } = await enrich({
    registry: reg,
    fetchText: async () => ({ status: 200, finalUrl: 'https://x.test/', html: '<title>X</title><meta name="description" content="авто">' }),
  });
  assert.equal(out.services[0].what, 'руками написано');
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/enrich-services.test.mjs`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `scripts/enrich-services.mjs`**

`fetchText` default: `fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'ru,en;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(15000) })`
then `{ status: res.status, finalUrl: res.url, html: await res.text() }`. `--limit` caps the
number of uncached entries; never fetch more than one page per URL. When the registry
changes, write it with `--registry`; otherwise print a summary.

- [ ] **Step 4: Run and verify it passes**

Run: `node --test tests/enrich-services.test.mjs`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/enrich-services.mjs tests/enrich-services.test.mjs
git commit -m "feat: enrich service candidates with one cached page fetch"
```

---

### Task 6: `SERVICES.md` и проверка реестра

**Files:**
- Create: `scripts/build-services.mjs`
- Create: `scripts/verify-services.mjs`
- Create: `SERVICES.md` (generated by the build)
- Modify: `package.json` (add `"verify:services": "node scripts/verify-services.mjs"`)
- Modify: `tests/services-registry.test.mjs` (render and CLI tests)

**Interfaces:**
- Consumes: `loadRegistry`, `validateRegistry`, `renderServices`, `REGISTRY_PATH`.
- Produces:
  - `renderServices(data): string` — verified only, categories in registry order, rows
    sorted by `id`; `| [name](url) · сайт/бот | what | sources | checked |`.
  - `node scripts/build-services.mjs [--registry FILE] [--out FILE] [--check]` — `--check`
    exits 1 when the file on disk differs from the rendered text.
  - `npm run verify:services` → prints `verify:services: OK (V verified, C candidates, R rejected)`
    and exits 0; on errors prints them and exits 1; also fails when `SERVICES.md` is stale.

- [ ] **Step 1: Write the failing tests**

Append to `tests/services-registry.test.mjs`:

```js
import { renderServices } from '../scripts/services-registry.mjs';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

test('renderServices is deterministic and shows verified entries only', () => {
  const data = structuredClone(seed);
  data.services.push({
    id: 'zz-candidate', name: 'Кандидат', kind: 'website', url: 'https://zz.test/',
    category: 'other', what: '', price: '', language: 'ru',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'zz.test' }],
    checked: '', status: 'candidate', statusReason: null,
  });
  const text = renderServices(data);
  assert.equal(renderServices(data), text);
  assert.doesNotMatch(text, /Кандидат/);
  assert.match(text, /h\.careers/);
  assert.match(text, /@h4companies_bot/);
  assert.match(text, /Доски и агрегаторы вакансий/);
  assert.doesNotMatch(text, /\d{4}-\d{2}-\d{2}T/); // no timestamps
});

test('stale and dead services are listed with a reason, never removed', () => {
  const data = structuredClone(seed);
  const dead = data.services.find((s) => s.id === 'sofi');
  dead.status = 'dead';
  dead.statusReason = 'домен не открывается';
  const text = renderServices(data);
  assert.match(text, /Устаревшие и закрытые/);
  assert.match(text, /домен не открывается/);
});

test('build --check fails when SERVICES.md is stale and passes when fresh', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'build-services-'));
  const out = join(dir, 'SERVICES.md');
  const script = new URL('../scripts/build-services.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  await writeFile(out, 'старый файл\n');
  assert.throws(() => execFileSync(process.execPath, [script, '--out', out, '--check'], { stdio: 'pipe' }));
  execFileSync(process.execPath, [script, '--out', out], { stdio: 'pipe' });
  assert.equal(await readFile(out, 'utf8'), renderServices(seed));
  execFileSync(process.execPath, [script, '--out', out, '--check'], { stdio: 'pipe' });
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/services-registry.test.mjs`
Expected: FAIL — `renderServices is not a function` or the script is missing.

- [ ] **Step 3: Implement the renderer and the two scripts**

`renderServices` writes this structure, with no dates other than `checked`:

```markdown
# Сервисы для поиска работы

Здесь собраны сервисы, которые помогают искать работу и откликаться: сайты и Telegram-боты.
Вакансии и каналы живут в `channels.json`; это отдельный справочник.

- «сайт» открывается в браузере, «бот» — ссылка ведёт в Telegram.
- «Проверено» — дата, когда человек последний раз открыл сервис и подтвердил, что он работает.
  Скрипт не решает, жив ли сервис.
- Список пополняется вручную: кандидаты лежат в `data/services.json` и появляются здесь
  только после подтверждения.

## Как добавить

1. `node scripts/find-services.mjs` — найти кандидатов в описаниях каналов и постах.
2. `node scripts/enrich-services.mjs` — подтянуть название и описание со страницы.
3. Открыть ссылку, вписать `what`, `checked` и `status: "verified"` в `data/services.json`.
4. `node scripts/build-services.mjs` — пересобрать этот файл.

Закреплённые сообщения в публичном превью Telegram не помечены, поэтому сервис из закрепа
добавляется вручную с `foundIn: "pinned (manual)"`.

## <label категории>

| Сервис | Что делает | Источник | Проверено |
|---|---|---|---|
| [h.careers](https://h.careers/) · сайт | Доска вакансий… | @hcareers_jobs, bio | 2026-12-13 |

## Устаревшие и закрытые

| Сервис | Статус | Причина | Проверено |
|---|---|---|---|
| [Софи](https://sofi-assistant.com/landing/) · сайт | закрыт | домен не открывается | 2026-12-13 |
```

Source cell: `@channel, bio` / `@channel, пост #123` / `вручную, чат` / `вручную, файл`;
several joined with `; `. Omit an empty category section and the closed section when empty.
Footer: `Машинный список: [data/services.json](data/services.json).`

`verify-services.mjs`: validate, then compare `readFile(SERVICES.md)` with
`renderServices(data)`; print all errors and `SERVICES.md устарел: запусти node scripts/build-services.mjs`.
On success print the counts line. Also print (not fail) `старше 90 дней: N — перепроверить`
when `checked` is older than 90 days.

- [ ] **Step 4: Run, generate and verify**

Run:
```powershell
node --test tests/services-registry.test.mjs
node scripts/build-services.mjs
npm run verify:services
```
Expected: tests PASS; `SERVICES.md` created; `verify:services: OK (9 verified, 0 candidates, 0 rejected)`.
Then `npm test` → all green.

- [ ] **Step 5: Commit**

```bash
git add scripts/build-services.mjs scripts/verify-services.mjs scripts/services-registry.mjs SERVICES.md package.json tests/services-registry.test.mjs
git commit -m "feat: generate SERVICES.md from the verified registry"
```

---

### Task 7: Документация — README, мануал, evidence

**Files:**
- Modify: `README.md` (§10 files table + one-line pointer; no service table)
- Create: `docs/manuals/services-directory.md`
- Modify: `evidence/README.md`
- Create: `tests/services-docs.test.mjs`

**Interfaces:**
- Consumes: file names and commands from Tasks 1–6.
- Produces: the user-facing contract pinned by tests.

- [ ] **Step 1: Write the failing doc tests**

`tests/services-docs.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');

test('README links SERVICES.md and its registry', async () => {
  const readme = await read('README.md');
  assert.match(readme, /\| `SERVICES\.md`/);
  assert.match(readme, /\| `data\/services\.json`/);
  assert.match(readme, /node scripts\/find-services\.mjs/);
  assert.match(readme, /docs\/manuals\/services-directory\.md/);
});

test('the services manual documents rules, commands, the human gate and the pinned gap', async () => {
  const doc = await read('docs/manuals/services-directory.md');
  for (const needle of [
    'scripts/services-signals.mjs', 'node scripts/find-services.mjs',
    'node scripts/enrich-services.mjs', 'node scripts/build-services.mjs',
    'npm run verify:services', 'verified', 'candidate', 'rejected',
    'pinned (manual)', '90', 'checked',
  ]) assert.ok(doc.includes(needle), needle);
});

test('evidence README explains the services proofs', async () => {
  const doc = await read('evidence/README.md');
  assert.match(doc, /services-sample\.json/);
  assert.match(doc, /services-mining\.md/);
  assert.match(doc, /SERVICES\.md/);
});
```

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/services-docs.test.mjs`
Expected: FAIL on the README assertions.

- [ ] **Step 3: Write the docs**

`README.md` §10: add four rows (`SERVICES.md`, `data/services.json`,
`scripts/find-services.mjs`, `scripts/build-services.mjs`) in the existing table style, and
one line after the table:
`Справочник сервисов для поиска работы — \`SERVICES.md\`; правила и порядок пополнения — \`docs/manuals/services-directory.md\`.`
Do not add a service table to README.

`docs/manuals/services-directory.md` (Russian): what gets listed and what does not; the
stable category list; the rule table (signals, exclusions, dedupe, snippet) with a pointer
to `scripts/services-signals.mjs`; the four commands and what each writes; the human gate
(`candidate → verified`, veto → `rejected` with a reason, re-mining keeps verdicts); the
`checked` rule and the 90-day recheck warning (the script cannot tell whether a service is
alive; the human opens the link); the pinned gap and `pinned (manual)`; failure handling
(403/404 recorded, run continues); how to measure precision on a labeled sample.

`evidence/README.md`: two new subsections, `services-sample.json` (mined candidates with
the human labels and the verdict per row) and `services-mining.md` (rule set, sample size,
precision, method limits), plus a row in the «Почему эти файлы нужны вместе» table.

- [ ] **Step 4: Run and verify it passes**

Run: `node --test tests/services-docs.test.mjs` then `npm test`
Expected: PASS; `npm test` still green. Also `npm run verify` → `verify: OK`.

- [ ] **Step 5: Commit**

```bash
git add README.md docs/manuals/services-directory.md evidence/README.md tests/services-docs.test.mjs
git commit -m "docs: document the services directory and how it is filled"
```

---

### Task 8: Реальный прогон и измеренная точность (GATE)

**Files:**
- Create: `evidence/services-sample.json`
- Create: `evidence/services-mining.md`
- Modify: `data/services.json` (verdicts for the answered sample)

**Interfaces:**
- Consumes: the CLIs from Tasks 4–6 and `data/services.json`.
- Produces: the labeled sample and the precision numbers the acceptance criteria require.

- [ ] **Step 1: Give the worktree the git-ignored inputs**

From the repo root (`C:\Users\marug\Documents\MY_FILES\AUTO_JOB_SEARCH`, which holds the
dumps) into the worktree:

```powershell
$main = 'C:\Users\marug\Documents\MY_FILES\AUTO_JOB_SEARCH'
$wt   = 'C:\Users\marug\.local\share\opencode\worktree\9ed0e2\bl7-services-directory'
New-Item -ItemType Directory -Force "$wt\.cache" | Out-Null
Copy-Item "$main\.cache\channels-raw.json" "$wt\.cache\channels-raw.json" -Force
Copy-Item "$main\results" "$wt\results" -Recurse -Force
```

- [ ] **Step 2: Run mining and enrichment**

```powershell
node scripts/find-services.mjs
node scripts/enrich-services.mjs --limit 40
node scripts/find-services.mjs
```
Expected: a non-zero candidate count, second mining run reports `новых: 0`; failures in
enrichment are printed with a reason and the run still exits 0.

- [ ] **Step 3: Produce the review table**

```powershell
node scripts/find-services.mjs --sample 40 --out evidence/services-sample.md
```
Show the table to the user and ask «полезно / нет» for every row.

**STOP — open gate.** Do not write `verified` verdicts, precision numbers or a `Result`
section until the user answers. If the user is unavailable, leave the sample file and end
the session with the table in the handoff.

- [ ] **Step 4: Record the answers**

Write `evidence/services-sample.json`:

```json
{
  "sampledAt": "2026-12-13",
  "source": "node scripts/find-services.mjs --sample 40",
  "rows": [
    { "id": "youngjunior", "url": "https://youngjunior.ru/", "channel": "bigtechjobs",
      "foundIn": "bio", "snippet": "…", "label": "useful" }
  ]
}
```

`label` is `useful` or `not-useful`. Then set the approved entries `verified` with
`checked` and a one-line `what`; set `not-useful` entries `rejected` with
`statusReason: "отклонено на разборе выборки"`. Rebuild `SERVICES.md`.

- [ ] **Step 5: Write `evidence/services-mining.md`**

Include: the rule set (link to the module and the manual), the sample size and where it
came from, the useful/not-useful split, precision = useful / answered, the per-source
split (bio vs post) if the sample allows it, the date, and the limitation that the sample
is in-sample (rules were built while looking at the same dumps), so it proves the rules
explain this sample, not that they generalise.

- [ ] **Step 6: Verify and commit**

```powershell
npm test
npm run verify:services
node scripts/build-services.mjs --check
```
Expected: green, `verify:services: OK`, no diff. Commit the evidence, registry and
regenerated `SERVICES.md`.

```bash
git add data/services.json SERVICES.md evidence/services-sample.json evidence/services-sample.md evidence/services-mining.md
git commit -m "test: measure service mining on a labeled sample"
```

---

### Task 9: Закрыть BL-7 и свести всё вместе

**Files:**
- Modify: `BACKLOG.md` (remove the BL-7 item)
- Modify: `docs/DONE.md` (add the item with `**Status:** done` and a `### Result`)
- Modify: `docs/superpowers/specs/2026-12-13-services-directory-design.md` (status → implemented)
- Modify: `docs/superpowers/plans/2026-12-13-services-directory.md` (mark steps as done)

- [ ] **Step 1: Move the item**

Cut the whole BL-7 section from `BACKLOG.md`, paste it into `docs/DONE.md` after BL-4, keep
the `BL-7` id, change `**Status:** open` to `**Status:** done 2026-12-13`, and add a
`### Result` with the real numbers: services in the registry (verified / candidates /
rejected), the measured precision and sample size, which commands exist, the pinned gap,
and the freshness rule. Do not copy stale counts from BL-7's motivation; use the current
numbers.

- [ ] **Step 2: Update the spec and plan status**

Spec header → `**Status:** approved; implemented 2026-12-13 (see BL-7 in docs/DONE.md).`
Tick the plan steps that were completed.

- [ ] **Step 3: Full verification**

```powershell
git merge main
npm test
npm run verify
npm run verify:services
git status --short
```
Expected: `pass` for all tests, `verify: OK`, `verify:services: OK`, clean status after the
commit. If `main` moved, resolve conflicts in `README.md`, `evidence/README.md`,
`BACKLOG.md`, `docs/DONE.md` by keeping both features.

- [ ] **Step 4: Commit**

```bash
git add BACKLOG.md docs/DONE.md docs/superpowers/specs/2026-12-13-services-directory-design.md docs/superpowers/plans/2026-12-13-services-directory.md
git commit -m "docs: close BL-7 in the done log"
```

- [ ] **Step 5: Merge and clean up (after the user accepts)**

```powershell
cd C:\Users\marug\Documents\MY_FILES\AUTO_JOB_SEARCH
git switch main
git merge --ff-only feature/bl7-services-directory
npm test
npm run verify
npm run verify:services
git worktree remove C:\Users\marug\.local\share\opencode\worktree\9ed0e2\bl7-services-directory
git branch -d feature/bl7-services-directory
```

---

## Handoff

- **Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\bl7-services-directory`
  (exists, branch `feature/bl7-services-directory`, based on `main` at `fd4cf77`; `npm ci`
  already run, baseline 195 tests pass, `verify: OK`).
- **Branch:** `feature/bl7-services-directory`.
- **Start with:** Task 1; run `git merge main` first if `main` moved (BL-5/BL-6 are active
  in parallel worktrees and touch the same doc files).
- **Commands:** `node --test tests/<file>.test.mjs` per task; `npm test`;
  `npm run verify`; `npm run verify:services` (exists after Task 6);
  `node scripts/build-services.mjs --check`.
- **Expected output:** `npm test` all pass; `verify: OK`; `verify:services: OK (...)`.
- **Before Task 8:** copy the git-ignored inputs from the main checkout:
  `.cache\channels-raw.json` and `results\` (exact PowerShell in Task 8, Step 1). Without
  them mining sees nothing.
- **Open gates:** Task 8, Step 3 — the user must label the 40-row sample before any
  `verified` verdict or precision number is written. Task 3 seed entries are `verified` as
  described in the spec; the user may veto a row.
- **Files touched:** `start.mjs`, `data/services.json`, `SERVICES.md`, `README.md`,
  `package.json`, `scripts/services-signals.mjs`, `scripts/find-services.mjs`,
  `scripts/enrich-services.mjs`, `scripts/services-registry.mjs`,
  `scripts/build-services.mjs`, `scripts/verify-services.mjs`,
  `docs/manuals/services-directory.md`, `evidence/README.md`,
  `evidence/services-sample.json`, `evidence/services-mining.md`, `BACKLOG.md`,
  `docs/DONE.md`, `tests/services-signals.test.mjs`, `tests/channel-meta.test.mjs`,
  `tests/services-registry.test.mjs`, `tests/find-services.test.mjs`,
  `tests/enrich-services.test.mjs`, `tests/services-docs.test.mjs`,
  `tests/fixtures/channel-dump.md`, `tests/fixtures/preview-bio-no-pin.html`.
