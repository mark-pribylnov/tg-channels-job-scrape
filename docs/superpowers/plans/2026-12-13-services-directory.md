# Каталог сервисов (BL-7) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [x]`) syntax for tracking.

**Goal:** Собрать `SERVICES.md` — справочник сервисов для поиска работы (сайты и Telegram-боты) — из кандидатов, найденных в описаниях каналов и постах, с однократным подтверждением, автоматической проверкой живости и громким сигналом, когда человек всё-таки нужен.

**Architecture:** `scripts/services-signals.mjs` — чистые правила поиска; `scripts/find-services.mjs` дописывает кандидатов в реестр, не трогая решения человека; `scripts/check-services.mjs` раз в 30 дней сам проверяет сайты и ботов, обновляет `autoChecked` и метит мёртвое после двух провалов; `scripts/service-gate.mjs` печатает большую карточку перед запуском и баннер в конце; `scripts/services-registry.mjs` проверяет реестр и детерминированно рисует `SERVICES.md`.

**Tech Stack:** Node.js 23, ESM, встроенный `node:test` + `node:assert/strict`, `fetch` и `AbortSignal.timeout` (без новых зависимостей). Windows/PowerShell для команд.

**Spec:** `docs/superpowers/specs/2026-12-13-services-directory-design.md`

**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\bl7-services-directory`
**Branch:** `feature/bl7-services-directory`

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| Гибрид: авто-поиск, однократное одобрение, `SERVICES.md` из реестра | confirmed | — |
| «Полезное» = фиксированные категории; остальное в `other` с человеческим «да» | confirmed 2026-12-13 | «да» = `status: verified` |
| Неподтверждённые кандидаты не попадают в `SERVICES.md` | confirmed 2026-12-13 | — |
| Закрепы: описания и посты сейчас, закреп вручную как `pinned (manual)` | confirmed 2026-12-13 | BL-2 позже |
| Никакого рутинного ручного обслуживания: сайты и боты проверяются сами, дата обновляется сама | confirmed 2026-12-13 | — |
| Человек не должен помнить: карточка перед запуском, баннер в конце, `SERVICES-TO-CHECK.md` | confirmed 2026-12-13 | — |
| Ручная глубокая проверка раз в 180 дней, всплывает через те же карточки | confirmed 2026-12-13 | человек отвечает на карточку |
| Однократное одобрение списка, дальше автоматика | confirmed 2026-12-13 | Task 9: пользователь размечает выборку |
| `channels.json` — отдельным пунктом BL-11, не здесь | confirmed 2026-12-13 | BL-11 |
| Стартовые записи из BL-1/BL-5 и находки пользователя — сразу `verified` | proposed | пользователь может отклонить строку |
| `digitalcv` остаётся в BL-5 | proposed | пользователь может добавить |
| Точность измерена на ручной выборке | open | Task 9 |

## Global Constraints

- Никаких новых зависимостей: только `node:` модули, глобальный `fetch`, `AbortSignal.timeout`.
- `start.mjs` вывод `.md` не меняется. Добавляется ровно один флаг `--no-service-check`.
- `results/`, `.cache/` и `SERVICES-TO-CHECK.md` остаются в `.gitignore`; `data/` и
  `SERVICES.md` коммитятся.
- Правила поиска — только в `scripts/services-signals.mjs`; пороги проверки — только в
  `scripts/check-services.mjs` (`AUTO_TTL_DAYS = 30`, `HUMAN_TTL_DAYS = 180`, два провала
  минимум через 24 часа).
- `data/services.json` детерминирован: сортировка по `id`, даты только в `checked` и
  `autoChecked`.
- `SERVICES.md` детерминирован: одинаковый реестр даёт байт-в-байт тот же файл, никаких
  вычислений «сегодня» при рендере.
- Неинтерактивный запуск (нет TTY, вывод в файл, CI) никогда не ждёт ввода.
- `npm test` и `npm run verify` зелёные после каждой задачи; в конце ещё
  `npm run verify:services`.
- Документация по-русски; новые пользовательские ошибки — строка в `README.md` §9.
- Параллельно работают BL-5 и BL-6: правки `README.md`, `evidence/README.md`,
  `BACKLOG.md`, `docs/DONE.md` держать минимальными и мержить `main` до финиша.

## Review Focus

1. **Повторный майнинг не затирает решения и даты** — `verified`, `rejected`, `checked`,
   `autoChecked`, `what`, `name`, `category` остаются. Тест: Task 4.
2. **Один сбой не убивает сервис** — `dead` только после двух жёстких провалов с интервалом
   ≥ 24 ч; офлайн-прогон не меняет статусы. Тест: Task 5.
3. **Генеральная проверка не висит на пайпе** — без TTY карточка печатается, ввода нет,
   скрейп продолжается. Тест: Task 7.
4. **Сокращённые ссылки, своя ссылка канала, hh-вакансия и соцпрофиль — не сервис.**
   Тест: Task 1.
5. **Бот — полноценная запись без сайта** — валидируется, рисуется, проверяется по карточке
   `t.me`, а не сообщением. Тест: Task 3, 5, 6.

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
  - `botHandle(value: string): string | null`
  - `serviceKey({ kind: 'website'|'bot', url: string }): string` — `web:<host><path>` / `bot:<handle>`
  - `slugifyServiceId(key: string): string` — `^[a-z0-9][a-z0-9-]*$`
  - `guessCategory(text: string, kind?: 'website'|'bot'): string`
  - `snippetAround(text: string, needle: string, max?: number): string`
  - `extractCandidates({ channel, description, posts }): Candidate[]`
    where `Candidate = { key, kind, url, name, category, sources: [{ channel, foundIn, snippet }] }`
  - `parseResultDump(markdown: string): { channel, posts: [{ id, links, text }] }`

- [x] **Step 1: Write the failing tests**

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
  assert.equal(normalizeServiceUrl('https://WWW.H.Careers/for-business/?utm=1#x'), 'https://h.careers/for-business');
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
    description: 'Подборка вакансий для продактов — https://h.careers . Размещение: https://h.careers/for-business . Бот: @h4companies_bot . Короткая: https://clck.ru/3GMYg6',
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
  assert.match(dump.posts[1].text, /резюме/i);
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

- [x] **Step 2: Run and verify it fails**

Run: `node --test tests/services-signals.test.mjs`
Expected: FAIL with `Cannot find module .../scripts/services-signals.mjs`.

- [x] **Step 3: Implement the rule set in `scripts/services-signals.mjs`**

One file, no imports. `guessCategory` order: `resume`, `salary`, `interview`, `relocation`,
`community`, `ai-search`, then `posting` (bots: «размещ|опублик» first), then `boards`,
else `other`. Bio URLs are always candidates; a post URL only when `SERVICE_PHRASES` matches
the post text; a bot handle is always a candidate. `snippetAround` returns the line that
contains the finding, ≤ 200 chars ending with `…`; fallback: first 160 chars of the text.

- [x] **Step 4: Run and verify it passes**

Run: `node --test tests/services-signals.test.mjs`
Expected: PASS (8 tests).

- [x] **Step 5: Commit**

```bash
git add scripts/services-signals.mjs tests/services-signals.test.mjs tests/fixtures/channel-dump.md
git commit -m "feat: add service mining rules"
```

---

### Task 2: Захват описания канала без изменения дампа

**Files:**
- Modify: `start.mjs` (`readPage` around line 1077, `scrapeChannel` return, `runSingle`, `runBatch`, the export list)
- Create: `tests/fixtures/preview-bio-no-pin.html`
- Create: `tests/channel-meta.test.mjs`

**Interfaces:**
- Consumes: `toPlainText`, `decodeEntities`.
- Produces:
  - `parseChannelMeta(html): { title, description }`
  - `saveChannelMeta(outDir, channel, { title, description }): Promise<void>` — merges into
    `<outDir>/.cache/channels.json` under `https://t.me/<channel>`, keeps an earlier non-empty
    description when the new one is empty.
  - `scrapeChannel(...)` result gains `description: string` (`''` for invites).

