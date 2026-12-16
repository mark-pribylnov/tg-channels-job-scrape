# Проверка новых источников: что нашли и что добавили

Дата проверки — **2026-12-16**. До этого прохода в списке было 396 каналов.
Источники дали 80 новых каналов; после проверки владельцем **оставили 52**,
**28 отклонили** и записали в `evidence/removed-channels.json` с причиной, чтобы
не проверять их заново. Итого в списке **448 каналов**.

Список всех 80 каналов с ссылками, источником, описанием, датой последнего поста
и решением «да/нет» — в отдельном файле
[`channel-coverage-check.md`](channel-coverage-check.md).

## Как отбирали каналы

- Канал должен подходить под одну из существующих 24 ролей проекта. Новые роли не
  придумывали.
- Канал должен быть живым: последний пост вышел не раньше чем 30 дней назад.
- Среди последних 20 постов должен быть хотя бы один пост с вакансией.
- Чаты, боты, мёртвые и заброшенные каналы не добавляли. В каналы не вступали.
- Число подписчиков не было условием: оно не влияет на то, сколько в канале
  вакансий.
- Дубли проверены: ни один из 80 новых каналов не был в прежнем списке из 396;
  в итоговом списке 448 уникальных ссылок.

## Что дал каждый источник

| Откуда искали | Сколько просмотрели | Нашли новых | Оставили после проверки | Комментарий |
|---|---:|---:|---:|---|
| Карьерные каналы компаний | 43 канала | 16 | 7 | Остальные отклонены: много новостей или не те вакансии |
| `firstmessage.ru/telegram-kanaly-s-vakansiyami/` | 30 каналов | 7 | 7 | Остальные уже были в списке или оказались чатами/ботом |
| `tgstat.ru/tag/6696d113330f1` | 48 каналов | 11 | 11 | 37 каналов уже были в списке |
| Поиск в Telegram (25 запросов) | 162 новых имени | 28 | 21 | 7 отклонены: не IT-вакансии или не нужны |
| `portal-tg.online/category/poisk-raboty` (7 страниц) | 230 новых каналов | 15 | 4 | 11 отклонены: общие/не IT каналы |
| Ссылки из описаний и постов уже добавленных каналов | 143 новых имени | 3 | 2 | Остальное — контакты, реклама, боты и сервисы |
| **Итого** | **656 кандидатов** | **80** | **52** | |

## Что оставили

- **Компании (7):** `@ya_jobs_pm`, `@avito_career`, `@ozon_bank_career`,
  `@ozon_tech`, `@rwb_career`, `@x5_tech`, `@mtsbankinterns`.
- **firstmessage.ru (7):** `@YotolabQA`, `@jobforqa`, `@datajobschannel`,
  `@it_vacancy_relocation`, `@FreelancerDesk`, `@jobfeeds`, `@jobstobefound`.
- **Тег tgstat (11):** `@hrlunapark`, `@vacancy_cs`, `@jobs_it_digital`,
  `@proglib_jobs`, `@ibcghr`, `@c_dotnet_jobs_vakansii`,
  `@project_manager_pm_vakansii`, `@php_jobs_vakansii`, `@Gollang_Jobs`,
  `@PHP_rabota`, `@itposition`.
- **Поиск в Telegram (21):** `@jun_qa`, `@qa_jobs_rabota`,
  `@qa_testirovshchik_jobs_vakansii`, `@qamatch`, `@Python_Jbs`,
  `@java_jobs_vakansii`, `@godevjob`, `@jobgolang`, `@devops_jobs_vakansii`,
  `@vakansii_devops`, `@jun_hi_vacancies`, `@designer_vacancies`,
  `@vakansii_dizaynerov`, `@careerstation_pm`, `@products_jobs_projects`,
  `@jobs_product_managers`, `@wantapply_managers`, `@hrremote_rff`,
  `@hr_vakansiy`, `@Marketing_Jobss`, `@juniors_managers_jobs`.
- **portal-tg (4):** `@morejobs`, `@workitkz`, `@designer_ru_work`,
  `@workindesign`.
