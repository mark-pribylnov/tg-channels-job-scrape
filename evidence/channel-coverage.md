# Проверка новых источников: что нашли и что добавили

Дата проверки — **2026-12-16**. До этого прохода в списке было 396 каналов.
Теперь в списке **476 каналов**: добавили **80 новых** каналов по теме проекта.

Список всех 80 новых каналов с ссылками, источником, описанием, датой последнего
поста и рекомендацией — в отдельном файле
[`channel-coverage-check.md`](channel-coverage-check.md).

## Как отбирали каналы

- Канал должен подходить под одну из существующих 24 ролей проекта. Новые роли не
  придумывали.
- Канал должен быть живым: последний пост вышел не раньше чем 30 дней назад.
- Среди последних 20 постов должен быть хотя бы один пост с вакансией.
- Чаты, боты, мёртвые и заброшенные каналы не добавляли. В каналы не вступали.
- Число подписчиков не было условием: оно не влияет на то, сколько в канале
  вакансий. В файле проверки подписчиков нет.

## Что дал каждый источник

| Откуда искали | Сколько просмотрели | Добавили новых | Комментарий |
|---|---:|---:|---|
| Карьерные каналы компаний | 43 канала | 16 | Остальные не подошли по теме, были пустыми или это были не каналы |
| `firstmessage.ru/telegram-kanaly-s-vakansiyami/` | 30 каналов | 7 | Остальные уже были в списке или оказались чатами/ботом |
| `tgstat.ru/tag/6696d113330f1` | 48 каналов | 11 | 37 каналов уже были в списке |
| Поиск в Telegram (25 запросов) | 162 новых имени | 28 | Верхние результаты поиска, не весь Telegram |
| `portal-tg.online/category/poisk-raboty` (7 страниц) | 230 новых каналов | 15 | Взяли только IT/диджитал/карьерные; общие региональные не брали |
| Ссылки из описаний и постов уже добавленных каналов | 143 новых имени | 3 | Остальное — контакты, реклама, боты и сервисы |
| **Итого** | **656 кандидатов** | **80** | |

## Что именно добавили

- **Компании (16):** `@ya_jobs_pm`, `@t_crew`, `@careersber`, `@avito_career`,
  `@ozon_bank_career`, `@ozon_tech`, `@alfabank_career`, `@mtsbankcareer`,
  `@megafonjobs`, `@kaspersky_career`, `@x5_tech`, `@rwb_career`, `@beeline_job`,
  `@magnittech`, `@mtsbankinterns`, `@tbank_team`. Ещё один канал компании —
  `@Young_and_Yandex` — пришёл со страницы portal-tg и учтён в её строке.
- **firstmessage.ru (7):** `@YotolabQA`, `@jobforqa`, `@datajobschannel`,
  `@it_vacancy_relocation`, `@FreelancerDesk`, `@jobfeeds`, `@jobstobefound`.
  Со страницы не взяли бота `FirstMessageBuilderBot`, чаты `mobjobskz` и
  `jobs_vacations_it`, а также `vakansiiVRAR` — для VR/AR нет подходящей роли.
- **Тег tgstat (11):** `@hrlunapark`, `@vacancy_cs`, `@jobs_it_digital`,
  `@proglib_jobs`, `@ibcghr`, `@c_dotnet_jobs_vakansii`,
  `@project_manager_pm_vakansii`, `@php_jobs_vakansii`, `@Gollang_Jobs`,
  `@PHP_rabota`, `@itposition`. Тег открывался через внешний просмотр страниц:
  обычный браузер упирался в проверку Cloudflare, поэтому 37 уже известным
  каналам источник не перезаписывали.
- **Поиск в Telegram (28):** дизайн, контент, продукт, бэкенд, DevOps, QA, джуны,
  HR, маркетинг, продажи. Полный перечень — в файле проверки.
- **portal-tg (15):** `@Young_and_Yandex`, `@theblueprintcareer`, `@profenture`,
  `@dddwork`, `@morejobs`, `@vdhl_good`, `@offervacancy`, `@workitkz`,
  `@designer_ru_work`, `@g_jobchannel`, `@workindesign`, `@jobbyrussia`,
  `@hsecareer`, `@changellenge`, `@careerwithh`. Канал `@budujobs` не вернули:
  он уже лежит в `evidence/removed-channels.json` как карьерный сервис, это
  решение прошлого ревью.
- **Ссылки из других каналов (3):** `@jobs404` (из `@pythonrabota` и
  `@rabotaphp`), `@normfreelance` (из `@normrabota`), `@jobs_cg` (из `@devjobs`,
  `@ue_pub`, `@unityjobs_pub`).

## Скрытые превью

15 имён из поиска Telegram не показывали публичную ленту `t.me/s`. Их проверили
через MTProto только на чтение, без вступления:

- 12 оказались чатами (мегагруппами) — чаты в список не добавляются;
- 2 — каналами: `@vakansii_dizaynerov` добавлен, `@Jobs_remotely` заброшен
  с октября 2025 года;
- 1 имя оказалось свободным.

## Что проверили после добавления

- Превью новых каналов: `node scripts/fetch-channel-previews.mjs`.
- Все ссылки открыты заново: `node scripts/check-channels.mjs` — **476 OK,
  0 BROKEN, 0 UNVERIFIED**.
- Роли и типы: `evidence/channels-by-role.json`; аудит:
  `evidence/channels-audit.md`.
- `npm run test` — 494 теста прошли; `npm run verify` — OK;
  `npm run verify:services` — OK.
- Удалений каналов и новых записей в `evidence/removed-channels.json` не было.

## Что осталось непроверенным

- **telega.in** — каталог `https://telega.in/catalog/job_listings` показал
  проверку «Are you not a robot?», поэтому его не смотрели.
- **Другие теги tgstat** — `vacancies`, `work`, `marketing-vacancies`, `top`,
  `vacancies-abroad`, `frilans`, `careercoaches`,
  `internship-and-volunteering`, `horeca-vacancies`, `about-hr`, `python`,
  `programming`, `relocation`, `ios-dev` после первой страницы отдают 403 или
  проверку Cloudflare. Тег `geekjob` проверили: 23 канала, 0 новых.
- **portal-tg** — из 230 новых карточек взяли 15 IT/диджитал/карьерных. Остальные
  215 — общие и региональные ленты вакансий. Их можно добавить отдельно, но это
  сильно изменит список и требует отдельного решения.
- **Поиск в Telegram** — 25 запросов на русском, по 50 результатов, без
  следующих страниц. Это не полный поиск по Telegram.
- **Каналы за пределами России и СНГ** — отдельно не искали: запросы были на
  русском.
- **VR/AR** — `@vakansiiVRAR` не добавлен: подходящей роли среди 24 нет, нужно
  решить, заводить ли новую роль или отнести к `gamedev`.

## Что можно сказать в итоге

На 2026-12-16 в списке 476 каналов. Новые источники добавили 80 каналов по теме
проекта, в которых идут посты с вакансиями. Это не значит, что найдены все
каналы: telega.in и часть тегов tgstat были недоступны, общие региональные каналы
portal-tg в этот проход не добавлялись, а поиск в Telegram ограничен
25 запросами. Формулировку для публикации нужно утвердить владельцу.
