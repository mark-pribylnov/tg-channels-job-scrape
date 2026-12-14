# Выборка сервисов №2: 40 строк и что за каждой ссылкой

Собрана 2026-12-15 командой `node scripts/find-services.mjs --sample 40 --out evidence/services-sample-2.md`
после повторного майнинга с правилами BL-12, BL-13 и BL-14. Это первые 40 подходящих
кандидатов в порядке `id`; все они — Telegram-боты.

Проверка 2026-12-15: карточки `t.me` прочитаны, боты проверены через `/start` с текущей
сессии (`scripts/check-services.mjs`).

Зачем отправляли `/start`: у многих ботов карточка `t.me` пустая или не объясняет, что бот
делает. `/start` — это кнопка «Старт» в Telegram-боте. Проверка нажала её с вашей текущей
сессии, чтобы увидеть, отвечает ли бот и что он пишет. Сообщение приходит боту от вашего
аккаунта; проверка ничего не публикует и ни на что не подписывает. Результат по этой выборке:
37 из 40 ботов ответили, 3 не ответили после двух попыток (`@fogel_freelance_bot`,
`@gotoChannelBot`, `@qa_jobs_bot`). Ответы сохранены в `data/services.json` в поле `botCheck`
(текст ответа обрезан до 200 символов). Если бот не ответил или карточка пустая, это указано
в строке.

Как читать:

- **Что там** — что реально написано в карточке бота и/или что бот ответил на `/start`.
- **Моя проверка** — годится ли это в справочник «сервисы для поиска работы».
- **Моя рекомендация** — мнение агента на момент проверки; окончательное решение — ваше.
- **Статус** — `принято` или `отклонено` по вашему решению; ваш комментарий сохранён рядом.

Полезное — сервис, которым пользуется соискатель: доска вакансий, поиск работы и главное —
размещение своего резюме. Не полезное — бот, который размещает только вакансии для
работодателей; рекламный или справочный бот канала; бот поддержки; воронка курса или
карьерного консультанта; платная менторская помощь; лотерея; магазин; мёртвый или
неработающий бот.

---

