# Channel classification audit

Audit date: 2026-12-12

## What is being verified

1. Every link in `channels.json` appears exactly once in the sorted output.
2. Every role assignment is backed by a visited Telegram preview (title, description or recent posts), not invented.
3. The classifier is deterministic and reproducible from the raw cache.
4. Ambiguous / low-confidence cases are disclosed instead of silently guessed.

## 1. Completeness

- Links in `channels.json`: **484** unique
- Links in `evidence/channels-by-role.json`: **484** (484 unique)
- Active links: **453**
- Dead links: **31**
- Missing links: **0**
- Extra links: **0**

The dead links are not mixed into active role groups. They are verified live and kept in the **Dead / Unavailable** group.

## 2. Evidence coverage

- Active entries with a fetched title: **396/453**
- Active entries with a fetched description: **402/453**
- Active entries with recent post text captured: **340/453**
- Active private invites / folder lists without normal channel metadata: **18**
- Dead entries with a live verification record: **31/31**

Every entry in `evidence/channels-by-role.json` contains `title`, `type`, `confidence`, `evidence` (a snippet of the fetched description or dead-check reason) and `sources`.

## 3. Confidence (active links only)

| Confidence | Channels | Lexically supported by their own name/title/description |
|---|---:|---:|
| high | 440 | 409/434 (94%) |
| medium | 5 | 3/5 (60%) |
| low | 8 | 0/4 (0%) |

Lexical support means the assigned role has at least one explicit keyword in the channel handle/title/description. It is a sanity check, not a substitute for human judgment.

## 3b. Determinism

SHA-256 of `evidence/channels-by-role.json`: `99aa76c150c0f407e7df257ab640d547190b6266129c3cd4f573ad8fb4a728fc`

Re-running the classifier against the same raw cache produced the identical hash, so the output is reproducible and not generated fresh/randomly each time.

## 3c. Dead links verified

The 31 links in the `DEAD CHANNELS` block were re-checked live on 2026-12-12.

| Link | Kind | Live result | Reason |
|---|---|---|---|
| https://t.me/+G6lh0bKJk7gwZGYy | invite | **DEAD** | Invite link exposes no channel name or member count; listed as invalid/expired in channels.json. |
| https://t.me/+kAuaa-w9MdxlMzFi | invite | **DEAD** | Invite link exposes no channel name or member count; listed as invalid/expired in channels.json. |
| https://t.me/+KWPbozpAXp1iMjQy | invite | **DEAD** | Invite link exposes no channel name or member count; listed as invalid/expired in channels.json. |
| https://t.me/algorithms_ru | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/backenddigest | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/Blockchain_geeklink | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/devops_geeklink | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/divanjobs | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/dzen_rabota_digital | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/edtechru | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/hh_vacancy_development | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/hrithub | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/hrstartup_ru | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/inco_works | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/it_career_hub | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/itgrowth | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/itjobsby | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/itjobschina | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/itpm_ru | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/need_a_writer | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/Pentest_AppSec_DevSecOps_jobs | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/product_project_hr_geeklink | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/productsense_ru | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/pythonby | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/pythonpython | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/qa_russia | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/rabota_jobsz | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/runello_rus_engineeringscience | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/testerby | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/testinchina | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |
| https://t.me/vakansii_stagirovki_it | public | **DEAD** | Username does not resolve to a public channel (generic contact page, no subscriber/member count). |

Detection rule: a public username is considered dead when `t.me/<handle>` shows the generic "Telegram: Contact @<handle>" page with no subscriber/member count. An invite link is considered dead when it exposes no channel name and no member count. This matches the manual check that found `@testinchina` not found.

## 4. Live spot-check

A deterministic sample of **40** public channels was re-fetched live. Selection: SHA-256 of the URL, first 40 in hash order.

- Live page still supports the assigned role: **38/40**
- Cached data already supported the role: **37/40**
- Exact title match: **34/40**; exact description match: **33/40**
- Cached title empty, live page now exposes one: **6/40** (not a contradiction)
- Title changed but live text still supports the role: **0/40**
- Needs human review: **2/40**

