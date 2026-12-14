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
| [@CryptoJobsListBot](https://t.me/CryptoJobsListBot) · бот | Бот проекта CryptoJobsList: свежие вакансии в крипте и web3 | — | @cryptojobslist, bio | 2026-12-13 | 2026-12-13 |
| [budu.jobs](https://budu.jobs/) · сайт | Доска вакансий budu.jobs | — | @budujobs, bio | 2026-12-13 |  |
| [h.careers](https://h.careers/) · сайт | Доска вакансий для продактов и проджект-менеджеров; размещение — h.careers/for-business | — | @hcareers_jobs, bio | 2026-12-13 |  |
| [Young Junior](https://youngjunior.ru/) · сайт | Платформа вакансий и стажировок для начинающих в IT | — | @bigtechjobs, bio; @young_intern, bio; @yuniorapp, bio; @newdirections, bio; @young_june, bio; @it_interns, bio | 2026-12-13 |  |

## Поиск вакансий с ИИ и автоотклик

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [Софи](https://sofi-assistant.com/landing/) · сайт | Ищет вакансии, пишет письмо под каждую, откликается, оценивает резюме | — | вручную, чат | 2026-12-13 |  |

## Резюме: проверка и составление

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [@it_jobs_resumes_bot](https://t.me/it_jobs_resumes_bot) · бот | GeekLink: размещение резюме кандидата | — | вручную, файл; @gamedev_unity_unreal_engine_jobs, bio; @teamlead_job_it, bio; @backend_job_geeklink, bio; @frontend_job_geeklink, bio; @analyst_job_geeklink, bio; @analyst_consultant_1c_job, bio; @qa_job_geeklink, bio; @js_node_typescript_vue_job, bio; @c_plus_plus_job_geeklink, bio; @net_c_sharp_job, bio; @java_spring_job_geeklink, bio; @python_django_job, bio; @php_symfony_laravel_job, bio; @golang_job_geeklink, bio; @ios_swift_job, bio; @ruby_on_rails_job_geeklink, bio; @android_kotlin_job_geeklink, bio; @flutter_react_native_job, bio; @devops_job_geeklink, bio; @pentest_appsec_devsecops_job, bio; @animator_modeller_2d_3d_job, bio; @database_administrator_job, bio; @ux_ui_graph_designers_job, bio; @product_project_job, bio; @manager_job_geeklink, bio; @hr_recruiter_job_geeklink, bio; @targeting_job, bio; @editor_job, bio; @marketing_job_geeklink, bio; @blockchain_solidity_job, bio; @smm_seo_serm_crm_job, bio; @relocate_job_geeklink, bio; @video_sound_job, bio; @bitrix_1c_job, bio; @junior_intern_job, bio; @developers_job_geeklink, bio; @fullstack_job_geeklink, bio; @remote_job_it_geeklink, bio; @senior_job_it, bio; @sales_manager_job, bio; @middle_job_it, bio; @otp_job_geeklink, bio | 2026-12-13 |  |
| [@Resume_help_bot](https://t.me/Resume_help_bot) · бот | Помогает фрилансерам составить резюме для предложения своих услуг | — | вручную, чат | 2026-12-13 | 2026-12-13 |

## Карьерные сообщества и менторинг

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [@refer_me_it_bot](https://t.me/refer_me_it_bot) · бот | Реферальные рекомендации: сотрудники рекомендуют кандидатов | — | @refer_me_it, bio | 2026-12-13 |  |
| [Solvery](https://solvery.io/) · сайт | Менторинг и карьерные консультации для IT-специалистов | — | @Solvery, bio | 2026-12-13 |  |

## Размещение вакансий

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [@Design_rabota_vacansy_bot](https://t.me/Design_rabota_vacansy_bot) · бот | Размещение резюме и вакансий для дизайнеров | — | @designwork_vacansii, bio | 2026-12-13 | 2026-12-13 |
| [@digitaltenderbot](https://t.me/digitaltenderbot) · бот | Бесплатное размещение вакансий в канале @digitaltender: разовая, проектная и постоянная удалённая работа | — | @digitaltender, bio | 2026-12-13 | 2026-12-13 |
| [@EmbeddedWorkBot](https://t.me/EmbeddedWorkBot) · бот | Публикация вакансий для электронщиков и разработчиков встраиваемых систем | — | @rabotaembedded, bio | 2026-12-13 | 2026-12-13 |
| [@gamedevHR_bot](https://t.me/gamedevHR_bot) · бот | Публикация вакансий и резюме для gamedev в канале @gamedevjob | — | @gamedevjob, bio | 2026-12-13 | 2026-12-13 |
| [@h4companies_bot](https://t.me/h4companies_bot) · бот | Бот для размещения вакансий на h.careers | — | @hcareers_jobs, bio | 2026-12-13 |  |
| [@habrcareer_bot](https://t.me/habrcareer_bot) · бот | Бот «Хабр Карьеры» для размещения вакансий | — | @habr_career, bio | 2026-12-13 |  |

## Другое

| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |
|---|---|---|---|---|---|
| [@GetClient_TG_bot](https://t.me/GetClient_TG_bot) · бот | Поиск клиентов фрилансерами | — | @Designs_job, bio | 2026-12-13 | 2026-12-13 |

Машинный список: [data/services.json](data/services.json).