- [x] **Step 1: Write the failing tests**

`tests/channel-meta.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseChannelMeta, saveChannelMeta, scrapeChannel } from '../start.mjs';

const fixture = await readFile(new URL('./fixtures/preview-bio-no-pin.html', import.meta.url), 'utf8');

test('parseChannelMeta reads the bio and og:title', () => {
  const meta = parseChannelMeta(fixture);
  assert.equal(meta.title, 'Хабр Карьера');
  assert.match(meta.description, /h\.careers/);
  assert.match(meta.description, /@habrcareer_bot/);
});

test('the public preview has a bio but no pinned marker', () => {
  assert.ok(parseChannelMeta(fixture).description.length > 0);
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

`tests/fixtures/preview-bio-no-pin.html`:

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

- [x] **Step 2: Run and verify it fails**

Run: `node --test tests/channel-meta.test.mjs`
Expected: FAIL — `parseChannelMeta is not a function`.

- [x] **Step 3: Implement in `start.mjs`**

`parseChannelMeta` uses `toPlainText` on `tgme_channel_info_description` and `decodeEntities`
on `og:title`. `readPage` returns `description` in both branches (`''` for invite).
`scrapeChannel` keeps the first non-empty description and returns it. Call `saveChannelMeta`
after a successful `writeOutputs` in `runSingle` and after `writeMarkdownFile` in `runBatch`,
only for `ref.kind !== 'invite'`. The `.md` bytes do not change. Export both helpers.

- [x] **Step 4: Run and verify it passes**

Run: `node --test tests/channel-meta.test.mjs`
Expected: PASS (4 tests). Then `npm test` → still green.

- [x] **Step 5: Commit**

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
- Produces:
  - `REGISTRY_PATH: string`
  - `loadRegistry(file?): Promise<object>`
  - `validateRegistry(data): string[]` — `[]` means valid
  - Category ids in this exact order: `boards`, `ai-search`, `resume`, `salary`,
    `interview`, `community`, `relocation`, `posting`, `other`.
  - `renderServices` is added to this module in Task 6.

- [x] **Step 1: Write the failing tests**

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

test('autoChecked is empty or a date', () => {
  const ok = structuredClone(seed);
  ok.services[0].autoChecked = '';
  assert.deepEqual(validateRegistry(ok), []);
  const bad = structuredClone(seed);
  bad.services[0].autoChecked = 'вчера';
  assert.match(validateRegistry(bad).join('\n'), /autoChecked/);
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

- [x] **Step 2: Run and verify it fails**

Run: `node --test tests/services-registry.test.mjs`
Expected: FAIL — missing module or registry file.

- [x] **Step 3: Write `data/services.json`**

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

`what` and `price` come from the BL-7 item and cached bios:

- Sofi: «Ищет вакансии, пишет письмо под каждую, откликается, оценивает резюме»;
  price «3 дня бесплатно, затем от 245 ₽/неделю (2026-12-13)».
- Young Junior: «Платформа вакансий и стажировок для начинающих в IT».
- h.careers: «Доска вакансий для продактов и проджект-менеджеров; размещение — h.careers/for-business».
- budu.jobs: «Доска вакансий budu.jobs».
- h4companies bot: «Бот для размещения вакансий на h.careers».
- habrcareer bot: «Бот «Хабр Карьеры» для размещения вакансий».
- refer_me_it bot: «Реферальные рекомендации: сотрудники рекомендуют кандидатов».
- it_jobs_resumes bot: «GeekLink: размещение резюме кандидата».
- Solvery: «Менторинг и карьерные консультации для IT-специалистов».

All: `checked: "2026-12-13"`, `autoChecked: ""` (the first automatic check fills it),
`status: "verified"`, `language: "ru"`, `statusReason: null`; `snippet` is the cached bio
phrase that named it.

- [x] **Step 4: Implement `validateRegistry`**

Errors name the service id and the broken rule: `version === 1`; unique category ids; unique
service ids matching `^[a-z0-9][a-z0-9-]*$`; unique normalized URL per kind; `kind` in
`website|bot`; `url` is `https://` (`https://t.me/<handle>` for a bot); `category` in the
list; `what` ≤ 200 and non-empty for `verified|stale|dead`; `sources` non-empty with a valid
`foundIn`; `checked` and non-empty `autoChecked` match `^\d{4}-\d{2}-\d{2}$`; `status` in the
five values; `statusReason` non-empty for `rejected|stale|dead`; non-empty `price` ends with
`(YYYY-MM-DD)`.

