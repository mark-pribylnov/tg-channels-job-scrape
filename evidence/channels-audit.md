# Channel classification audit

Audit date: 2026-12-16

## What is being verified

1. Every link in `channels.json` appears exactly once in the sorted output.
2. Every role assignment is backed by a visited Telegram preview (title, description or recent posts), not invented.
3. The classifier is deterministic and reproducible from the raw cache.
4. Ambiguous / low-confidence cases are disclosed instead of silently guessed.

## 1. Completeness

- Links in `channels.json`: **476** unique
- Links in `channels-by-role.json`: **476** (476 unique)
- Active links: **476**
- Missing links: **0**
- Extra links: **0**

Dead links are removed from `channels.json` entirely; the list contains only links that resolve. The raw live-check data remains in `evidence/channels_check.json`.

## 2. Evidence coverage

- Active entries with a fetched title: **458/476**
- Active entries with a fetched description: **408/476**
- Active entries with at least one source: **476/476**
- Active private invites / folder lists without normal channel metadata: **0**

Every entry in `evidence/channels-by-role.json` contains `title`, `type`, `confidence`, `evidence` (a snippet of the fetched description or dead-check reason) and `sources`.

## 3. Confidence (active links only)

| Confidence | Channels | Lexically supported by their own name/title/description |
|---|---:|---:|
| high | 472 | 437/459 (95%) |
| medium | 4 | 1/4 (25%) |

Lexical support means the assigned role has at least one explicit keyword in the channel handle/title/description. It is a sanity check, not a substitute for human judgment.

## 3b. Determinism

SHA-256 of `channels-by-role.json`: `5b5d405f7a6b3fa685c91575ad96548973afc0b78abd04eb3949d5164391c2e0`

Re-running the classifier against the same raw cache produced the identical hash, so the output is reproducible and not generated fresh/randomly each time.

## 4. Live spot-check

A deterministic sample of **40** public channels was re-fetched live. Selection: SHA-256 of the URL, first 40 in hash order.

- Live page still supports the assigned role: **38/40**
- Cached data already supported the role: **38/40**
- Exact title match: **39/40**; exact description match: **17/40**
- Cached title empty, live page now exposes one: **1/40** (not a contradiction)
- Title changed but live text still supports the role: **0/40**
- Needs human review: **2/40**

