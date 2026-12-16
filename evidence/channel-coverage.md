# Покрытие каналов: что нашли дополнительные источники

Снимок на **2026-12-16**. Отправная точка — `main` на `fbd24bd` / `7adb330`:
396 каналов, 24 роли, 15 страниц в `scripts/sources.txt`, 15 записей `health`.

Цель прохода — расширить покрытие независимыми источниками и измерить, сколько
крупных активных каналов с вакансиями они добавляют. Итог: **476 каналов**
(+80 новых), из них **59 новых каналов с 5 000+ подписчиков**. Все новые каналы
проверены по публичному превью (или через MTProto для одного канала со скрытым
превью), имеют роль из существующих 24 ролей и страницу/поисковый запрос в
`sources`.

Рабочие пороги (предварительные, до утверждения владельцем):
**крупный** — 5 000+ подписчиков; **активный** — последний пост не старше 30 дней;
**канал с вакансиями** — хотя бы один пост с вакансией среди последних 20.
Каналы меньше 5 000 подписчиков добавлялись только как нишевые активные
вакансийные каналы и не считаются «крупными» в таблице.

## Источники и предельная доходность

| Источник | Что просмотрено | Кандидатов | Добавлено | Из них крупных (5k+) | Предельная доходность |
|---|---|---:|---:|---:|---:|
| Карьерные каналы компаний (веб-поиск и превью) | 43 кандидата | 43 | 16 | 12 | 37 % |
| `firstmessage.ru/telegram-kanaly-s-vakansiyami/` | 34 ссылки, 30 каналов после чистки ботов/чатов | 30 | 7 | 5 | 23 % |
| `tgstat.ru/tag/6696d113330f1` | 48 карточек каналов | 48 | 11 | 5 | 23 % |
| Глобальный поиск Telegram (25 запросов) | 162 новых уникальных имени | 162 | 28 | 19 | 17 % |
| `portal-tg.online/category/poisk-raboty` (7 страниц) | 341 карточка, 230 новых | 230 | 15 | 15 | 7 % |
| Перекрёстные ссылки из превью 396 существующих каналов | 143 новых имени | 143 | 3 | 3 | 2 % |
| **Итого** | | **656** | **80** | **59** | **12 %** |

Отдельно через MTProto (только чтение) проверены 15 имён со скрытым превью: 12
оказались мегагруппами (чатами), 2 — broadcast-каналами, 1 имя свободно. Один
broadcast-канал `@vakansii_dizaynerov` добавлен и учтён в строке глобального
поиска Telegram; второй (`@Jobs_remotely`) заброшен с 2025-10. Вступления в
каналы не было.

Что именно добавилось:

- **Компании (16):** `@ya_jobs_pm`, `@t_crew`, `@careersber`, `@avito_career`,
  `@ozon_bank_career`, `@ozon_tech`, `@alfabank_career`, `@mtsbankcareer`,
  `@megafonjobs`, `@kaspersky_career`, `@x5_tech`, `@rwb_career`, `@beeline_job`,
  `@magnittech`, `@mtsbankinterns`, `@tbank_team`. Ещё один канал компании —
  `@Young_and_Yandex` — пришёл со страницы portal-tg и учтён там.
- **`firstmessage.ru` (7):** `@YotolabQA`, `@jobforqa`, `@datajobschannel`,
  `@it_vacancy_relocation`, `@FreelancerDesk`, `@jobfeeds`, `@jobstobefound`.
  Со страницы отсеяны бот `FirstMessageBuilderBot`, чаты `mobjobskz` и
  `jobs_vacations_it` (чаты не добавляются) и `vakansiiVRAR` (ниша VR/AR вне
  текущей таксономии ролей).
- **`tgstat.ru/tag/6696d113330f1` (11):** `@hrlunapark`, `@vacancy_cs`,
  `@jobs_it_digital`, `@proglib_jobs`, `@ibcghr`, `@c_dotnet_jobs_vakansii`,
  `@project_manager_pm_vakansii`, `@php_jobs_vakansii`, `@Gollang_Jobs`,
  `@PHP_rabota`, `@itposition`. Остальные 37 карточек уже были в списке и получили
  бы этот источник при полном прогоне сборщика; из-за Cloudflare страница сейчас
  не открывается в headless-браузере, поэтому источник записан только новым
  каналам.