- [x] **Step 5: Run and verify it passes**

Run: `node --test tests/services-registry.test.mjs`
Expected: PASS (8 tests).

- [x] **Step 6: Commit**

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
- Consumes: `extractCandidates`, `parseResultDump`, `serviceKey`, `slugifyServiceId`,
  `loadRegistry`, `validateRegistry`, `REGISTRY_PATH`.
- Produces:
  - `mergeCandidates(registry, candidates): { registry, added, updated }` — pure. New entry:
    `{ id, name, kind, url, category, what: '', price: '', language: 'ru', sources, checked: '', autoChecked: '', status: 'candidate', statusReason: null }`
  - `parseArgs(argv): { channels, results, registry, sample, out, dryRun }` with defaults
    `.cache/channels-raw.json`, `results`, `data/services.json`.
  - CLI: `node scripts/find-services.mjs [--channels FILE] [--results DIR] [--registry FILE] [--sample N] [--out FILE] [--dry-run]`.
- Behaviour: read `.cache/channels-raw.json` (values with `ok` and a description), then
  `results/.cache/channels.json` (overrides only when non-empty), then every
  `results/**/*.md` except `invite_*`. Merge, sort by `id`, write 2-space JSON + trailing
  newline unless `--dry-run`.

- [x] **Step 1: Write the failing tests**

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
    checked: '2026-12-13', autoChecked: '2026-12-13', status: 'verified', statusReason: null,
  }],
});
const candidate = (overrides = {}) => ({
  key: 'web:youngjunior.ru', kind: 'website', url: 'https://youngjunior.ru',
  name: 'youngjunior.ru', category: 'boards',
  sources: [{ channel: 'bigtechjobs', foundIn: 'bio', snippet: 'youngjunior.ru' }],
  ...overrides,
});

test('mergeCandidates adds a candidate and keeps the registry immutable', () => {
  const registry = base();
  const before = structuredClone(registry);
  const { registry: merged, added, updated } = mergeCandidates(registry, [candidate()]);
  assert.deepEqual(registry, before);
  assert.equal(added, 1);
  assert.equal(updated, 0);
  const entry = merged.services.find((s) => s.id === 'youngjunior-ru');
  assert.equal(entry.status, 'candidate');
  assert.equal(entry.checked, '');
  assert.equal(entry.autoChecked, '');
  assert.equal(merged.services.map((s) => s.id).join(), 'h-careers,youngjunior-ru');
});