| Channel | Assigned role | Cached title | Live title | Role supported live |
|---|---|---|---|---|
| [@c_dotnet_jobs_vakansii](https://t.me/c_dotnet_jobs_vakansii) | Backend | C# .NET Jobs \| Вакансии | C# .NET Jobs \| Вакансии | yes |
| [@django_jobs](https://t.me/django_jobs) | Backend | django_jobs | django_jobs | yes |
| [@golangjob](https://t.me/golangjob) | Backend | Golang Jobs | Golang Jobs | yes |
| [@java_jobs_vakansii](https://t.me/java_jobs_vakansii) | Backend | Java Jobs \| Вакансии | Java Jobs \| Вакансии | yes |
| [@javadevjob](https://t.me/javadevjob) | Backend | Java jobs — вакансии для java-разработчиков | Java jobs — вакансии для java-разработчиков | yes |
| [@jobforphp](https://t.me/jobforphp) | Backend | Job for PHP | Job for PHP | yes |
| [@nodejsjobsfeed](https://t.me/nodejsjobsfeed) | Backend | NodeJS Jobs канал вакансий и резюме | NodeJS Jobs канал вакансий и резюме | yes |
| [@forallmedia](https://t.me/forallmedia) | Copywriting / Editorial / Content | Job for Media & Content | Job for Media & Content | yes |
| [@ml_jobs_kz](https://t.me/ml_jobs_kz) | Data Science / ML / AI | AIMoLdin Jobs (DSML.KZ) | AIMoLdin Jobs (DSML.KZ) | yes |
| [@DevOpsSRE_Jobs](https://t.me/DevOpsSRE_Jobs) | DevOps / SRE / Sysadmin | DevOps/SRE_Jobs | DevOps/SRE_Jobs | yes |
| [@fordevops](https://t.me/fordevops) | DevOps / SRE / Sysadmin | Job for Sysadmin & DevOps | Job for Sysadmin & DevOps | yes |
| [@angular_jobs_feed](https://t.me/angular_jobs_feed) | Frontend / Web | Angular Jobs — вакансии и резюме | Angular Jobs — вакансии и резюме | yes |
| [@react_js_jobs](https://t.me/react_js_jobs) | Frontend / Web | React Jobs работа связанная с reactjs проектами | React Jobs работа связанная с reactjs проектами | yes |
| [@runello_rus_frontend](https://t.me/runello_rus_frontend) | Frontend / Web | Frontend Job Offers | Frontend Job Offers | yes |
| [@gamedev_unity_unreal_engine_jobs](https://t.me/gamedev_unity_unreal_engine_jobs) | GameDev | Вакансии GameDev, Unity и Unreal Engine разработчиков | Вакансии GameDev, Unity и Unreal Engine разработчиков | yes |
| [@Jobs_Unity](https://t.me/Jobs_Unity) | GameDev | Работа Unity | Работа Unity | yes |
| [@unity_jobs](https://t.me/unity_jobs) | GameDev | Unity Jobs | Unity Jobs | yes |
| [@Getitrussia](https://t.me/Getitrussia) | General IT / Mixed | Get IT | Get IT | yes |
| [@itjobs_nocode](https://t.me/itjobs_nocode) | General IT / Mixed | Вайб-кодинг \| No Code | Вайб-кодинг \| No Code | yes |
| [@megafonjobs](https://t.me/megafonjobs) | General IT / Mixed | Карьера в МегаФоне | Карьера в МегаФоне | yes |
| [@changellenge](https://t.me/changellenge) | Junior / Internship | Changellenge >> | Changellenge >> | yes |
| [@mtsbankinterns](https://t.me/mtsbankinterns) | Junior / Internship | МТС Банк Стажёры | МТС Банк Стажёры | yes |
| [@yuniorapp](https://t.me/yuniorapp) | Junior / Internship | Юниор: стажировки и вакансии для молодых специалистов | Юниор: стажировки и вакансии для молодых специалистов | yes |
| [@teamlead_job_it](https://t.me/teamlead_job_it) | Architecture / Tech Leadership | Вакансии для Lead разработчиков, аналитиков, дизайнеров | Вакансии для Lead разработчиков, аналитиков, дизайнеров | yes |
| [@normrabota](https://t.me/normrabota) | Marketing / SEO / SMM / PR / Ads | Норм работа | Норм работа | yes |
| [@prwork](https://t.me/prwork) | Marketing / SEO / SMM / PR / Ads | PR-работа | PR-работа | yes |
| [@workasap](https://t.me/workasap) | Marketing / SEO / SMM / PR / Ads | Работа в диджитал и медиа | Работа в диджитал и медиа | yes |
| [@job_1C_SQL](https://t.me/job_1C_SQL) | 1C / Bitrix / ERP | _(empty)_ | Работа для SQL и 1С специалистов | yes |
| [@buhjob](https://t.me/buhjob) | Other / Non-IT | Бухджоб — вакансии. Бесплатно | Бухджоб — вакансии. Бесплатно | n/a |
| [@tbank_team](https://t.me/tbank_team) | Other / Non-IT | Работа в Т-Банке | Работа в Т-Банке | n/a |
| [@products_jobs](https://t.me/products_jobs) | Product Management | Products Jobs — вакансии и аналитика | Products Jobs — вакансии и аналитика | yes |
| [@qa_chillout_jobs](https://t.me/qa_chillout_jobs) | QA / Testing | QA Jobs | QA Jobs | yes |
| [@qa_job_geeklink](https://t.me/qa_job_geeklink) | QA / Testing | Вакансии QA/тестировщиков | Вакансии QA/тестировщиков | yes |
| [@montenegro_it_jobs](https://t.me/montenegro_it_jobs) | Relocation / Jobs Abroad | Montenegro IT Jobs | Montenegro IT Jobs | yes |
| [@rusukrjobs](https://t.me/rusukrjobs) | Relocation / Jobs Abroad | Russian Speaking Jobs | Russian Speaking Jobs | yes |
| [@appsec_job](https://t.me/appsec_job) | Information Security | AppSec & DevSecOps Jobs | AppSec & DevSecOps Jobs | yes |
| [@infosec_work](https://t.me/infosec_work) | Information Security | Вакансии в ИБ \| infosec | Вакансии в ИБ \| infosec | yes |
| [@blockchain_solidity_job](https://t.me/blockchain_solidity_job) | Web3 / Crypto / Blockchain | Вакансии Blockchain-разработчиков. Solidity | Вакансии Blockchain-разработчиков. Solidity | yes |
| [@cryptojobslist](https://t.me/cryptojobslist) | Web3 / Crypto / Blockchain | CryptoJobsList \| Web3 Jobs | CryptoJobsList \| Web3 Jobs | yes |
| [@ibcghr](https://t.me/ibcghr) | Web3 / Crypto / Blockchain | [IBCG] Вакансии в Blockchain \| Jobs in Blockchain Industry | [IBCG] Вакансии в Blockchain \| Jobs in Blockchain Industry | yes |

### Spot-check items needing review

- [@buhjob](https://t.me/buhjob) — assigned **Other / Non-IT**, live title: “Бухджоб — вакансии. Бесплатно”, live description: “Вакансии для бухгалтеров, финансистов и менеджмента. Добавить вакансию: @BuhJobKlerk_bot Добавить резюме: @buhhanter_bot Вакансии публикуются в этом канале и на”
- [@tbank_team](https://t.me/tbank_team) — assigned **Other / Non-IT**, live title: “Работа в Т-Банке”, live description: “Рассказываем о работе в Т-Банке для тех, кто хочет помогать клиентам и строить карьеру в крупной компании Больше вакансий: https://2w.ru/tbank_career Связаться ”

## 5. Known limitations

- Role labels are a taxonomy choice. A channel can legitimately belong to two roles; the output stores secondary signals in `tags`.
- Some channels hide their preview. For those, the role is inferred from the handle/name and marked `medium` or `low` confidence when there is no description.
- Dead links are removed from `channels.json` instead of being kept in a `dead` group. A future source harvest can re-add them, so revisit this when the harvest is tightened (BACKLOG BL-3).
- Telegram folder lists (`addlist`) are not channels: they cannot be scraped, so they are not kept in `channels.json`.
- A few channels are redirects/placeholders; they are marked `type: redirect`.
- Descriptions can change after the audit date. The live spot-check above shows how stable the fetched data was at audit time.

## 6. Assignments without lexical support

These were assigned from context (e.g. source list, handle, or an explicit taxonomy override) and should be reviewed first:

| Channel | Role | Confidence | Evidence |
|---|---|---|---|
| [@jobs_cg](https://t.me/jobs_cg) | GameDev | high | Канал о CG-вакансиях: свежие предложения работы для 3D- и 2D-художников, аниматоров, VFX-специалистов и других |
| [@c_plus_plus_job_geeklink](https://t.me/c_plus_plus_job_geeklink) | Backend | high | Title only: Вакансии C++ разработчиков |
| [@ProCxxJobs](https://t.me/ProCxxJobs) | Backend | high | Вакансии сообщества pro.* и pro.cxx в частности. Допустимы любые IT-вакансии. Публикация по согласованию с @Al |
| [@database_administrator_job](https://t.me/database_administrator_job) | DevOps / SRE / Sysadmin | high | Title only: Вакансии DBA (PostgreSQL, MySQL, Oracle) |
| [@JobsforDevsandOps](https://t.me/JobsforDevsandOps) | DevOps / SRE / Sysadmin | high | Вакансии для ИТ-инженеров, админов, разработчиков. IT-курсы от Слёрма: https://slurm.io/ Предложить вакансию и |
| [@sysadm_in_job](https://t.me/sysadm_in_job) | DevOps / SRE / Sysadmin | high | Sys-Admin Job — IT job search and offers group. |
| [@jobstobefound](https://t.me/jobstobefound) | Product Management | high | Менеджмент продуктов и продуктовые команды. Можно публиковать вакансии и искать работу в чате https://t.me/min |
| [@ya_jobs_pm](https://t.me/ya_jobs_pm) | Product Management | high | Здесь просто крутые PM становятся крутыми PM в Яндексе. Больше вакансий: https://clck.ru/33Y6QD Все каналы Янд |
| [@careerwithh](https://t.me/careerwithh) | Product Management | high | Cервис развития карьеры 💙 https://h.careers/?utm_source=tg_h&utm_medium=bio Оставить заявку → https://t.me/hc |
| [@manager_job_geeklink](https://t.me/manager_job_geeklink) | Architecture / Tech Leadership | high | Title only: Вакансии директоров, менеджеров в IT |
| [@jobfeeds](https://t.me/jobfeeds) | Marketing / SEO / SMM / PR / Ads | high | Агрегатор интересных it вакансий. |
| [@dddwork](https://t.me/dddwork) | Copywriting / Editorial / Content | high | Вакансии в медиасфере, СМИ и digital. Разместить вакансию, стоимость 2000 р: @ENBorisova По вопросам рекламы:  |
| [@vdhl_good](https://t.me/vdhl_good) | Copywriting / Editorial / Content | high | Вакансии в Москве и Санкт-Петербурге в сферах: Медиа, Дизайна, Креатива, Маркетинга, Рекламы и PR. РКН: https: |
| [@video_sound_job](https://t.me/video_sound_job) | Copywriting / Editorial / Content | high | Title only: Вакансии видеомонтаж и звук |
| [@theblueprintcareer](https://t.me/theblueprintcareer) | Copywriting / Editorial / Content | high | Канал издания The Blueprint о карьерных изменениях в креативных индустриях. Разместить вакансию или новость: h |
| [@eth_jobs](https://t.me/eth_jobs) | Web3 / Crypto / Blockchain | medium | No public description (preview disabled). |
| [@bloconomica](https://t.me/bloconomica) | Web3 / Crypto / Blockchain | medium | No public description (preview disabled). |
| [@joboneC](https://t.me/joboneC) | 1C / Bitrix / ERP | high | Вакансии 1С для синьоров № 7322196714 https://t.me/r1job - для джунов и мидлов https://t.me/r1_Management_job  |
| [@univwork](https://t.me/univwork) | Junior / Internship | high | 🤟 Тут розпочинається твоя кар'єра 💼 Вакансії, стажування й кар'єрні можливості для студентів КНУ, КНЕУ, Моги |
| [@hsecareer](https://t.me/hsecareer) | Junior / Internship | high | Центр развития карьеры НИУ ВШЭ: вакансии для студентов, события и советы. Карьерный чат: @hsecareerchat Хотите |
| [@youritjob](https://t.me/youritjob) | Relocation / Jobs Abroad | high | Разместить вакансию или рекламу: @lenkep_HR По спецпроектам: @polly_shu Заявка на поиск сотрудника: @lenkep_ag |
| [@zarubezhom_jobs](https://t.me/zarubezhom_jobs) | Relocation / Jobs Abroad | high | Вакансии от 450+ зарубежных компаний с русскоговорящими фаундерами или командами. Наши читатели уже получили о |
| [@allgigs](https://t.me/allgigs) | General IT / Mixed | high | По будням публикуем подборки проектов, где нужны фрилансеры Помогаем получать оплату от зарубежных клиентов: h |
| [@BoardOutsource](https://t.me/BoardOutsource) | General IT / Mixed | high | Telegram Channel for projects, leads, and resources exchange #1 in Eastern Europe https://boardoutsource.com/  |
| [@myjobit](https://t.me/myjobit) | General IT / Mixed | medium | No public description (preview disabled). |

## 7. How to reproduce

- Raw fetched preview data: `.cache/channels-raw.json` (create with `node scripts/fetch-channel-previews.mjs`).
- Classifier/audit scripts: `scripts/classify-channels.mjs` and `scripts/audit-channels.mjs`.
- Re-run the classifier against the raw cache: `node scripts/classify-channels.mjs`.
- Re-run this audit: `node scripts/audit-channels.mjs`.
