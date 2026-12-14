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

## Доски и агрегаторы вакансий

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [@CryptoJobsListBot](https://t.me/CryptoJobsListBot) · бот | Бот проекта CryptoJobsList: свежие вакансии в крипте и web3 | — | [@cryptojobslist](https://t.me/cryptojobslist), bio | 2026-12-13 | 2026-12-13 |
| [budu.jobs](https://budu.jobs/) · сайт | Доска вакансий budu.jobs | — | [@budujobs](https://t.me/budujobs), bio | 2026-12-13 | 2026-12-14 |
| [cryptojobslist.com](https://cryptojobslist.com) · сайт | Доска вакансий в крипте и web3: поиск вакансий, отклики и профиль соискателя. | — | [@cryptojobslist](https://t.me/cryptojobslist), bio | 2026-12-15 | 2026-12-15 |
| [elixirjobs.net](https://elixirjobs.net) · сайт | Доска вакансий для Elixir-разработчиков: поиск вакансий и публикация предложений работодателями. | — | [@elixir_jobs](https://t.me/elixir_jobs), bio | 2026-12-15 | 2026-12-15 |
| [find.dreamoffer.app](https://find.dreamoffer.app) · сайт | Джоб-борд и мета-агрегатор вакансий в IT и Digital. | — | [@jobs_in_it_remoute](https://t.me/jobs_in_it_remoute), bio; [@jobs_in_it_remoute](https://t.me/jobs_in_it_remoute), [пост: https://t.me/jobs_in_it_remoute/39568](https://t.me/jobs_in_it_remoute/39568) | 2026-12-15 | 2026-12-15 |
| [h.careers](https://h.careers/) · сайт | Доска вакансий для продактов и проджект-менеджеров; размещение — h.careers/for-business | — | [@hcareers_jobs](https://t.me/hcareers_jobs), bio | 2026-12-13 | 2026-12-14 |
| [Young Junior](https://youngjunior.ru/) · сайт | Платформа вакансий и стажировок для начинающих в IT | — | [@bigtechjobs](https://t.me/bigtechjobs), bio; [@young_intern](https://t.me/young_intern), bio; [@yuniorapp](https://t.me/yuniorapp), bio; [@newdirections](https://t.me/newdirections), bio; [@young_june](https://t.me/young_june), bio; [@it_interns](https://t.me/it_interns), bio | 2026-12-13 | 2026-12-14 |

## Поиск вакансий с ИИ и автоотклик

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [Софи](https://sofi-assistant.com/landing/) · сайт | Ищет вакансии, пишет письмо под каждую, откликается, оценивает резюме | — | вручную, чат | 2026-12-13 | 2026-12-14 |

## Резюме: проверка и составление

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [@MPdesigns_bot](https://t.me/MPdesigns_bot) · бот | Размещает резюме и вакансии в @Designs_job и других каналах по дизайну и фрилансу. | Design / UX-UI / 3D | [@Designs_job](https://t.me/Designs_job), bio | 2026-12-15 | 2026-12-15 |
| [@Resume_help_bot](https://t.me/Resume_help_bot) · бот | Помогает фрилансерам составить резюме для предложения своих услуг | — | вручную, чат | 2026-12-13 | 2026-12-13 |
| [@RunelloBot](https://t.me/RunelloBot) · бот | Сервис поиска работы: загрузите резюме в @RunelloBot — Runello подбирает подходящие вакансии; сайт https://runello.ru. | — | [@runello_rus_goland](https://t.me/runello_rus_goland), bio; [@runello_rus_javascript](https://t.me/runello_rus_javascript), bio; [@runello_rus_html](https://t.me/runello_rus_html), bio; [@runello_rus_typescript](https://t.me/runello_rus_typescript), bio; [@runello_rus_mobileappdevelopment](https://t.me/runello_rus_mobileappdevelopment), bio; [@runello_rus_c](https://t.me/runello_rus_c), bio | 2026-12-15 | 2026-12-15 |
| [rabota-v-ii.ru](https://rabota-v-ii.ru) · сайт | Сайт вакансий и резюме в сфере ИИ: можно разместить своё резюме (500 ₽) и искать вакансии. | — | [@rabota_v_ii](https://t.me/rabota_v_ii), bio | 2026-12-15 | 2026-12-15 |

## Карьерные сообщества и менторинг

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [@refer_me_it_bot](https://t.me/refer_me_it_bot) · бот | Реферальные рекомендации: сотрудники рекомендуют кандидатов | — | [@refer_me_it](https://t.me/refer_me_it), bio | 2026-12-13 | 2026-12-14 |
| [Solvery](https://solvery.io/) · сайт | Менторинг и карьерные консультации для IT-специалистов | — | [@Solvery](https://t.me/Solvery), bio | 2026-12-13 | 2026-12-14 |

## Размещение вакансий

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [@EmbeddedWorkBot](https://t.me/EmbeddedWorkBot) · бот | Публикация вакансий для электронщиков и разработчиков встраиваемых систем | Embedded / Hardware | [@rabotaembedded](https://t.me/rabotaembedded), bio | 2026-12-13 | 2026-12-13 |
| [@gamedevHR_bot](https://t.me/gamedevHR_bot) · бот | Публикация вакансий и резюме для gamedev в канале @gamedevjob | GameDev | [@gamedevjob](https://t.me/gamedevjob), bio | 2026-12-13 | 2026-12-13 |
| [@h4companies_bot](https://t.me/h4companies_bot) · бот | Бот для размещения вакансий на h.careers | — | [@hcareers_jobs](https://t.me/hcareers_jobs), bio | 2026-12-13 | 2026-12-14 |
| [@habrcareer_bot](https://t.me/habrcareer_bot) · бот | Бот «Хабр Карьеры» для размещения вакансий | — | [@habr_career](https://t.me/habr_career), bio | 2026-12-13 | 2026-12-14 |

## Другое

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [@GetClient_TG_bot](https://t.me/GetClient_TG_bot) · бот | Поиск клиентов фрилансерами | — | [@Designs_job](https://t.me/Designs_job), bio | 2026-12-13 | 2026-12-13 |

## Устаревшие и закрытые

| Сервис | Статус | Причина | Проверено человеком |
|---|---|---|---|
| [@Design_rabota_vacansy_bot](https://t.me/Design_rabota_vacansy_bot) · бот | устарел | автопроверка: бот не ответил на /start после 2 попыток | 2026-12-13 |
| [@digitaltenderbot](https://t.me/digitaltenderbot) · бот | устарел | автопроверка: бот не ответил на /start после 2 попыток | 2026-12-13 |
| [@it_jobs_resumes_bot](https://t.me/it_jobs_resumes_bot) · бот | устарел | автопроверка: бот не ответил на /start после 2 попыток | 2026-12-13 |

Машинный список: [data/services.json](data/services.json).