test('mergeCandidates keeps verified dates and appends a new source only', () => {
  const { registry, updated } = mergeCandidates(base(), [
    candidate({ key: 'web:h.careers', url: 'https://h.careers', sources: [{ channel: 'habr_career', foundIn: 'post #9', snippet: 'h.careers' }] }),
  ]);
  const entry = registry.services.find((s) => s.id === 'h-careers');
  assert.equal(updated, 1);
  assert.equal(entry.status, 'verified');
  assert.equal(entry.checked, '2026-12-13');
  assert.equal(entry.autoChecked, '2026-12-13');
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

- [x] **Step 2: Run and verify it fails**

Run: `node --test tests/find-services.test.mjs`
Expected: FAIL — module not found.

- [x] **Step 3: Implement `scripts/find-services.mjs`**

Walk `--results` recursively, ignore `.cache`, `invite_*` and non-`.md` files. A broken dump
is skipped with a warning, never fatal. Print one line:
`каналов: N, кандидатов: M, новых: A, дополнено: U`. `--sample N` prints (or writes to
`--out` as UTF-8) a Markdown table `| id | сервис | тип | категория | источник | фрагмент |`
for the first N `candidate` entries in `id` order. `--registry` may be missing: create the
skeleton with the nine categories. If two keys slugify to the same id, append `-2`, `-3`;
never overwrite an existing entry.

- [x] **Step 4: Run and verify it passes**

Run: `node --test tests/find-services.test.mjs`
Expected: PASS (4 tests).

- [x] **Step 5: Commit**

```bash
git add scripts/find-services.mjs tests/find-services.test.mjs
git commit -m "feat: mine service candidates from bios and post dumps"
```

---

### Task 5: Автоматическая проверка сервисов и однострочный вердикт человека

**Files:**
- Create: `scripts/check-services.mjs`
- Create: `scripts/mark-service.mjs`
- Create: `tests/check-services.test.mjs`

**Interfaces:**
- Consumes: `loadRegistry`, `validateRegistry`, `REGISTRY_PATH`.
- Produces:
  - `AUTO_TTL_DAYS = 30`, `HUMAN_TTL_DAYS = 180`
  - `checkServices({ registry, cache = {}, fetchText, now = new Date(), limit = 15, force = false }): Promise<{ registry, cache, needsHuman, checked, failed }>`
    where `fetchText(url) => Promise<{ status, finalUrl, html }>`,
    `needsHuman = [{ id, url, kind, status, checked, autoChecked, reason, what }]`.
  - `markService(registry, id, { verdict, reason = '', today = new Date() }): { registry, entry }`
    with `verdict` in `ok|dead|stale`; `ok` sets `checked` and `autoChecked` to today and
    clears the reason; `dead|stale` set the status and require a reason.
  - CLI: `node scripts/check-services.mjs [--registry FILE] [--cache FILE] [--report FILE] [--limit N] [--force]`
    with cache `.cache/services-health.json` and report `SERVICES-TO-CHECK.md`.
  - CLI: `node scripts/mark-service.mjs <id> --ok | --dead --reason "…" | --stale --reason "…"`
    with `--registry FILE` for tests.

- [x] **Step 1: Write the failing tests**

`tests/check-services.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkServices, markService } from '../scripts/check-services.mjs';

const day = (n) => new Date(`2026-12-${String(n).padStart(2, '0')}T12:00:00Z`);

const entry = (overrides = {}) => ({
  id: 'h-careers', name: 'h.careers', kind: 'website', url: 'https://h.careers/',
  category: 'boards', what: 'Доска вакансий', price: '', language: 'ru',
  sources: [{ channel: 'hcareers_jobs', foundIn: 'bio', snippet: 'h.careers' }],
  checked: '2026-12-13', autoChecked: '', status: 'verified', statusReason: null, ...overrides,
});
const registry = (service = entry()) => ({
  version: 1, categories: [{ id: 'boards', label: 'Доски' }], services: [service],
});

test('a fresh autoChecked entry costs no request', async () => {
  let calls = 0;
  const { checked } = await checkServices({
    registry: registry(entry({ autoChecked: '2026-12-10' })),
    now: day(13),
    fetchText: async () => { calls++; return { status: 200, finalUrl: 'x', html: '<title>X</title>' }; },
  });
  assert.equal(calls, 0);
  assert.equal(checked, 0);
});

test('a successful page updates autoChecked and backfills empty text', async () => {
  const { registry: out, needsHuman } = await checkServices({
    registry: registry(entry({ name: '', what: '' })),
    now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://h.careers/', html: '<title>H Careers</title><meta name="description" content="Вакансии для продактов">' }),
  });
  assert.equal(out.services[0].autoChecked, '2026-12-13');
  assert.equal(out.services[0].name, 'H Careers');
  assert.equal(out.services[0].what, 'Вакансии для продактов');
  assert.deepEqual(needsHuman, []);
});

test('a soft-404 page is suspect: date unchanged, human list has a reason', async () => {
  const { registry: out, needsHuman } = await checkServices({
    registry: registry(entry({ autoChecked: '' })),
    now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://h.careers/', html: '<title>Domain for sale</title>' }),
  });
  assert.equal(out.services[0].autoChecked, '');
  assert.equal(out.services[0].status, 'verified');
  assert.match(needsHuman[0].reason, /404|парков|domain/i);
});

test('a generic Telegram Contact page does not confirm a bot', async () => {
  const { needsHuman, registry: out } = await checkServices({
    registry: registry(entry({ kind: 'bot', url: 'https://t.me/x_bot', autoChecked: '' })),
    now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://t.me/x_bot', html: '<title>Telegram: Contact @x_bot</title>' }),
  });
  assert.equal(out.services[0].autoChecked, '');
  assert.match(needsHuman[0].reason, /бот|Contact/);
});

test('one hard failure is recorded, two after 24h mark dead', async () => {
  const first = await checkServices({
    registry: registry(entry({ autoChecked: '' })),
    now: day(10),
    fetchText: async () => ({ status: 404, finalUrl: 'https://h.careers/', html: '' }),
  });
  assert.equal(first.registry.services[0].status, 'verified');
  assert.equal(first.cache['https://h.careers/'].failures.length, 1);
  const second = await checkServices({
    registry: first.registry, cache: first.cache, now: day(12),
    fetchText: async () => ({ status: 404, finalUrl: 'https://h.careers/', html: '' }),
  });
  assert.equal(second.registry.services[0].status, 'dead');
  assert.match(second.registry.services[0].statusReason, /404/);
});

test('an offline run marks nothing dead, even twice', async () => {
  const first = await checkServices({
    registry: registry(entry({ autoChecked: '' })),
    now: day(13),
    fetchText: async () => { throw new Error('getaddrinfo ENOTFOUND'); },
  });
  assert.equal(first.registry.services[0].status, 'verified');
  assert.equal(first.cache['https://h.careers/'].lastError, 'getaddrinfo ENOTFOUND');
  assert.equal(first.needsHuman.length, 1);
  const second = await checkServices({
    registry: first.registry, cache: first.cache, now: day(20), force: true,
    fetchText: async () => { throw new Error('getaddrinfo ENOTFOUND'); },
  });
  assert.equal(second.registry.services[0].status, 'verified');
});

test('180 days since the human check puts a verified entry on the human list', async () => {
  const { needsHuman } = await checkServices({
    registry: registry(entry({ checked: '2026-06-01', autoChecked: '2026-12-10' })),
    now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://h.careers/', html: '<title>H</title>' }),
  });
  assert.match(needsHuman[0].reason, /180|полгода/);
});

test('dead and rejected entries are not checked again', async () => {
  let calls = 0;
  const data = registry(entry());
  data.services.push({ ...structuredClone(entry({ id: 'dead-one' })), status: 'dead', statusReason: 'x' });
  data.services.push({ ...structuredClone(entry({ id: 'rejected-one' })), status: 'rejected', statusReason: 'x' });
  await checkServices({
    registry: data, now: day(13),
    fetchText: async () => { calls++; return { status: 200, finalUrl: 'x', html: '<title>X</title>' }; },
  });
  assert.equal(calls, 1);
});

test('markService --ok sets both dates; --dead requires a reason', () => {
  const ok = markService(registry(entry({ autoChecked: '' })), 'h-careers', { verdict: 'ok', today: day(20) });
  assert.equal(ok.entry.checked, '2026-12-20');
  assert.equal(ok.entry.autoChecked, '2026-12-20');
  const dead = markService(registry(), 'h-careers', { verdict: 'dead', reason: 'домен продан', today: day(20) });
  assert.equal(dead.entry.status, 'dead');
  assert.equal(dead.entry.statusReason, 'домен продан');
  assert.throws(() => markService(registry(), 'h-careers', { verdict: 'dead' }), /reason/);
});
```

- [x] **Step 2: Run and verify it fails**

Run: `node --test tests/check-services.test.mjs`
Expected: FAIL — module not found.

- [x] **Step 3: Implement `scripts/check-services.mjs` and `scripts/mark-service.mjs`**

`fetchText` default: `fetch(url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(10000) })`
→ `{ status, finalUrl, html }`; a throw is recorded as `lastError`. Only 404/410/451 append
to `failures` and can lead to `dead`; a thrown network error never does. Suspect: 200 with a
soft-404 title, an empty `<title>`, or the generic `Telegram: Contact @` page. Cache entries:
`{ ok, status, finalUrl, title, description, failures: [{ at, reason }], lastError }`. Two
failures with `Date.parse(previous.at) <= now - 24h` set `dead`. Do not check
`dead`/`rejected` unless `--force`. `checked` older than 180 days adds
`reason: "больше 180 дней с ручной проверки"`. The report is Markdown, sorted by id, each row
with the URL, the reason and `node scripts/mark-service.mjs <id> --ok` /
`--dead --reason "…"`.

- [x] **Step 4: Run and verify it passes**

Run: `node --test tests/check-services.test.mjs`
Expected: PASS (9 tests).

- [x] **Step 5: Commit**

```bash
git add scripts/check-services.mjs scripts/mark-service.mjs tests/check-services.test.mjs
git commit -m "feat: check service health automatically and record a human verdict"
```

---

### Task 6: `SERVICES.md`, сборка и проверка реестра

**Files:**
- Create: `scripts/build-services.mjs`
- Create: `scripts/verify-services.mjs`
- Create: `SERVICES.md` (generated)
- Modify: `scripts/services-registry.mjs` (add `renderServices`)
- Modify: `package.json` (`"verify:services": "node scripts/verify-services.mjs"`)
- Modify: `.gitignore` (`SERVICES-TO-CHECK.md`)
- Modify: `tests/services-registry.test.mjs` (render + CLI tests)

**Interfaces:**
- Consumes: `loadRegistry`, `validateRegistry`, `renderServices`, `REGISTRY_PATH`.
- Produces:
  - `renderServices(data): string` — verified only, categories in registry order, rows sorted
    by `id`; `| [name](url) · сайт/бот | what | sources | checked | autoChecked |`.
  - `node scripts/build-services.mjs [--registry FILE] [--out FILE] [--check]` — `--check`
    exits 1 when the file differs.
  - `npm run verify:services` → `verify:services: OK (V verified, C candidates, R rejected)`;
    exits 1 on schema errors or a stale `SERVICES.md`; prints a non-fatal
    `старше 180 дней: N — ждут человека` line.

- [x] **Step 1: Write the failing tests**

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
    checked: '', autoChecked: '', status: 'candidate', statusReason: null,
  });
  const text = renderServices(data);
  assert.equal(renderServices(data), text);
  assert.doesNotMatch(text, /Кандидат/);
  assert.match(text, /h\.careers/);
  assert.match(text, /@h4companies_bot/);
  assert.match(text, /Доски и агрегаторы вакансий/);
  assert.match(text, /Автопроверка/);
  assert.doesNotMatch(text, /\d{4}-\d{2}-\d{2}T/);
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

