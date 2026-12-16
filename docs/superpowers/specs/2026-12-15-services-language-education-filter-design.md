# Язык и фильтр образования до ручной выборки (#5, BL-14) — design

**Date:** 2026-12-15
**Status:** approved (дизайн одобрен пользователем 2026-12-15)
**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\5-language-education-filter`
**Branch:** `feat/5-language-education-filter`
**Plan:** `docs/superpowers/plans/2026-12-15-services-language-education-filter.md`

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Язык определяется по описанию/фрагменту карточки при майнинге (`detectServiceLanguage`) и хранится в `language` | confirmed | пользователь одобрил дизайн 2026-12-15 |
| Кандидаты с `language: "uk"` и образовательные/языковые сервисы отбрасываются и при майнинге, и при показе `--sample` | confirmed | пользователь одобрил дизайн 2026-12-15 |
| Подготовка к собеседованиям и карьерное обучение остаются | confirmed | пользователь одобрил дизайн 2026-12-15 |
| Существующие записи `data/services.json` не переписываются и не удаляются | confirmed | пользователь одобрил дизайн 2026-12-15 |
| Новых зависимостей и сетевых запросов нет | confirmed | ограничение issue #5 |

## Intent

Issue #5 (BL-14): два систематических промаха разбора не должны доходить до человека в
выборке.

- **Украинский:** «на украинском тоже не надо»; русский и английский по теме допустимы.
  Сейчас `find-services.mjs` всегда пишет `language: "ru"`, а украинские кандидаты попадают
  в выборку.
- **Образование:** языковые курсы и образовательные платформы (`BBC Learning English`,
  `@GezelligNederlandsleren_bot`, Stanford AI courses, OpenAI Academy) не являются сервисами
  поиска работы и не должны даже показываться человеку. Подготовка к собеседованиям и
  карьерное обучение — остаются.

Правила должны жить в `scripts/services-signals.mjs` и повторяться в
`docs/manuals/services-directory.ru.md`.

## Approaches

1. **Правила в `scripts/services-signals.mjs` + фильтр при майнинге и при показе выборки
   (выбран).** Новые чистые функции `detectServiceLanguage`, `isEducationalExcluded`,
   `isProposableService`, `isProposableEntry`. `extractCandidates` не создаёт кандидатов,
   которые не проходят правило; `mergeCandidates` пишет определённый язык;
   `find-services.mjs --sample` фильтрует уже существующие строки реестра через
   `isProposableEntry`. Без сети, без изменения данных: существующие 246 кандидатов просто
   перестают показываться, если не проходят правило.
2. Только фильтр выборки в `find-services.mjs`: не чистит новые кандидаты при майнинге и
   размазывает правила по двум файлам — отклонён.
3. Менять или удалять записи в `data/services.json`: ломает принцип «майнер только
   добавляет» и трогает человеческие решения — отклонён.

## Rules (source of truth: `scripts/services-signals.mjs`)

- `detectServiceLanguage(text)` → `'uk' | 'en' | 'ru'`.
  - `uk`: есть украинские буквы `і ї є ґ` (и заглавные).
  - `en`: кириллицы нет, а латинских букв ≥ 4 после удаления URL и `@handle`.
  - иначе `ru`.
- `isEducationalExcluded(text)` → `true` для курсов, школ, академий, университетов, уроков,
  обучения/изучения и языковых приложений. Ключевые слова: `курс*`, `course*`, `обучени*`,
  `изучени*`, `навчан*`, `вивчен*`, `educat*`, `academ*`, `академ*`, `school*`, `школ*`,
  `университет*`, `university`, `college`, `урок*`, `lesson*`, `tutorial*`, `тренинг*`,
  `вебинар*`, `лекци*`, `учебн*`, `dictionary`, `словар*`, `nederlands*`, `leren`,
  `learn/learning english`, `english grammar`, а также связки «изучать/учить/прокачать/
  learn/study + язык» (слева от глагола — граница слова, между глаголом и языком — пробел).
  - «машинное обучение» и `machine learning` вырезаются перед проверкой, чтобы вакансии ML
    не считались образованием.
  - Исключение (возвращает `false`): собеседование/интервью/`interview`, карьерное
    обучение/образование/развитие/рост (`career education/development/growth/coaching/mentoring`).
- `isProposableService({ text, language })` → `false`, если `language === 'uk'` или
  `isEducationalExcluded(text)`.
- `isProposableEntry(service)` → текст = `name` + `sources[].snippet`. Явный
  `language === 'uk'` записи реестра считается украинским; при любом другом значении язык
  заново определяется из этого текста через `detectServiceLanguage`, и результат передаётся в
  `isProposableService`. Поэтому старые записи с `language: "ru"` и украинским текстом
  отсеиваются без переписывания `data/services.json`.

## Behavior

- `extractCandidates`: для каждого кандидата (сайт и бот) текст = имя/хост + фрагмент; язык
  определяется и записывается в `language`; если `isProposableService` даёт `false`,
  кандидат не возвращается. Существующая дедупликация и источники не меняются.
- `mergeCandidates`: новая запись получает `language: candidate.language ?? 'ru'`;
  существующие записи не меняются.
- `find-services.mjs --sample`: строки-кандидаты фильтруются `isProposableEntry` до
  `.slice(0, args.sample)`; при этом язык существующих строк перепроверяется по имени и
  фрагментам, если только в записи не указан явный `uk`. Формат таблицы не меняется.

## Documentation

- `docs/manuals/services-directory.ru.md`: правила языка и образования описаны со ссылками на
  функции и поле `language`; отмечено, что фильтр действует и в выборке.
- `README.md`, абзац про `SERVICES.md`: украинские сервисы, курсы и образовательные
  платформы отсеиваются до выборки; английские по теме и подготовка к собеседованиям
  остаются.
- `evidence/services-mining.md`: новый пункт в «Что изменилось после разбора» и уточнение
  ограничения.
- `tests/services-docs.test.mjs` фиксирует новые строки документации.

## Non-goals

- Не менять статусы и записи `data/services.json` и `evidence/services-sample.json`
  (размеченная выборка 40 строк остаётся историческим замером).
- Не менять CLI, команды, вывод и схему реестра; не добавлять зависимости.
- Не трогать категории реестра (фиксированные девять).