- **Ссылки из других каналов (2):** `@jobs404` (из `@pythonrabota` и
  `@rabotaphp`), `@jobs_cg` (из `@devjobs`, `@ue_pub`, `@unityjobs_pub`).

Каналы `@ozon_bank_career`, `@ozon_tech`, `@rwb_career`, `@x5_tech` оставлены, но
им нужен фильтр: в них много новостей и историй команд вместе с вакансиями. Они
добавлены в список «Каналы, которым нужен фильтр» в `docs/manuals/job-filter.md`.

## Что отклонили

28 каналов записаны в `evidence/removed-channels.json` с причиной. Кратко:

- **Не IT-рынок:** `@proo_vakansii`, `@dddwork`, `@edit_zp`,
  `@kopirayteri_vakansii`, `@theblueprintcareer`, `@vakansii_copywriters`,
  `@vdhl_good`, `@normfreelance`, `@sales_rabota`, `@AFF_HUNTER`,
  `@CPA_TRAFFIC_HR`.
- **Много новостей, вакансии не основное:** `@alfabank_career`, `@beeline_job`,
  `@careersber`, `@kaspersky_career`, `@magnittech`, `@megafonjobs`,
  `@mtsbankcareer`, `@t_crew`, `@tbank_team`, `@g_jobchannel`.
- **Не IT или мало вакансий:** `@hsecareer`, `@jobbyrussia`, `@offervacancy`,
  `@profenture`, `@Young_and_Yandex`, `@changellenge`, `@careerwithh`.

## Скрытые превью

15 имён из поиска Telegram не показывали публичную ленту `t.me/s`. Их проверили
через MTProto только на чтение, без вступления:

- 12 оказались чатами (мегагруппами) — чаты в список не добавляются;
- 2 — каналами: `@vakansii_dizaynerov` добавлен, `@Jobs_remotely` заброшен
  с октября 2025 года;
- 1 имя оказалось свободным.

## Что проверили после добавления

- Превью новых каналов: `node scripts/fetch-channel-previews.mjs`.
- Все ссылки открыты заново: `node scripts/check-channels.mjs` — **448 OK,
  0 BROKEN, 0 UNVERIFIED**.
- Роли и типы: `evidence/channels-by-role.json`; аудит:
  `evidence/channels-audit.md`.
- `npm run test` — 494 теста прошли; `npm run verify` — OK;
  `npm run verify:services` — OK.
- Отклонённые каналы: 172 + 28 = 200 записей в `evidence/removed-channels.json`.

## Что осталось непроверенным

- **telega.in** — каталог `https://telega.in/catalog/job_listings` показал
  проверку «Are you not a robot?», поэтому его не смотрели.
- **Другие теги tgstat** — `vacancies`, `work`, `marketing-vacancies`, `top`,
  `vacancies-abroad`, `frilans`, `careercoaches`,
  `internship-and-volunteering`, `horeca-vacancies`, `about-hr`, `python`,
  `programming`, `relocation`, `ios-dev` после первой страницы отдают 403 или
  проверку Cloudflare. Тег `geekjob` проверили: 23 канала, 0 новых.
- **portal-tg** — из 230 новых карточек взяли 4 после проверки. Остальные —
  общие и региональные ленты вакансий.
- **Поиск в Telegram** — 25 запросов на русском, по 50 результатов, без
  следующих страниц. Это не полный поиск по Telegram.
- **Каналы за пределами России и СНГ** — отдельно не искали: запросы были на
  русском.
- **VR/AR** — `@vakansiiVRAR` не добавлен: подходящей роли среди 24 нет, нужно
  решить, заводить ли новую роль или отнести к `gamedev`.

## Что можно сказать в итоге

На 2026-12-16 в списке 448 каналов. После проверки владельцем остались 52 новых
канала по теме проекта, в которых идут посты с вакансиями. Это не значит, что
найдены все каналы: telega.in и часть тегов tgstat были недоступны, общие
региональные каналы portal-tg в этот проход не добавлялись, а поиск в Telegram
ограничен 25 запросами. Формулировку для публикации нужно утвердить владельцу.