- [x] **Step 2: Run and verify it fails**

Run: `node --test tests/services-registry.test.mjs`
Expected: FAIL — `renderServices is not a function` or missing script.

- [x] **Step 3: Implement the renderer and the two scripts**

`renderServices` emits, with no dates other than `checked`/`autoChecked`:

```markdown
# Сервисы для поиска работы

Здесь собраны сервисы, которые помогают искать работу и откликаться: сайты и Telegram-боты.
Вакансии и каналы живут в `channels.json`; это отдельный справочник.

- «сайт» открывается в браузере, «бот» — ссылка ведёт в Telegram.
- «Проверено человеком» — когда человек последний раз подтвердил, что сервис делает то, что
  написано. «Автопроверка» — когда сайт или бот последний раз ответил. Даты обновляются сами,
  кроме ручной проверки раз в 180 дней.
- Список пополняется вручную один раз; дальше за ним следит `scripts/check-services.mjs`.

## Как добавить

1. `node scripts/find-services.mjs` — найти кандидатов.
2. `node scripts/check-services.mjs` — проверить страницы и заполнить названия.
3. `node scripts/mark-service.mjs <id> --ok` — подтвердить запись.
4. `node scripts/build-services.mjs` — пересобрать этот файл.

Закреплённые сообщения в публичном превью Telegram не помечены, поэтому сервис из закрепа
добавляется вручную с `foundIn: "pinned (manual)"`.

## <label категории>

| Сервис | Что делает | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|
| [h.careers](https://h.careers/) · сайт | Доска вакансий… | @hcareers_jobs, bio | 2026-12-13 | 2026-12-13 |

## Устаревшие и закрытые

| Сервис | Статус | Причина | Проверено человеком |
|---|---|---|---|
| [Софи](https://sofi-assistant.com/landing/) · сайт | закрыт | домен не открывается | 2026-12-13 |
```

Source cell: `@channel, bio` / `@channel, пост #123` / `вручную, чат` / `вручную, файл`,
joined with `; `. Omit empty category sections and the closed section when empty. Footer:
`Машинный список: [data/services.json](data/services.json).`