- **Глобальный поиск Telegram (28):** дизайн (`@jun_hi_vacancies`,
  `@designer_vacancies`, `@vakansii_dizaynerov`), контент (`@edit_zp`,
  `@vakansii_copywriters`, `@kopirayteri_vakansii`), продукт
  (`@careerstation_pm`, `@products_jobs_projects`, `@jobs_product_managers`,
  `@wantapply_managers`), бэкенд (`@Python_Jbs`, `@java_jobs_vakansii`,
  `@godevjob`, `@jobgolang`), DevOps (`@devops_jobs_vakansii`,
  `@vakansii_devops`), QA (`@qa_testirovshchik_jobs_vakansii`, `@jun_qa`,
  `@qa_jobs_rabota`, `@qamatch`), джуны (`@juniors_managers_jobs`), HR
  (`@hrremote_rff`, `@AFF_HUNTER`, `@hr_vakansiy`, `@CPA_TRAFFIC_HR`), маркетинг
  (`@Marketing_Jobss`, `@proo_vakansii`), продажи (`@sales_rabota`).
- **portal-tg (15):** `@Young_and_Yandex`, `@theblueprintcareer`,
  `@profenture`, `@dddwork`, `@morejobs`, `@vdhl_good`,
  `@offervacancy`, `@workitkz`, `@designer_ru_work`, `@g_jobchannel`,
  `@workindesign`, `@jobbyrussia`, `@hsecareer`, `@changellenge`,
  `@careerwithh`. Это отобранная техническая/IT/digital/карьерная часть из 230
  новых карточек; общие региональные каналы вроде «Работа в Москве» в этот проход
  не добавлялись. Канал `@budujobs` не возвращён: он уже лежит в `evidence/removed-channels.json` как карьерный сервис (решение ревью BL-1).
- **Перекрёстные ссылки (3):** `@jobs404` (из постов `@pythonrabota` и
  `@rabotaphp`), `@normfreelance` (из `@normrabota`), `@jobs_cg` (из
  `@devjobs`, `@ue_pub`, `@unityjobs_pub`).
- **Скрытые превью (1):** `@vakansii_dizaynerov` (учтён в строке поиска
  Telegram) — публичный broadcast-канал, найденный через поиск Telegram;
  `t.me/s` его не показывает, поэтому канал проверен только чтением через
  MTProto. Никто не вступал в каналы и не вызывал `--join`.

## Верификация

- Превью новых каналов: `node scripts/fetch-channel-previews.mjs`.
- Полная live-проверка ссылок: `node scripts/check-channels.mjs` — результат в
  `evidence/channels_check.json`.
- Классификация и аудит: `evidence/channels-by-role.json`,
  `evidence/channels-audit.md`, хеш совпадает.
- `npm run test`, `npm run verify`, `npm run verify:services` — зелёные.
- Дропов и изменений `evidence/removed-channels.json` в этом проходе нет.

## Что осталось не покрытым

- **telega.in** — каталог `https://telega.in/catalog/job_listings` отдал
  проверку «Are you not a robot?»; не сканировался.
- **Другие теги tgstat** — `vacancies`, `work`, `marketing-vacancies`, `top`,
  `vacancies-abroad`, `frilans`, `careercoaches`, `internship-and-volunteering`,
  `horeca-vacancies`, `about-hr`, `python`, `programming`, `relocation`,
  `ios-dev` после первой страницы отдают 403/Cloudflare. Один тег
  `geekjob` проверен: 23 канала, 0 новых. Полный обход тегов возможен только
  видимым браузером с ручным прохождением Cloudflare.
- **portal-tg** — 230 новых карточек просмотрены, но добавлены только 16
  технических/карьерных каналов. Остальные — региональные и общие ленты вакансий
  (Москва, СПб, Казахстан, стройка, вахта). Решение о добавлении всех 230 —
  за владельцем; это сильно меняет набор данных и требует отдельного ревью.
- **Глобальный поиск Telegram** — 25 запросов, по 50 результатов на запрос, без
  пагинации и без языков кроме русского. Это не полный индекс Telegram.
- **Скрытые превью** — 15 имён: 12 оказались мегагруппами (чатами), 2 — broadcast
  каналами (один добавлен, один заброшен с 2025-10), 1 имя свободно. Каналов, куда
  нужно вступать, среди них не было.
- **Внешние/нерусскоязычные каналы** — систематически не обходились; запросы были
  на русском. Ниша VR/AR (`@vakansiiVRAR`) пропущена: подходящей роли в текущих 24
  нет, нужна отдельная роль или явное решение отнести её к `gamedev`.
- **Критерий «крупный/регулярно»** — рабочая формулировка выше ждёт утверждения
  владельцем; без неё финальная строка о покрытии не публикуется как гарантия.

## Ограниченное утверждение о покрытии

Проход не доказывает полный охват Telegram. Он показывает, что независимые
источники (карьерные каналы компаний, firstmessage.ru, тег tgstat, глобальный
поиск Telegram, portal-tg, перекрёстные ссылки) дали 80 новых каналов с вакансиями,
из них 60 крупных и активных; доходность упала до 2–7 % на массовых каталогах и
перекрёстных ссылках. Остаточные слепые зоны перечислены выше, поэтому формулировка
покрытия ограничена этими источниками и датой 2026-12-16.