1. **[@bonusforallbot](https://t.me/bonusforallbot)** — `bot-bonusforallbot`
   - Что там: карточка «Бонусы для всех» — розыгрыш призов от спонсоров; ответ на `/start` — та же лотерея.
   - Источник: [@it_vac](https://t.me/it_vac), пост: https://t.me/it_vac/6083; [@it_vac](https://t.me/it_vac), пост: https://t.me/it_vac/6132.
   - Моя проверка: лотерея и заработок на опросах, не поиск работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

2. **[@bonusforsponsorsw_bot](https://t.me/bonusforsponsorsw_bot)** — `bot-bonusforsponsorsw-bot`
   - Что там: карточка «Бонусы от спонсоров» — тот же розыгрыш; ответ на `/start` — лотерея.
   - Источник: [@it_vac](https://t.me/it_vac), пост: https://t.me/it_vac/6124.
   - Моя проверка: лотерея, не поиск работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

3. **[@fogel_freelance_bot](https://t.me/fogel_freelance_bot)** — `bot-fogel-freelance-bot`
   - Что там: карточка «Фогель про фриланс» — «жми СТАРТ и начнём путешествие в мир счастливого фриланса»; на `/start` не ответил после 2 попыток.
   - Источник: [@jc_it](https://t.me/jc_it), пост: https://t.me/jc_it/7520; [@theyseeku_it](https://t.me/theyseeku_it), пост: https://t.me/theyseeku_it/6022.
   - Моя проверка: похоже на воронку про заработок на фрилансе, не сервис поиска работы; бот не отвечает.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

4. **[@gotoChannelBot](https://t.me/gotoChannelBot)** — `bot-gotochannelbot`
   - Что там: карточка «Переход по ссылке» без описания; на `/start` не ответил после 2 попыток.
   - Источник: [@evacuatejobs](https://t.me/evacuatejobs), пост: https://t.me/evacuatejobs/6976.
   - Моя проверка: технический бот для перехода по ссылке, не поиск работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

5. **[@inneravito_bot](https://t.me/inneravito_bot)** — `bot-inneravito-bot`
   - Что там: карточка «Владимир Иннер | Заработок в онлайне»; ответ на `/start` — рассказ о заработке на рекламе и объявлениях на Авито.
   - Источник: [@jc_it](https://t.me/jc_it), пост: https://t.me/jc_it/7548; [@theyseeku_it](https://t.me/theyseeku_it), пост: https://t.me/theyseeku_it/6033.
   - Моя проверка: продажа курса/наставничества по заработку на Авито, не вакансии.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

6. **[@invoice2026bot](https://t.me/invoice2026bot)** — `bot-invoice2026bot`
   - Что там: карточка «Выйди на зарубежный фриланс в 2026» — гайд по выходу на зарубежный фриланс и оплаты; ответ на `/start` — «Automation powered by Manychat».
   - Источник: [@digitalbroccoli](https://t.me/digitalbroccoli), bio: https://t.me/digitalbroccoli.
   - Моя проверка: продающий бот про выход на фриланс, не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

7. **[@kanbyy_bot](https://t.me/kanbyy_bot)** — `bot-kanbyy-bot`
   - Что там: карточка «Канбан Канбаныч» без описания; ответ на `/start` — «Хэллоу!».
   - Источник: [@devs_it](https://t.me/devs_it), пост: https://t.me/devs_it/6082; [@itjobs_nocode](https://t.me/itjobs_nocode), пост: https://t.me/itjobs_nocode/3999; [@job_react](https://t.me/job_react), пост: https://t.me/job_react/6000; [@JScript_jobs](https://t.me/JScript_jobs), пост: https://t.me/JScript_jobs/6265.
   - Моя проверка: непонятный бот без признаков сервиса поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

8. **[@marieinhrlandbot](https://t.me/marieinhrlandbot)** — `bot-marieinhrlandbot`
   - Что там: карточка «Marie HR - vacancy application»; ответ на `/start` — просьба заполнить короткую форму для отклика на вакансию.
   - Источник: [@evacuatejobs](https://t.me/evacuatejobs), пост: https://t.me/evacuatejobs/6962.
   - Моя проверка: бот для отклика на одну конкретную вакансию, а не каталог или размещение резюме.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

9. **[@MPdesigns_bot](https://t.me/MPdesigns_bot)** — `bot-mpdesigns-bot`
   - Что там: карточка «Размещение | Фриланс»; ответ на `/start` — «Здесь вы можете разместить своё резюме или вакансию в следующих каналах…», помогает также бесплатный бот @Resume_help_bot.
   - Источник: [@Designs_job](https://t.me/Designs_job), bio: https://t.me/Designs_job.
   - Канал/место: [@Designs_job](https://t.me/Designs_job) (канал, где публикуется резюме).
   - Моя проверка: да, размещение резюме и вакансий; бот отвечает.
   - Моя рекомендация: да (`posting` или `resume`).
   - Статус: **принято** (ваше решение) — «да».

10. **[@nastya_careerspace_bot](https://t.me/nastya_careerspace_bot)** — `bot-nastya-careerspace-bot`
    - Что там: карточка «Найти работу с careerspace»; ответ на `/start` — карьерная поддержка и помощь в поиске работы.
    - Источник: [@careerspace](https://t.me/careerspace), bio: https://t.me/careerspace.
    - Моя проверка: карьерная поддержка/консультации, подходит для раздела карьерных сервисов; может быть платной.
    - Моя рекомендация: да (`community`).
    - Статус: **отклонено** (ваше решение) — «нет: это не размещение вакансии, а сбор данных карьерному консультанту — часть воронки».

11. **[@negotiator_connector_bot](https://t.me/negotiator_connector_bot)** — `bot-negotiator-connector-bot`
    - Что там: карточка «Peregovorshik bot» — вопросы и реклама, разработка ботов на заказ; ответ на `/start` — связь с администрацией канала и информация о размещении вакансии/рекламы.
    - Источник: [@jobs_in_it_remoute](https://t.me/jobs_in_it_remoute), bio: https://t.me/jobs_in_it_remoute.
    - Моя проверка: бот связи и рекламы канала, не самостоятельный сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

12. **[@netvorking_bot](https://t.me/netvorking_bot)** — `bot-netvorking-bot`
    - Что там: карточка «Dream works | Вакансии» — «помогу разместить вакансию и найти работников»; ответ на `/start` — «⏸️ Этот бот сейчас на паузе».
    - Источник: [@Dorogoj_redaktor_Teksty](https://t.me/Dorogoj_redaktor_Teksty), bio: https://t.me/Dorogoj_redaktor_Teksty.
    - Моя проверка: бот на паузе, воспользоваться нельзя.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

13. **[@NiceJobs_bot](https://t.me/NiceJobs_bot)** — `bot-nicejobs-bot`
    - Что там: карточка «JOBS ROBOT | Поиск вакансий»; ответ на `/start` — подписаться на каналы и бот начнёт присылать до 50 удалённых вакансий и фриланс-заказов. Размещение рекламы/вакансии — через @call_saulz, не через этого бота.
    - Источник: [@job_pythonz](https://t.me/job_pythonz), bio: https://t.me/job_pythonz.
    - Моя проверка: лента вакансий по подписке; разместить своё резюме в боте нельзя.
    - Моя рекомендация: спорно — решайте, считать ли полезной ленту вакансий без размещения резюме.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

14. **[@nomadjobsbot](https://t.me/nomadjobsbot)** — `bot-nomadjobsbot`
    - Что там: карточка «nomad» без описания; ответ на `/start` — «напишите вопрос, мы ответим» (создан через @LivegramBot).
    - Источник: [@nomadjobs](https://t.me/nomadjobs), bio: https://t.me/nomadjobs.
    - Моя проверка: бот обратной связи канала, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

15. **[@om_assistant_robot](https://t.me/om_assistant_robot)** — `bot-om-assistant-robot`
    - Что там: карточка «Бот-Помощник ОМ | Антон Назаров» — помощник сообщества «Осознанная Меркантильность»; ответ на `/start` — помощь в трудоустройстве и зарплатном росте в IT, материалы сообщества.
    - Источник: [@refer_me_it](https://t.me/refer_me_it), bio: https://t.me/refer_me_it.
    - Моя проверка: бот карьерного сообщества и помощи в трудоустройстве, к разделу `community` подходит.
    - Моя рекомендация: да (`community`).
    - Статус: **отклонено** (ваше решение) — «нет: там нельзя оставить резюме».

16. **[@other_digital_bot](https://t.me/other_digital_bot)** — `bot-other-digital-bot`
    - Что там: карточка «Влад Пурвиньш» — канал @million_on_freelance; ответ на `/start` — история о заработке на фрилансе и сборке чат-ботов.
    - Источник: [@jc_it](https://t.me/jc_it), пост: https://t.me/jc_it/7535; [@jc_it](https://t.me/jc_it), пост: https://t.me/jc_it/7544; [@theyseeku_it](https://t.me/theyseeku_it), пост: https://t.me/theyseeku_it/6027; [@theyseeku_it](https://t.me/theyseeku_it), пост: https://t.me/theyseeku_it/6031.
    - Моя проверка: продающий бот про заработок на ботах, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

17. **[@perezvonyubot](https://t.me/perezvonyubot)** — `bot-perezvonyubot`
    - Что там: карточка «Промопоиск — размещение вакансий для бизнеса»; ответ на `/start` — размещение вакансий в сети каналов, цена от 500 ₽. Связанный канал @horseatwork живой (пост 2026-12-14, около 20 постов в месяц).
    - Источник: [@perezvonyu](https://t.me/perezvonyu), bio: https://t.me/perezvonyu.
    - Моя проверка: да, платное размещение вакансий; бот отвечает.
    - Моя рекомендация: да (`posting`).
    - Статус: **отклонено** (ваше решение) — «нет: там размещают вакансии для работодателей, а нам нужно размещать резюме».

18. **[@pr_job_bot](https://t.me/pr_job_bot)** — `bot-pr-job-bot`
    - Что там: карточка «PR-работа»; ответ на `/start` — редакция канала «PR-работа» принимает вакансии для пиарщиков, условия размещения по сообщению.
    - Источник: [@prwork](https://t.me/prwork), bio: https://t.me/prwork.
    - Моя проверка: да, размещение вакансий в нише PR; бот отвечает.
    - Моя рекомендация: да (`posting`).
    - Статус: **отклонено** (ваше решение) — «нет: там размещают вакансии для работодателей, а нам нужно размещать резюме».

19. **[@PremiumBot](https://t.me/PremiumBot)** — `bot-premiumbot`
    - Что там: карточка «Premium Bot» — покупка Telegram Premium и подарков; ответ на `/start` — счёт на оплату Premium.
    - Источник: [@job_java](https://t.me/job_java), bio: https://t.me/job_java.
    - Моя проверка: магазин Telegram Premium, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

20. **[@qa_jobs_bot](https://t.me/qa_jobs_bot)** — `bot-qa-jobs-bot`
    - Что там: карточка `qa_jobs_bot` — «Этот бот модерируется поддержкой, мы ждем Ваши вакансии»; на `/start` не ответил после 2 попыток. Связанный канал @qa_chillout — последний пост 2026-11-19, около 1 поста в месяц.
    - Источник: [@qa_chillout_jobs](https://t.me/qa_chillout_jobs), bio: https://t.me/qa_chillout_jobs.
    - Моя проверка: задуман как бот для вакансий QA, но на `/start` не отвечает; канал живой, но публикует редко.
    - Моя рекомендация: нет (бот не отвечает).
    - Статус: **отклонено** (ваше решение) — «нет».

21. **[@RD_adsbot](https://t.me/RD_adsbot)** — `bot-rd-adsbot`
    - Что там: карточка «Работодром | Реклама» — бот для размещения рекламы в сети @rabotodrom; ответ на `/start` — рекламные условия.
    - Источник: [@textodromo](https://t.me/textodromo), bio: https://t.me/textodromo.
    - Моя проверка: рекламный бот, не поиск работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

22. **[@RD_vacbot](https://t.me/RD_vacbot)** — `bot-rd-vacbot`
    - Что там: карточка «Работодром | Вакансии»; ответ на `/start` — бот для размещения вакансий в каналах проекта «Работодром» с 2020 года. Связанный канал @rabotodrom — последний пост 2024-07-22, 875 дней назад.
    - Источник: [@textodromo](https://t.me/textodromo), bio: https://t.me/textodromo.
    - Моя проверка: бот отвечает и умеет размещать вакансии, но основной связанный канал @rabotodrom давно молчит; при этом @textodromo из сети активен.
    - Моя рекомендация: спорно — решайте, считать ли сеть живой из-за @textodromo или отклонять из-за молчащего @rabotodrom.
    - Статус: **отклонено** (ваше решение) — «нет: ссылка ведёт в канал с вакансиями, а последняя запись там 2 года назад».

23. **[@rumaleksandr_bot](https://t.me/rumaleksandr_bot)** — `bot-rumaleksandr-bot`
    - Что там: карточка «Александр Румянцев | Нейросети»; ответ на `/start` — продающий текст про заработок на AI-контенте.
    - Источник: [@backend_frontend_jobs](https://t.me/backend_frontend_jobs), пост: https://t.me/backend_frontend_jobs/1045; [@juniors_intern_developers](https://t.me/juniors_intern_developers), пост: https://t.me/juniors_intern_developers/1762.
    - Моя проверка: продающий бот про заработок на AI-контенте, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

24. **[@RunelloBot](https://t.me/RunelloBot)** — `bot-runellobot`
    - Что там: карточка «Runello» — сервис поиска работы; ответ на `/start` — «для использования необходимо установить username в настройках Telegram» (это ограничение нашего аккаунта, не признак мёртвого бота).
    - Источник: [@runello_rus_goland](https://t.me/runello_rus_goland), bio: https://t.me/runello_rus_goland; [@runello_rus_javascript](https://t.me/runello_rus_javascript), bio: https://t.me/runello_rus_javascript; [@runello_rus_html](https://t.me/runello_rus_html), bio: https://t.me/runello_rus_html; [@runello_rus_typescript](https://t.me/runello_rus_typescript), bio: https://t.me/runello_rus_typescript; [@runello_rus_mobileappdevelopment](https://t.me/runello_rus_mobileappdevelopment), bio: https://t.me/runello_rus_mobileappdevelopment; [@runello_rus_c](https://t.me/runello_rus_c), bio: https://t.me/runello_rus_c.
    - Канал/место: [@runello_rus_goland](https://t.me/runello_rus_goland), [@runello_rus_javascript](https://t.me/runello_rus_javascript), [@runello_rus_html](https://t.me/runello_rus_html), [@runello_rus_typescript](https://t.me/runello_rus_typescript), [@runello_rus_mobileappdevelopment](https://t.me/runello_rus_mobileappdevelopment), [@runello_rus_c](https://t.me/runello_rus_c); сайт: https://runello.ru.
    - Моя проверка: да, загрузка резюме и подбор вакансий; бот отвечает.
    - Моя рекомендация: да (`ai-search` или `resume`).
    - Статус: **принято** (ваше решение) — «да: хороший вариант; добавить его канал, где будет размещаться резюме».

25. **[@RUST_CG_Feedback_bot](https://t.me/RUST_CG_Feedback_bot)** — `bot-rust-cg-feedback-bot`
    - Что там: карточка «RUST CG Feedback 🤖» — бот-помощник Рустама Аразова; ответ на `/start` — информация о каналах, рекламе, вакансиях и авторе.
    - Источник: [@cgfreelance](https://t.me/cgfreelance), bio: https://t.me/cgfreelance.
    - Моя проверка: бот для объявлений и рекламы канала, не самостоятельный сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

26. **[@ryazalexey_bot](https://t.me/ryazalexey_bot)** — `bot-ryazalexey-bot`
    - Что там: карточка «Алексей Рязанов | Нейросети»; ответ на `/start` — продающий текст про заработок на AI-контенте.
    - Источник: [@juniors_rabota_jobs](https://t.me/juniors_rabota_jobs), пост: https://t.me/juniors_rabota_jobs/3428.
    - Моя проверка: продающий бот про заработок на AI-контенте, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

27. **[@shortcut_sh_bot](https://t.me/shortcut_sh_bot)** — `bot-shortcut-sh-bot`
    - Что там: карточка «ШОРТКАТ: Java» — «бот для быстрого роста между грейдами с помощью лучших разработчиков из Яндекса, Avito…»; ответ на `/start` — менторская программа: менторство, заявка на мок-интервью, анонсы эфиров.
    - Источник: [@Remoteit](https://t.me/Remoteit), пост: https://t.me/Remoteit/14252.
    - Моя проверка: подготовка к собеседованиям и менторство для Java-разработчиков, к справочнику подходит.
    - Моя рекомендация: да (`interview` или `community`).
    - Статус: **отклонено** (ваше решение) — «нет: это менторы, платная помощь; таких легко найти, это не interview и не community».

28. **[@slashdbot](https://t.me/slashdbot)** — `bot-slashdbot`
    - Что там: карточка «Модератор /designer» — бот для модерации сети чатов @slashdesigner; ответ на `/start` — статус пользователя и разблокировка.
    - Источник: [@figmachat](https://t.me/figmachat), bio: https://t.me/figmachat.
    - Моя проверка: модератор чатов, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

29. **[@studyqa_questions_bot](https://t.me/studyqa_questions_bot)** — `bot-studyqa-questions-bot`
    - Что там: карточка «Сотрудничество и реклама Стадика» — приём заявок на рекламу и сотрудничество с @studyqa; ответ на `/start` — приём вопросов в поддержку StudyQA.
    - Источник: [@studyqa](https://t.me/studyqa), bio: https://t.me/studyqa.
    - Моя проверка: рекламно-справочный бот канала об учёбе за рубежом, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

30. **[@studyqasupportbot](https://t.me/studyqasupportbot)** — `bot-studyqasupportbot`
    - Что там: карточка «Стадика: бот поддержки» — вопросы о поступлении, курсах и оплате; ответ на `/start` — приём вопросов.
    - Источник: [@studyqa](https://t.me/studyqa), bio: https://t.me/studyqa.
    - Моя проверка: бот поддержки образовательного сервиса, не поиск работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

31. **[@SysadminJobsBot](https://t.me/SysadminJobsBot)** — `bot-sysadminjobsbot`
    - Что там: карточка `sysadmin_jobs_bot` без описания; ответ на `/start` — «Хотите создать своего бота? Вам сюда: @Manybot» (заглушка).
    - Источник: [@sysadmin_jobs](https://t.me/sysadmin_jobs), bio: https://t.me/sysadmin_jobs.
    - Моя проверка: вместо публикации вакансий бот отвечает заглушкой Manybot; пользоваться им нельзя.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

32. **[@teambuilding_helper_bot](https://t.me/teambuilding_helper_bot)** — `bot-teambuilding-helper-bot`
    - Что там: карточка «teambuilding» — «Бот отбора кандидатов»; ответ на `/start` — «Выберите вакансию:».
    - Источник: [@myresume_ru](https://t.me/myresume_ru), пост: https://t.me/myresume_ru/15496.
    - Моя проверка: бот отбора кандидатов на конкретную вакансию работодателя, не сервис для соискателя.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

33. **[@theyseekuADS_bot](https://t.me/theyseekuADS_bot)** — `bot-theyseekuads-bot`
    - Что там: карточка «Реклама в Finder» — поддержка по размещению рекламы в сети Telegram-каналов Finder; ответ на `/start` — выбор канала для условий размещения. Связанный канал @theyseeku живой (пост 2026-12-14, около 20 постов в месяц).
    - Источник: [@jc_it](https://t.me/jc_it), bio: https://t.me/jc_it; [@theyseeku_it](https://t.me/theyseeku_it), bio: https://t.me/theyseeku_it; [@jobscode_infull](https://t.me/jobscode_infull), bio: https://t.me/jobscode_infull.
    - Моя проверка: рекламный бот, не поиск работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

34. **[@tvoimarketbonus_bot](https://t.me/tvoimarketbonus_bot)** — `bot-tvoimarketbonus-bot`
    - Что там: карточка «Дoxoд на заданиях»; ответ на `/start` — доход на опросах и заданиях от «платформ-гигантов».
    - Источник: [@it_vac](https://t.me/it_vac), пост: https://t.me/it_vac/6074; [@it_vac](https://t.me/it_vac), пост: https://t.me/it_vac/6089.
    - Моя проверка: заработок на опросах, не поиск работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

35. **[@unilecsBot](https://t.me/unilecsBot)** — `bot-unilecsbot`
    - Что там: карточка «UniLecsBot» — официальный бот канала @Unilecs; ответ на `/start` — «Чем я могу вам помочь?».
    - Источник: [@unilecs](https://t.me/unilecs), bio: https://t.me/unilecs.
    - Моя проверка: справочный бот канала о программировании, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

36. **[@unity_jobs_bot](https://t.me/unity_jobs_bot)** — `bot-unity-jobs-bot`
    - Что там: карточка «Unity Jobs Bot» — помогает публиковать вакансии в канале @unity_jobs; ответ на `/start` — можно отправить описание вакансии одним сообщением, модератор проверит.
    - Источник: [@unity_jobs](https://t.me/unity_jobs), bio: https://t.me/unity_jobs.
    - Моя проверка: да, бесплатное размещение вакансий для Unity-разработчиков; бот отвечает.
    - Моя рекомендация: да (`posting`, роль `gamedev`).
    - Статус: **отклонено** (ваше решение) — «нет: там размещают вакансии для работодателей, а нам нужно размещать резюме».

37. **[@vitya_tih_bot](https://t.me/vitya_tih_bot)** — `bot-vitya-tih-bot`
    - Что там: карточка «Витя Тихомиров» — канал @vitya_tehspec; ответ на `/start` — продающий текст про заработок на нейросетях.
    - Источник: [@jc_it](https://t.me/jc_it), пост: https://t.me/jc_it/7535; [@theyseeku_it](https://t.me/theyseeku_it), пост: https://t.me/theyseeku_it/6027.
    - Моя проверка: продающий бот про заработок на нейросетях, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

38. **[@VladimirBozhko_bot](https://t.me/VladimirBozhko_bot)** — `bot-vladimirbozhko-bot`
    - Что там: карточка «Владимир про фриланс»; ответ на `/start` — рассказ о фрилансе и сборке чат-ботов для бизнеса.
    - Источник: [@jc_it](https://t.me/jc_it), пост: https://t.me/jc_it/7520; [@theyseeku_it](https://t.me/theyseeku_it), пост: https://t.me/theyseeku_it/6022.
    - Моя проверка: продающий бот про заработок на фрилансе, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

39. **[@vsetisupport_bot](https://t.me/vsetisupport_bot)** — `bot-vsetisupport-bot`
    - Что там: карточка «СЕТИ - техподдержка» — вопросы по работе сервиса; ответ на `/start` — «напишите свой вопрос, вам ответят».
    - Источник: [@design_jobs_uxui](https://t.me/design_jobs_uxui), bio: https://t.me/design_jobs_uxui; [@it_vakansii_jobs](https://t.me/it_vakansii_jobs), bio: https://t.me/it_vakansii_jobs; [@juniors_rabota_jobs](https://t.me/juniors_rabota_jobs), bio: https://t.me/juniors_rabota_jobs; [@backend_frontend_jobs](https://t.me/backend_frontend_jobs), bio: https://t.me/backend_frontend_jobs.
    - Моя проверка: бот поддержки, а не сервис поиска работы; сам vseti.app живёт отдельной записью, если понадобится.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

40. **[@Workprice_bot](https://t.me/Workprice_bot)** — `bot-workprice-bot`
    - Что там: карточка «Реклама ФРИЛАНС»; ответ на `/start` — прайс на рекламу в каналах «ФРИЛАНС», «Вакансии Live», «IT VACANCIES».
    - Источник: [@vakansii_it](https://t.me/vakansii_it), bio: https://t.me/vakansii_it.
    - Моя проверка: рекламный прайс-бот канала, не сервис поиска работы.
    - Моя рекомендация: нет.
    - Статус: **отклонено** (ваше решение) — «нет; рекомендация подтверждена».

---

Итог: выборка собрана 2026-12-15, 40 строк, все — боты. Полезными признаны **2 из 40**:
№9 `@MPdesigns_bot` и №24 `@RunelloBot` (точность 5%). Остальные 38 отклонены; они внесены в
`data/services.json` как `rejected` и в `evidence/removed-services.json`, чтобы майнер больше
их не предлагал. Разметка сохранена в `evidence/services-sample-2.json`.