`verify-services.mjs`: validate, then compare `SERVICES.md` with `renderServices(data)`; print
every error and `SERVICES.md устарел: запусти node scripts/build-services.mjs`. On success
print the counts line.

- [x] **Step 4: Run, generate and verify**

```powershell
node --test tests/services-registry.test.mjs
node scripts/build-services.mjs
npm run verify:services
```
Expected: tests PASS; `SERVICES.md` created; `verify:services: OK (9 verified, 0 candidates, 0 rejected)`.
Then `npm test` → all green.

- [x] **Step 5: Commit**

```bash
git add scripts/build-services.mjs scripts/verify-services.mjs scripts/services-registry.mjs SERVICES.md package.json .gitignore tests/services-registry.test.mjs
git commit -m "feat: generate SERVICES.md and verify the registry"
```

---

### Task 7: Карточка перед запуском, баннер в конце и флаг `--no-service-check`

**Files:**
- Create: `scripts/service-gate.mjs`
- Modify: `start.mjs` (`parseArgs`, `usage()`, `main()` before scraping and after the summary, export list)
- Modify: `tests/batch-list.test.mjs` (usage contract)
- Create: `tests/service-gate.test.mjs`

**Interfaces:**
- Consumes: `checkServices`, `loadRegistry`, `REGISTRY_PATH`.
- Produces:
  - `buildGateCard(needsHuman, { reportPath }): string` — the boxed pre-run card.
  - `buildEndBanner(needsHuman, { reportPath }): string` — the boxed end banner.
  - `askGate({ stdin, stdout, isTTY, reportPath }): Promise<'show'|'continue'>` — prints the
    card; reads one line only when `isTTY`; Enter/`2`/anything unknown → `continue`;
    `1` → `show`.
  - `writeCheckReport(needsHuman, { reportPath }): Promise<string>` — Markdown, sorted by id,
    each item with URL, reason and the exact `mark-service.mjs` command.
  - `runGate({ check = checkServices, registryPath = REGISTRY_PATH, cachePath, reportPath, stdin, stdout, isTTY, now })`
    → `{ needsHuman, action }`; on a check error prints a short line and returns
    `{ needsHuman: [], action: 'continue' }`.
  - `parseArgs(...).noServiceCheck: boolean`; `usage()` documents `--no-service-check`.

- [x] **Step 1: Write the failing tests**

`tests/service-gate.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGateCard, buildEndBanner, askGate, runGate } from '../scripts/service-gate.mjs';
import { Readable, Writable } from 'node:stream';

const human = [{
  id: 'h-careers', url: 'https://h.careers/', kind: 'website', status: 'verified',
  checked: '2026-06-01', autoChecked: '2026-12-10',
  reason: 'больше 180 дней с ручной проверки', what: 'доска вакансий',
}];

test('the pre-run card is a box with the reason and the exact command', () => {
  const card = buildGateCard(human, { reportPath: 'SERVICES-TO-CHECK.md' });
  assert.match(card, /=====/);
  assert.match(card, /ПРОВЕРКА СЕРВИСОВ/);
  assert.match(card, /h-careers/);
  assert.match(card, /180 дней/);
  assert.match(card, /mark-service\.mjs h-careers --ok/);
  assert.match(card, /SERVICES-TO-CHECK\.md/);
  assert.match(card, /\[1\]/);
  assert.match(card, /\[2\]/);
});

test('the end banner repeats the count and the report path', () => {
  const banner = buildEndBanner(human, { reportPath: 'SERVICES-TO-CHECK.md' });
  assert.match(banner, /=====/);
  assert.match(banner, /1/);
  assert.match(banner, /SERVICES-TO-CHECK\.md/);
});

test('answer 1 exits to review, answer 2 continues', async () => {
  const out = [];
  const stdout = new Writable({ write: (c, _e, cb) => { out.push(String(c)); cb(); } });
  const one = await askGate({ stdin: Readable.from(['1\n']), stdout, isTTY: true, reportPath: 'r.md' });
  const two = await askGate({ stdin: Readable.from(['2\n']), stdout, isTTY: true, reportPath: 'r.md' });
  const enter = await askGate({ stdin: Readable.from(['\n']), stdout, isTTY: true, reportPath: 'r.md' });
  assert.equal(one, 'show');
  assert.equal(two, 'continue');
  assert.equal(enter, 'continue');
});

test('without a TTY it never reads and never waits', async () => {
  const stdout = new Writable({ write: (_c, _e, cb) => cb() });
  const stdin = new Readable({ read() { throw new Error('must not read'); } });
  assert.equal(await askGate({ stdin, stdout, isTTY: false, reportPath: 'r.md' }), 'continue');
});

test('runGate writes the report and returns show when the human answers 1', async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'gate-'));
  const reportPath = join(dir, 'SERVICES-TO-CHECK.md');
  const stdout = new Writable({ write: (_c, _e, cb) => cb() });
  const result = await runGate({
    check: async () => ({ registry: { version: 1, categories: [], services: [] }, cache: {}, needsHuman: human, checked: 1, failed: 0 }),
    registryPath: join(dir, 'services.json'),
    cachePath: join(dir, 'cache.json'),
    reportPath,
    stdin: Readable.from(['1\n']),
    stdout,
    isTTY: true,
  });
  assert.equal(result.action, 'show');
  const report = await (await import('node:fs/promises')).readFile(reportPath, 'utf8');
  assert.match(report, /h-careers/);
  assert.match(report, /mark-service\.mjs/);
});
```

Append to `tests/batch-list.test.mjs`:

```js
test('usage documents --no-service-check', () => {
  assert.match(usage(), /--no-service-check/);
  assert.equal(parseArgs(['workvc', '--no-service-check']).noServiceCheck, true);
  assert.equal(parseArgs(['workvc']).noServiceCheck, false);
});
```

- [x] **Step 2: Run and verify it fails**