| Channel | Assigned role | Cached title | Live title | Role supported live |
|---|---|---|---|---|
| [@django_jobs](https://t.me/django_jobs) | Backend | _(empty)_ | django_jobs | yes |
| [@golangjob](https://t.me/golangjob) | Backend | Golang Jobs | Golang Jobs | yes |
| [@jobforphp](https://t.me/jobforphp) | Backend | Job for PHP | Job for PHP | yes |
| [@nodejsjobsfeed](https://t.me/nodejsjobsfeed) | Backend | NodeJS Jobs канал вакансий и резюме | NodeJS Jobs канал вакансий и резюме | yes |
| [@runello_rus_goland](https://t.me/runello_rus_goland) | Backend | Go / Golang Job Offers | Go / Golang Job Offers | yes |
| [@forallmedia](https://t.me/forallmedia) | Copywriting / Editorial / Content | Job for Media & Content | Job for Media & Content | yes |
| [@ml_jobs_kz](https://t.me/ml_jobs_kz) | Data Science / ML / AI | AIMoLdin Jobs (DSML.KZ) | AIMoLdin Jobs (DSML.KZ) | yes |
| [@rabota_v_ii](https://t.me/rabota_v_ii) | Data Science / ML / AI | Работа в ИИ \| Вакансии и резюме в искусственном интеллекте | Работа в ИИ \| Вакансии и резюме в искусственном интеллекте | yes |
| [@DevOpsSRE_Jobs](https://t.me/DevOpsSRE_Jobs) | DevOps / SRE / Sysadmin | DevOps/SRE_Jobs | DevOps/SRE_Jobs | yes |
| [@fordevops](https://t.me/fordevops) | DevOps / SRE / Sysadmin | Job for Sysadmin & DevOps | Job for Sysadmin & DevOps | yes |
| [@angular_jobs_feed](https://t.me/angular_jobs_feed) | Frontend / Web | Angular Jobs — вакансии и резюме | Angular Jobs — вакансии и резюме | yes |
| [@frontend_ru](https://t.me/frontend_ru) | Frontend / Web | _(empty)_ | Frontend_ru | yes |
| [@react_js_jobs](https://t.me/react_js_jobs) | Frontend / Web | React Jobs работа связанная с reactjs проектами | React Jobs работа связанная с reactjs проектами | yes |
| [@runello_rus_frontend](https://t.me/runello_rus_frontend) | Frontend / Web | Frontend Job Offers | Frontend Job Offers | yes |
| [@gamedev_unity_unreal_engine_jobs](https://t.me/gamedev_unity_unreal_engine_jobs) | GameDev | Вакансии GameDev, Unity и Unreal Engine разработчиков | Вакансии GameDev, Unity и Unreal Engine разработчиков | yes |
| [@Jobs_Unity](https://t.me/Jobs_Unity) | GameDev | Работа Unity | Работа Unity | yes |
| [@unity_jobs](https://t.me/unity_jobs) | GameDev | Unity Jobs | Unity Jobs | yes |
| [@codeforbeginners](https://t.me/codeforbeginners) | General IT / Mixed | _(empty)_ | Some | **NO** |
| [@Getitrussia](https://t.me/Getitrussia) | General IT / Mixed | Get IT | Get IT | yes |
| [@itjobs_nocode](https://t.me/itjobs_nocode) | General IT / Mixed | Вайб-кодинг \| No Code | Вайб-кодинг \| No Code | yes |
| [@jobsdevby](https://t.me/jobsdevby) | General IT / Mixed | Работа в ИТ. Сервис вакансий для айтишников | Работа в ИТ. Сервис вакансий для айтишников | yes |
| [@tproger_official](https://t.me/tproger_official) | General IT / Mixed | Типичный программист | Типичный программист | yes |
| [@twcommunity](https://t.me/twcommunity) | General IT / Mixed | Комьюнити | Комьюнити | **NO** |
| [@workadojobs](https://t.me/workadojobs) | General IT / Mixed | Workado \| Віддалена робота для Українців | Workado \| Віддалена робота для Українців | yes |
| [@yuniorapp](https://t.me/yuniorapp) | Junior / Internship | Юниор: стажировки и вакансии для молодых специалистов | Юниор: стажировки и вакансии для молодых специалистов | yes |
| [@teamlead_job_it](https://t.me/teamlead_job_it) | Architecture / Tech Leadership | Вакансии для Lead разработчиков, аналитиков, дизайнеров | Вакансии для Lead разработчиков, аналитиков, дизайнеров | yes |
| [@prwork](https://t.me/prwork) | Marketing / SEO / SMM / PR / Ads | PR-работа | PR-работа | yes |
| [@android_jobs](https://t.me/android_jobs) | Mobile | _(empty)_ | Android JOB | yes |
| [@ios_android_swift_kotlin_jobs](https://t.me/ios_android_swift_kotlin_jobs) | Mobile | UI/ASO дизайнер для мобильных приложений | UI/ASO дизайнер для мобильных приложений | yes |
| [@job_1C_SQL](https://t.me/job_1C_SQL) | 1C / Bitrix / ERP | _(empty)_ | Работа для SQL и 1С специалистов | yes |
| [@products_jobs](https://t.me/products_jobs) | Product Management | Products Jobs — вакансии и аналитика | Products Jobs — вакансии и аналитика | yes |
| [@qa_chillout_jobs](https://t.me/qa_chillout_jobs) | QA / Testing | QA Jobs | QA Jobs | yes |
| [@digitalnomadsdv](https://t.me/digitalnomadsdv) | Relocation / Jobs Abroad | Цифровые кочевники \| Digital Nomads | Цифровые кочевники \| Digital Nomads | yes |
| [@montenegro_it_jobs](https://t.me/montenegro_it_jobs) | Relocation / Jobs Abroad | Montenegro IT Jobs | Montenegro IT Jobs | yes |
| [@rusukrjobs](https://t.me/rusukrjobs) | Relocation / Jobs Abroad | Russian Speaking Jobs | Russian Speaking Jobs | yes |
| [@young_relocate](https://t.me/young_relocate) | Relocation / Jobs Abroad | Relocate - зарубежные вакансии на релокацию и удаленку | Relocate - зарубежные вакансии на релокацию и удаленку | yes |
| [@appsec_job](https://t.me/appsec_job) | Information Security | AppSec & DevSecOps Jobs | AppSec & DevSecOps Jobs | yes |
| [@infosec_work](https://t.me/infosec_work) | Information Security | Вакансии в ИБ \| infosec | Вакансии в ИБ \| infosec | yes |
| [@linux_kal](https://t.me/linux_kal) | Information Security | _(empty)_ | Kali linux \| Кали Линукс | yes |
| [@cryptojobslist](https://t.me/cryptojobslist) | Web3 / Crypto / Blockchain | CryptoJobsList \| Web3 Jobs | CryptoJobsList \| Web3 Jobs | yes |

### Spot-check items needing review

- [@codeforbeginners](https://t.me/codeforbeginners) — assigned **General IT / Mixed**, live title: “Some”, live description: “”
- [@twcommunity](https://t.me/twcommunity) — assigned **General IT / Mixed**, live title: “Комьюнити”, live description: “Новости высоких технологий и полезные советы. Ненавязчиво и только по делу”

## 5. Known limitations

- Role labels are a taxonomy choice. A channel can legitimately belong to two roles; the output stores secondary signals in `tags`.
- Some channels hide their preview. For those, the role is inferred from the handle/name and marked `medium` or `low` confidence when there is no description.
- 31 links in the `DEAD CHANNELS` block were verified dead and moved to the separate **Dead / Unavailable** group; they are not counted as active role matches.
- Two Telegram folder lists (`addlist`) cannot be visited like channels and remain `unknown`.
- A few channels are redirects/placeholders; they are marked `type: redirect`.
- Descriptions can change after the audit date. The live spot-check above shows how stable the fetched data was at audit time.

## 6. Assignments without lexical support

These were assigned from context (e.g. source list, handle, or an explicit taxonomy override) and should be reviewed first:

| Channel | Role | Confidence | Evidence |
|---|---|---|---|
| [@invite:Mwv7DhEPNj5kODMy](https://t.me/invite:Mwv7DhEPNj5kODMy) | Data Science / ML / AI | high | Библиотека машинного обучения и ИИ. |
| [@ProCxxJobs](https://t.me/ProCxxJobs) | Backend | high | Вакансии сообщества pro.* и pro.cxx в частности. Допустимы любые IT-вакансии. Публикация по согласованию с @Al |
| [@supapro](https://t.me/supapro) | Backend | high | supapro.cxx — C++ beginner chat; links to the main @ProCxx chat. |
| [@cpluspluc](https://t.me/cpluspluc) | Backend | high | По всем вопросам- @workakkk РКН: clck.ru/3FmxJF #VRHSZ |
| [@invite:RTziX6XCKy8wOWJi](https://t.me/invite:RTziX6XCKy8wOWJi) | Backend | high | C++ библиотека. |
| [@JobsforDevsandOps](https://t.me/JobsforDevsandOps) | DevOps / SRE / Sysadmin | high | Вакансии для ИТ-инженеров, админов, разработчиков. IT-курсы от Слёрма: https://slurm.io/ Предложить вакансию и |
| [@sysadm_in_job](https://t.me/sysadm_in_job) | DevOps / SRE / Sysadmin | high | Sys-Admin Job — IT job search and offers group. |
| [@invite:iqf_L-lmNhpmMGY0](https://t.me/invite:iqf_L-lmNhpmMGY0) | Product Management | medium | Создаю продукты с людьми и агентами. Пишу про UX, AI и маркетинг. |
| [@pravkiforyou](https://t.me/pravkiforyou) | Copywriting / Editorial / Content | low | Channel "Замечания и правки" links to a private replacement channel. |
| [@joboneC](https://t.me/joboneC) | 1C / Bitrix / ERP | high | Вакансии 1С для синьоров № 7322196714 https://t.me/r1job - для джунов и мидлов https://t.me/r1_Management_job  |
| [@univwork](https://t.me/univwork) | Junior / Internship | high | 🤟 Тут розпочинається твоя кар'єра 💼 Вакансії, стажування й кар'єрні можливості для студентів КНУ, КНЕУ, Моги |
| [@youritjob](https://t.me/youritjob) | Relocation / Jobs Abroad | high | Разместить вакансию или рекламу: @lenkep_HR По спецпроектам: @polly_shu Заявка на поиск сотрудника: @lenkep_ag |
| [@zarubezhom_jobs](https://t.me/zarubezhom_jobs) | Relocation / Jobs Abroad | high | Вакансии от 450+ зарубежных компаний с русскоговорящими фаундерами или командами. Наши читатели уже получили о |
| [@hub_cy](https://t.me/hub_cy) | Relocation / Jobs Abroad | high | Организаторы: @SergTsyp (Сергей Цыпцын) Точка IT-сборки на Кипре, бесконечный нетворкинг плюс топовый контент: |
| [@itkazahstan](https://t.me/itkazahstan) | Relocation / Jobs Abroad | high | Группа для айтишников и прочих работников умственного труда для нетворкинга, коливинга, поиска работы, обмена  |
| [@digitalbroccoli](https://t.me/digitalbroccoli) | Relocation / Jobs Abroad | high | Канал про зарубежный рынок: фриланс, бизнес, творчество. Автор Миля Котлярова — @mkotery Гайды про выход на за |
| [@invite:TUFeUa6ygutAkcEG](https://t.me/invite:TUFeUa6ygutAkcEG) | Relocation / Jobs Abroad | high | Авторский блог. Полезная информация для тех, кто хочет уехать из России. |
| [@budujobs](https://t.me/budujobs) | Career Services / Job Platforms | high | Помогаем строить здоровые отношения с работой Все вакансии: https://budu.jobs Сотрудничество и реклама: @chudi |
| [@allgigs](https://t.me/allgigs) | General IT / Mixed | high | По будням публикуем подборки проектов, где нужны фрилансеры Помогаем получать оплату от зарубежных клиентов: h |
| [@BoardOutsource](https://t.me/BoardOutsource) | General IT / Mixed | high | Telegram Channel for projects, leads, and resources exchange #1 in Eastern Europe https://boardoutsource.com/  |
| [@coding_ru](https://t.me/coding_ru) | General IT / Mixed | high | Чат про программирование, новости индустрии и помощь сообщества. |
| [@itkotiki](https://t.me/itkotiki) | General IT / Mixed | medium | Only "Channel created" and a photo update; description is vague. |
| [@invite:jMXUgGA-8NdlMWIy](https://t.me/invite:jMXUgGA-8NdlMWIy) | General IT / Mixed | high | Подборка всех каналов Tproger в Telegram. |
| [@nuancesprog](https://t.me/nuancesprog) | General IT / Mixed | high | Любые вопросы по сотрудничеству: @ramilkr Если нужен токен: https://telega.in/c/nuancesprog NOP::Humor - https |
| [@techrocks](https://t.me/techrocks) | General IT / Mixed | high | Официальный телеграм-канал сайта techrocks.ru По вопросам рекламы: @aldrson РКН: https://clck.ru/3R3tTP |
| [@twcommunity](https://t.me/twcommunity) | General IT / Mixed | high | Новости высоких технологий и полезные советы. Ненавязчиво и только по делу |
| [@itvdn1](https://t.me/itvdn1) | General IT / Mixed | high | 🧑‍💻 Відео курси з програмування від новачка до професіонала 👇🏻 Основні напрямки навчання: 🔸 C#/.NET 🔸 Fr |
| [@kata_academy](https://t.me/kata_academy) | General IT / Mixed | high | Не открывается ссылка? Три точки ➡️ открыть в браузере Для тех, кто изучает Java, Frontend, GO (Golang) и QA.  |
| [@codeforbeginners](https://t.me/codeforbeginners) | General IT / Mixed | low | Only "Channel created" / live title "Some" — empty placeholder. |
| [@freelance_vacancy](https://t.me/freelance_vacancy) | General IT / Mixed | low | Only "Channel created" — empty placeholder. |
| [@startupkitchen](https://t.me/startupkitchen) | General IT / Mixed | low | Only "Channel created" — empty placeholder. |

## 7. How to reproduce

- Raw fetched preview data: `C:/Users/marug/AppData/Local/Temp/opencode/channels-raw.json`.
- Classifier/audit scripts: `C:/Users/marug/AppData/Local/Temp/opencode/classify.mjs` and `channels-audit.mjs`.
- Re-run the classifier against the raw cache: `node C:/Users/marug/AppData/Local/Temp/opencode/classify.mjs`.
- Re-run this audit: `node C:/Users/marug/AppData/Local/Temp/opencode/channels-audit.mjs`.