Run: `node --test tests/service-gate.test.mjs`
Expected: FAIL — module not found.

- [x] **Step 3: Implement the gate and wire it into `main()`**

`buildGateCard` prints `=` box lines, a title with the count, up to 5 entries (id, URL,
`почему`, `что сделать`, both commands), the report path, and the two answers.
`buildEndBanner` prints a shorter box: count, first three ids, path, and the command to open
the list. `runGate` calls `check`, writes the registry/cache/report when `needsHuman` is
non-empty, prints the card and asks. Wire into `main()` after argument parsing and before
scraping; after the final summary call `buildEndBanner` when the list is non-empty. Skip both
when `args.noServiceCheck`, when `--help`/`--login`, or when `data/services.json` is missing.
On a check error print `Проверка сервисов не удалась: <reason>` and continue.

- [x] **Step 4: Run and verify it passes**

Run: `node --test tests/service-gate.test.mjs` and `node --test tests/batch-list.test.mjs`
Expected: PASS; `npm test` green.

- [x] **Step 5: Commit**

```bash
git add scripts/service-gate.mjs start.mjs tests/service-gate.test.mjs tests/batch-list.test.mjs
git commit -m "feat: interrupt the run when services need a human"
```

---

### Task 8: Документация — README, мануал, evidence

**Files:**
- Modify: `README.md` (top check block, §4 command table, §10 files table + pointer, §9 row)
- Create: `docs/manuals/services-directory.ru.md`
- Modify: `evidence/README.md`
- Create: `tests/services-docs.test.mjs`

**Interfaces:**
- Consumes: file names and commands from Tasks 1–7.
- Produces: the user-facing contract pinned by tests.

- [x] **Step 1: Write the failing doc tests**

`tests/services-docs.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');

test('README announces the automatic check at the top and links SERVICES.md', async () => {
  const readme = await read('README.md');
  assert.match(readme, /Проверка сервисов/);
  assert.match(readme, /SERVICES-TO-CHECK\.md/);
  assert.match(readme, /--no-service-check/);
  assert.match(readme, /\| `SERVICES\.md`/);
  assert.match(readme, /\| `data\/services\.json`/);
  assert.match(readme, /node scripts\/find-services\.mjs/);
  assert.match(readme, /docs\/manuals\/services-directory\.md/);
});

test('the services manual documents rules, commands, the gate and the pinned gap', async () => {
  const doc = await read('docs/manuals/services-directory.ru.md');
  for (const needle of [
    'scripts/services-signals.mjs', 'node scripts/find-services.mjs',
    'node scripts/check-services.mjs', 'node scripts/mark-service.mjs',
    'node scripts/build-services.mjs', 'npm run verify:services',
    '--no-service-check', 'verified', 'candidate', 'rejected',
    'pinned (manual)', '30', '180', 'два', 'checked', 'autoChecked',
  ]) assert.ok(doc.includes(needle), needle);
});

test('evidence README explains the services proofs', async () => {
  const doc = await read('evidence/README.md');
  assert.match(doc, /services-sample\.json/);
  assert.match(doc, /services-mining\.md/);
  assert.match(doc, /SERVICES\.md/);
});
```

- [x] **Step 2: Run and verify it fails**

Run: `node --test tests/services-docs.test.mjs`
Expected: FAIL on the README assertions.

- [x] **Step 3: Write the docs**

README, right after the intro, a static blockquote (not a live counter):

```markdown
> **Проверка сервисов.** Перед запуском скрипт сам проверяет сайты и Telegram-ботов из
> `SERVICES.md`. Если что-то требует вашего решения, вы увидите большую карточку до начала
> работы и баннер в конце, а список появится в `SERVICES-TO-CHECK.md`. Запоминать даты не
> нужно: просроченное всплывёт само. Отключить проверку для автоматического запуска —
> `--no-service-check`.
```

§4 command table: `| проверить сервисы вручную | node scripts/check-services.mjs |` and
`| запустить без проверки сервисов | node start.mjs <канал> --no-service-check |`.
§10 files table: `SERVICES.md`, `data/services.json`, `scripts/find-services.mjs`,
`scripts/check-services.mjs`, `scripts/mark-service.mjs`, `scripts/build-services.mjs`,
`docs/manuals/services-directory.ru.md`, `SERVICES-TO-CHECK.md` (explain it is local/generated).
One-line pointer after the table. §9 troubleshooting row: «почему скрипт спрашивает про
сервисы» → the gate, `SERVICES-TO-CHECK.md`, `--no-service-check`.

`docs/manuals/services-directory.ru.md` (Russian): what gets listed and what does not; the
stable category list; the rule table with a pointer to `scripts/services-signals.mjs`; the
four commands + `mark-service`; the 30-day automatic check and what it can prove; the two
hard failures → `dead` rule; the 180-day human recheck and the gate/banner;
`SERVICES-TO-CHECK.md` and `--no-service-check`; the one-time approval; the pinned gap and
`pinned (manual)`; the 403/404 handling; how to measure precision.

`evidence/README.md`: subsections `services-sample.json` and `services-mining.md`, plus a row
in the «Почему эти файлы нужны вместе» table.

- [x] **Step 4: Run and verify it passes**

Run: `node --test tests/services-docs.test.mjs` then `npm test`
Expected: PASS; `npm run verify` → `verify: OK`.

- [x] **Step 5: Commit**

```bash
git add README.md docs/manuals/services-directory.ru.md evidence/README.md tests/services-docs.test.mjs
git commit -m "docs: explain the services directory and the automatic check"
```

---

### Task 9: Реальный прогон и измеренная точность (GATE)

**Files:**
- Create: `evidence/services-sample.json`
- Create: `evidence/services-mining.md`
- Modify: `data/services.json` (verdicts for the answered sample)

- [x] **Step 1: Give the worktree the git-ignored inputs**

```powershell
$main = 'C:\Users\marug\Documents\MY_FILES\AUTO_JOB_SEARCH'
$wt   = 'C:\Users\marug\.local\share\opencode\worktree\9ed0e2\bl7-services-directory'
New-Item -ItemType Directory -Force "$wt\.cache" | Out-Null
Copy-Item "$main\.cache\channels-raw.json" "$wt\.cache\channels-raw.json" -Force
Copy-Item "$main\results" "$wt\results" -Recurse -Force
```

- [x] **Step 2: Mine, check and rebuild**

```powershell
node scripts/find-services.mjs
node scripts/check-services.mjs --limit 40
node scripts/find-services.mjs
node scripts/build-services.mjs
```
Expected: candidates appear; the second mining reports `новых: 0`; failed pages are printed
with a reason and the run exits 0.

- [x] **Step 3: Produce the review table**

```powershell
node scripts/find-services.mjs --sample 40 --out evidence/services-sample.md
```
Show the table and ask «полезно / нет» for every row.

**STOP — open gate.** Do not write `verified` verdicts, precision numbers or a `Result`
section until the user answers. If the user is unavailable, leave the sample file and the
table in the handoff.

- [x] **Step 4: Record the answers**

`evidence/services-sample.json`:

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

`label` is `useful` or `not-useful`. Approved entries become `verified` with `checked`,
`autoChecked` and a one-line `what`; rejected entries become `rejected` with
`statusReason: "отклонено на разборе выборки"`. Rebuild `SERVICES.md`.

- [x] **Step 5: Write `evidence/services-mining.md`**

The rule set (module + manual), sample size and origin, useful/not-useful split,
precision = useful / answered, per-source split (bio vs post) when possible, the date, and
the in-sample limitation.

- [x] **Step 6: Verify and commit**

```powershell
npm test
npm run verify:services
node scripts/build-services.mjs --check
```
Expected: green, `verify:services: OK`, no diff.

```bash
git add data/services.json SERVICES.md evidence/services-sample.json evidence/services-sample.md evidence/services-mining.md
git commit -m "test: measure service mining on a labeled sample"
```

---

### Task 10: Закрыть BL-7, завести BL-11, свести всё вместе

**Files:**
- Modify: `BACKLOG.md` (remove BL-7, add BL-11)
- Modify: `docs/DONE.md` (BL-7 with `**Status:** done` and `### Result`)
- Modify: `docs/superpowers/specs/2026-12-13-services-directory-design.md` (status → implemented)
- Modify: `docs/superpowers/plans/2026-12-13-services-directory.md` (tick steps)

- [x] **Step 1: Move BL-7 and add BL-11**

Cut the whole BL-7 section from `BACKLOG.md`, paste it into `docs/DONE.md` after BL-4, keep
the id, set `**Status:** done 2026-12-13`, add `### Result` with the real current numbers:
verified/candidates/rejected, precision + sample size, commands, the pinned gap, the 30/180
day rules. Add a new item **BL-11 — Automatic freshness for channels.json without manual
review** with `Status: open`: same pattern for `channels.json` — rotate `check-channels.mjs`
over stale channels, two failed checks → `removed-channels.json` with a reason, the same
pre-run card/banner, and BL-8 false-positive handling. Note that destructive removal needs
explicit user approval per AGENTS.md.

- [x] **Step 2: Update the spec and plan status**

Spec header → `**Status:** approved; implemented 2026-12-13 (see BL-7 in docs/DONE.md).`
Tick the completed plan steps.

- [x] **Step 3: Full verification**

```powershell
git merge main
npm test
npm run verify
npm run verify:services
git status --short
```
Expected: all pass, `verify: OK`, `verify:services: OK`, clean status after the commit.
Resolve doc conflicts by keeping both features.

- [x] **Step 4: Commit**

```bash
git add BACKLOG.md docs/DONE.md docs/superpowers/specs/2026-12-13-services-directory-design.md docs/superpowers/plans/2026-12-13-services-directory.md
git commit -m "docs: close BL-7 and schedule automatic channel checks"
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
  and touch the same doc files).
- **Commands:** `node --test tests/<file>.test.mjs` per task; `npm test`;
  `npm run verify`; `npm run verify:services` (after Task 6);
  `node scripts/build-services.mjs --check`.
- **Expected output:** `npm test` all pass; `verify: OK`; `verify:services: OK (...)`.
- **Before Task 9:** copy `.cache\channels-raw.json` and `results\` from the main checkout
  (Task 9, Step 1). Without them mining sees nothing.
- **Human approval:** Task 9, Step 3 — the user labeled the 40-row sample on 2026-12-13; 6
  rows accepted, 34 rejected with reasons. Task 3 seed entries are `verified`; the user may veto a row.
- **Files touched:** `start.mjs`, `.gitignore`, `package.json`, `data/services.json`,
  `SERVICES.md`, `README.md`, `scripts/services-signals.mjs`, `scripts/find-services.mjs`,
  `scripts/check-services.mjs`, `scripts/mark-service.mjs`, `scripts/service-gate.mjs`,
  `scripts/services-registry.mjs`, `scripts/build-services.mjs`, `scripts/verify-services.mjs`,
  `docs/manuals/services-directory.ru.md`, `evidence/README.md`,
  `evidence/services-sample.json`, `evidence/services-mining.md`, `BACKLOG.md`,
  `docs/DONE.md`, `tests/services-signals.test.mjs`, `tests/channel-meta.test.mjs`,
  `tests/services-registry.test.mjs`, `tests/find-services.test.mjs`,
  `tests/check-services.test.mjs`, `tests/service-gate.test.mjs`,
  `tests/services-docs.test.mjs`, `tests/batch-list.test.mjs`,
  `tests/fixtures/channel-dump.md`, `tests/fixtures/preview-bio-no-pin.html`.
