# Выборка сервисов №3: 40 строк и что за каждой ссылкой

Собрана 2026-12-15 командой `node scripts/find-services.mjs --sample 40 --out evidence/services-sample-3.md`
после разбора второй выборки. Это первые 40 подходящих кандидатов в порядке `id`; все они — сайты.

Проверка 2026-12-15: каждая страница открыта заново; для недоступных страниц ниже указано, что
именно ответил сайт (403, ошибка сети, перенаправление). Если у сервиса есть ссылка на канал или
другой ресурс для публикации, она проверена на живость.

Как читать:

- **Что там** — что реально отдаёт страница (заголовок, описание, содержимое).
- **Моя проверка** — годится ли это в справочник «сервисы для поиска работы».
- **Моя рекомендация** — мнение агента на момент проверки; окончательное решение — ваше.
- **Статус** — `ожидает` до вашего «полезно / нет»; ваши комментарии сохраняются здесь рядом.

Полезное — сервис, которым пользуется соискатель: доска вакансий и поиск работы, размещение
своего резюме. Не полезное — сервис только для работодателей (размещение вакансий), реклама,
медиа, блог, обучение, сообщество без поиска работы, личное резюме или одна вакансия, реестр РКН,
недоступный сайт.

---

1. **[buymeacoffee.com](https://buymeacoffee.com/itconnect)** — `buymeacoffee-com-itconnect`
   - Что там: Страница не открылась при автопроверке (ошибка сети); в описании канала @itconnectbelgrade — «Поддержать» со ссылкой на Buymeacoffee.
   - Источник: [@itconnectbelgrade](https://t.me/itconnectbelgrade), bio: https://t.me/itconnectbelgrade.
   - Моя проверка: Это страница сбора донатов для IT-комьюнити в Белграде, а не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

2. **[bvvc-portal.ru](https://bvvc-portal.ru)** — `bvvc-portal-ru`
   - Что там: Страница открылась и перенаправила на /reference; это личное резюме и портфолио Владислава Безрука, Middle/Middle+ Frontend Developer.
   - Источник: [@angular_jobs_feed](https://t.me/angular_jobs_feed), пост: https://t.me/angular_jobs_feed/2182.
   - Моя проверка: Личный сайт-портфолио из поста с резюме, не сервис.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

3. **[chatgpt.com](https://chatgpt.com)** — `chatgpt-com`
   - Что там: ChatGPT — чат-бот с искусственным интеллектом; при автопроверке сайт вернул 403.
   - Источник: [@Job_IT_Junior](https://t.me/Job_IT_Junior), пост: https://t.me/Job_IT_Junior/10900.
   - Моя проверка: AI-чат, а не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

4. **[choicy.work](https://choicy.work)** — `choicy-work`
   - Что там: Карточка «ChoicyWork — Senior IT & Digital Jobs Worldwide»: «Discover senior IT and digital jobs worldwide. Apply via Choicy.Work».
   - Источник: [@choicy_work](https://t.me/choicy_work), bio: https://t.me/choicy_work.
   - Моя проверка: Сайт-доска вакансий для senior IT/digital; отклик через сайт. Страница грузится скриптом, загрузку резюме по ней не проверить.
   - Моя рекомендация: да (`boards`).
   - Статус: **отклонено** (ваше решение) — «нет: зарубежные вакансии».

5. **[cisoclub.ru](https://cisoclub.ru/about)** — `cisoclub-ru-about`
   - Что там: При автопроверке сайт вернул 403; в описании канала @cisoclub — медиа для специалистов по кибербезопасности и IT, «Подробнее о нас».
   - Источник: [@cisoclub](https://t.me/cisoclub), bio: https://t.me/cisoclub.
   - Моя проверка: Медиа о кибербезопасности, не поиск работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

6. **[cjl.ist](https://cjl.ist/post-jobs)** — `cjl-ist-post-jobs`
   - Что там: Ссылка cjl.ist/post-jobs перенаправляет на сайт CryptoJobsList; в описании канала @cryptojobslist она подписана «post jobs» (для работодателей).
   - Источник: [@cryptojobslist](https://t.me/cryptojobslist), bio: https://t.me/cryptojobslist.
   - Моя проверка: Страница размещения вакансий для работодателей; сама доска CryptoJobsList проверяется отдельной строкой №9.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

7. **[claude.ai](https://claude.ai)** — `claude-ai`
   - Что там: Claude — AI-ассистент Anthropic; в текущем регионе страница отвечает «App unavailable in region».
   - Источник: [@Job_IT_Junior](https://t.me/Job_IT_Junior), пост: https://t.me/Job_IT_Junior/10900.
   - Моя проверка: AI-чат, а не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

8. **[connectablejobs.com](https://connectablejobs.com)** — `connectablejobs-com`
   - Что там: Карточка «Connectable Jobs | Найм русскоязычных IT-специалистов»: «Разместите вакансию в Telegram-каналах, где 130 000+ русскоязычных IT-специалистов…». В описании канала — «Разместить вакансию».
   - Источник: [@zarubezhom_jobs](https://t.me/zarubezhom_jobs), bio: https://t.me/zarubezhom_jobs.
   - Моя проверка: Площадка для найма и размещения вакансий работодателями; размещения резюме соискателем не видно.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

9. **[cryptojobslist.com](https://cryptojobslist.com)** — `cryptojobslist-com`
   - Что там: CryptoJobsList — доска вакансий в крипте и web3: сотни вакансий, отклики, раздел Talent; в описании канала — бот для вопросов о вакансиях и резюме.
   - Источник: [@cryptojobslist](https://t.me/cryptojobslist), bio: https://t.me/cryptojobslist.
   - Канал/место: [@cryptojobslist](https://t.me/cryptojobslist).
   - Моя проверка: Доска вакансий для соискателей; страница и каталог живые.
   - Моя рекомендация: да (`boards`).
   - Статус: **принято** (ваше решение) — «да, оставить».

10. **[designed-to-scale.vercel.app](https://designed-to-scale.vercel.app)** — `designed-to-scale-vercel-app`
   - Что там: Интерактивный курс по system design: анимированные схемы load balancing, caching, sharding и других тем.
   - Источник: [@Job_IT_Junior](https://t.me/Job_IT_Junior), пост: https://t.me/Job_IT_Junior/10853.
   - Моя проверка: Обучающий курс, не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

11. **[digitalhr.ru](https://digitalhr.ru)** — `digitalhr-ru`
   - Что там: DigitalHR — агентство подбора IT и digital специалистов: «Помогаем находить редких и сильных специалистов», услуги «Найти разработчиков», «Найти дизайн-специалистов».
   - Источник: [@digital_hr](https://t.me/digital_hr), bio: https://t.me/digital_hr.
   - Моя проверка: Рекрутинговое агентство для работодателей, не сервис для соискателя.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

12. **[discord.com](https://discord.com/invite/mx5tjevvQd)** — `discord-com-invite-mx5tjevvqd`
   - Что там: Discord-сервер «Aditya Thakur’s Server» на 2033 участника; в описании канала @flutterroles — «Posting Internship/Job opportunities in Flutter. Join us on Discord».
   - Источник: [@flutterroles](https://t.me/flutterroles), bio: https://t.me/flutterroles.
   - Моя проверка: Discord-чат сообщества для обмена вакансиями, не сервис поиска работы с размещением резюме.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

13. **[elixirjobs.net](https://elixirjobs.net)** — `elixirjobs-net`
   - Что там: Elixir Jobs — доска вакансий для Elixir-разработчиков: поиск вакансий, публикация предложений работодателями, Telegram-канал с вакансиями.
   - Источник: [@elixir_jobs](https://t.me/elixir_jobs), bio: https://t.me/elixir_jobs.
   - Канал/место: [@elixir_jobs](https://t.me/elixir_jobs).
   - Моя проверка: Нишевая доска вакансий для соискателей Elixir; страница живая.
   - Моя рекомендация: да (`boards`).
   - Статус: **принято** (ваше решение) — «да, оставить».

14. **[expert-book.pro](https://expert-book.pro)** — `expert-book-pro`
   - Что там: Expert Book — студия «Книг на миллион»: написание книги на заказ для экспертов и компаний, первый этап от 120 000 ₽.
   - Источник: [@Dorogoj_redaktor_Teksty](https://t.me/Dorogoj_redaktor_Teksty), bio: https://t.me/Dorogoj_redaktor_Teksty.
   - Моя проверка: Услуга написания книг, не поиск работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

15. **[expert-book.pro](https://expert-book.pro/pp)** — `expert-book-pro-pp`
   - Что там: Expert Book /pp — реклама внутри книг и product placement, форматы от 180 000 ₽.
   - Источник: [@Dorogoj_redaktor_Teksty](https://t.me/Dorogoj_redaktor_Teksty), bio: https://t.me/Dorogoj_redaktor_Teksty.
   - Моя проверка: Реклама в книгах, не поиск работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

16. **[exploit.media](https://exploit.media)** — `exploit-media`
   - Что там: «Эксплойт» — медиа об интернет-культуре и технологиях: новости, истории, обзоры.
   - Источник: [@exploitex](https://t.me/exploitex), bio: https://t.me/exploitex.
   - Моя проверка: Медиа, не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

17. **[find.dreamoffer.app](https://find.dreamoffer.app)** — `find-dreamoffer-app`
   - Что там: Dream Offer — «Поиск вакансий в IT и Digital», джоб-борд и мета-агрегатор вакансий с фильтрами; в описании канала — «Наш job-board».
   - Источник: [@jobs_in_it_remoute](https://t.me/jobs_in_it_remoute), bio: https://t.me/jobs_in_it_remoute; [@jobs_in_it_remoute](https://t.me/jobs_in_it_remoute), пост: https://t.me/jobs_in_it_remoute/39568.
   - Канал/место: [@jobs_in_it_remoute](https://t.me/jobs_in_it_remoute), пост: https://t.me/jobs_in_it_remoute/39568.
   - Моя проверка: Сайт-агрегатор вакансий живой, но его бот @find_dream_offer_bot уже отклонён: размещения резюме нет. Решайте, нужен ли сайт отдельно.
   - Моя рекомендация: спорно.
   - Статус: **принято** (ваше решение) — «да, оставить».

18. **[finder.work](https://finder.work/employer)** — `finder-work-employer`
   - Что там: Finder /employer — «Разместить вакансию в Москве и по всей России»: публикация вакансий на сайте и в Telegram-каналах, отклики работодателю в личный кабинет.
   - Источник: [@jc_it](https://t.me/jc_it), bio: https://t.me/jc_it; [@theyseeku_it](https://t.me/theyseeku_it), bio: https://t.me/theyseeku_it; [@jobscode_infull](https://t.me/jobscode_infull), bio: https://t.me/jobscode_infull.
   - Моя проверка: Страница для работодателей; размещения резюме соискателем нет.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

19. **[finlead.team](https://finlead.team)** — `finlead-team`
   - Что там: FinLead Team — агентство привлечения финансовых лидов для банков и кредитных компаний; в посте-источнике упомянута как компания вакансии.
   - Источник: [@remotegeekjob](https://t.me/remotegeekjob), пост: https://t.me/remotegeekjob/42769.
   - Моя проверка: Лидогенерация для финансового сектора, не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

20. **[forms.gle](https://forms.gle/emngr5JQz1ovx8fZ7)** — `forms-gle-emngr5jqz1ovx8fz7`
   - Что там: Google Form «База резюме Lenkep (IT)»: «пополнить нашу базу талантов… рассмотрим твоё резюме и вернёмся с предложениями». В описании канала @youritjob — «Отправить свое резюме».
   - Источник: [@youritjob](https://t.me/youritjob), bio: https://t.me/youritjob.
   - Моя проверка: Форма сбора резюме для рекрутингового агентства, не сервис поиска работы; данные уходят агентству.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

21. **[free4talk.com](https://free4talk.com)** — `free4talk-com`
   - Что там: Free4Talk — сайт для практики разговорного английского и поиска собеседников (языковой обмен).
   - Источник: [@Job_IT_Junior](https://t.me/Job_IT_Junior), пост: https://t.me/Job_IT_Junior/10900.
   - Моя проверка: Изучение языка, не поиск работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

22. **[gamejobs.co](https://gamejobs.co/Render-Engineer-at-Mundfish)** — `gamejobs-co-render-engineer-at-mundfish`
   - Что там: GameJobs — страница одной вакансии Render Engineer at Mundfish.
   - Источник: [@allgigs](https://t.me/allgigs), пост: https://t.me/allgigs/1074.
   - Моя проверка: Страница одной вакансии, не сервис.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

23. **[gamejobs.co](https://gamejobs.co/Senior-Principal-Concept-Artist-at-Rebel-Wolves)** — `gamejobs-co-senior-principal-concept-artist-at-rebel-wolves`
   - Что там: GameJobs — страница одной вакансии Senior / Principal Concept Artist at Rebel Wolves.
   - Источник: [@allgigs](https://t.me/allgigs), пост: https://t.me/allgigs/1081.
   - Моя проверка: Страница одной вакансии, не сервис.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

24. **[geekjob.ru](https://geekjob.ru/s3K5)** — `geekjob-ru-s3k5`
   - Что там: GeekJob: ссылка geekjob.ru/s3K5 перенаправляет на Notion-страницу newhr.notion.site/GeekJob; в описании канала — «Бесплатно разместить свою вакансию».
   - Источник: [@forproducer](https://t.me/forproducer), bio: https://t.me/forproducer.
   - Моя проверка: Инструкция/форма для работодателей, как опубликовать вакансию; не для соискателя.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

25. **[gemini.google.com](https://gemini.google.com)** — `gemini-google-com`
   - Что там: Gemini — AI-ассистент Google; при автопроверке страница не открылась (ошибка сети).
   - Источник: [@Job_IT_Junior](https://t.me/Job_IT_Junior), пост: https://t.me/Job_IT_Junior/10900.
   - Моя проверка: AI-чат, не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

26. **[gemma.ai](https://gemma.ai)** — `gemma-ai`
   - Что там: Gemma — документация Google DeepMind по открытым AI-моделям Gemma: запуск, fine-tuning, мультимодальность.
   - Источник: [@Job_IT_Junior](https://t.me/Job_IT_Junior), пост: https://t.me/Job_IT_Junior/10863.
   - Моя проверка: Документация AI-моделей, не поиск работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

27. **[git.io](https://git.io/JtnWb)** — `git-io-jtnwb`
   - Что там: git.io/JtnWb перенаправляет на GitHub-репозиторий telegram-ru/devops_chats — список DevOps-чатов в Telegram.
   - Источник: [@devops_jobs](https://t.me/devops_jobs), bio: https://t.me/devops_jobs.
   - Моя проверка: Список чатов, не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

28. **[gosuslugi.ru](https://gosuslugi.ru/snet/67a22bbe7b)** — `gosuslugi-ru-snet-67a22bbe7b`
   - Что там: Ссылка на страницу gosuslugi.ru/snet/… (портал Госуслуг); в описании канала @rabota_v_gamedeve это запись в реестре Роскомнадзора.
   - Источник: [@rabota_v_gamedeve](https://t.me/rabota_v_gamedeve), bio: https://t.me/rabota_v_gamedeve.
   - Моя проверка: Запись реестра РКН, не сервис.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

29. **[gosuslugi.ru](https://gosuslugi.ru/snet/67b5af099a7d4b3de190da62)** — `gosuslugi-ru-snet-67b5af099a7d4b3de190da62`
   - Что там: Ссылка на страницу gosuslugi.ru/snet/… (портал Госуслуг); в описании канала @rusukrjobs это запись в реестре Роскомнадзора.
   - Источник: [@rusukrjobs](https://t.me/rusukrjobs), bio: https://t.me/rusukrjobs.
   - Моя проверка: Запись реестра РКН, не сервис.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

30. **[gosuslugi.ru](https://gosuslugi.ru/snet/67bc47ccefb8e83e33cebed3)** — `gosuslugi-ru-snet-67bc47ccefb8e83e33cebed3`
   - Что там: Ссылка на страницу gosuslugi.ru/snet/… (портал Госуслуг); в описании канала @golangjobsit это запись в реестре Роскомнадзора.
   - Источник: [@golangjobsit](https://t.me/golangjobsit), bio: https://t.me/golangjobsit.
   - Моя проверка: Запись реестра РКН, не сервис.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

31. **[grow.google](https://grow.google/ai)** — `grow-google-ai`
   - Что там: Grow with Google / AI — обучающие курсы и инструменты по AI: «Learn all about AI & how to supercharge your work or business».
   - Источник: [@Job_IT_Junior](https://t.me/Job_IT_Junior), пост: https://t.me/Job_IT_Junior/10848.
   - Моя проверка: Обучающие курсы Google, не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

32. **[h.careers](https://h.careers/for-business)** — `h-careers-for-business`
   - Что там: «Эйч для бизнеса» — найм и развитие IT-команд: «Находим кандидатов, проводим собеседования, менторим специалистов. Решения для HR и руководителей».
   - Источник: [@hcareers_jobs](https://t.me/hcareers_jobs), bio: https://t.me/hcareers_jobs.
   - Моя проверка: Страница для работодателей и HR; основной сайт h.careers уже в справочнике.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

33. **[heapy.io](https://heapy.io/kotlin_jobs)** — `heapy-io-kotlin-jobs`
   - Что там: «Kotlin Jobs Builder» — страница-приложение; в описании канала @kotlin_jobs подписана «Publish instructions» (инструкция по публикации).
   - Источник: [@kotlin_jobs](https://t.me/kotlin_jobs), bio: https://t.me/kotlin_jobs.
   - Моя проверка: Инструкция/конструктор для публикации вакансии работодателем, не сервис для соискателя.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

34. **[hellotalk.com](https://hellotalk.com)** — `hellotalk-com`
   - Что там: HelloTalk — приложение и сайт для изучения языков через языковой обмен с носителями.
   - Источник: [@Job_IT_Junior](https://t.me/Job_IT_Junior), пост: https://t.me/Job_IT_Junior/10900.
   - Моя проверка: Изучение языков, не поиск работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

35. **[hh.ru](https://hh.ru/resume/a0787773ff063acd5a0039ed1f4e6c31325331)** — `hh-ru-resume-a0787773ff063acd5a0039ed1f4e6c31325331`
   - Что там: hh.ru/resume/a078… — страница одного резюме на HeadHunter; при автопроверке 403, в описании поста — «Полная версия резюме».
   - Источник: [@angular_jobs_feed](https://t.me/angular_jobs_feed), пост: https://t.me/angular_jobs_feed/2182.
   - Моя проверка: Страница одного резюме, не сервис.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

36. **[hh.ru](https://hh.ru/resume/c2faba84ff09d2e3f40039ed1f3975574b394d)** — `hh-ru-resume-c2faba84ff09d2e3f40039ed1f3975574b394d`
   - Что там: hh.ru/resume/c2fa… — страница одного резюме на HeadHunter; при автопроверке 403, в описании поста — «Полное резюме».
   - Источник: [@angular_jobs_feed](https://t.me/angular_jobs_feed), пост: https://t.me/angular_jobs_feed/2183.
   - Моя проверка: Страница одного резюме, не сервис.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

37. **[itconnect.community](https://itconnect.community)** — `itconnect-community`
   - Что там: IT Connect Belgrade — IT-комьюнити в Белграде: митапы, нетворкинг, конференции, 7000+ участников, до 60 событий в год.
   - Источник: [@itconnectbelgrade](https://t.me/itconnectbelgrade), bio: https://t.me/itconnectbelgrade.
   - Моя проверка: Комьюнити с офлайн-мероприятиями; размещения резюме и поиска работы как сервиса нет.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

38. **[jem-space.ru](https://jem-space.ru)** — `jem-space-ru`
   - Что там: Jem Space — личный блог «Web - Electronic - DIY - Art»: статьи и заметки по вебу и технологиям.
   - Источник: [@front_end_dev](https://t.me/front_end_dev), bio: https://t.me/front_end_dev.
   - Моя проверка: Блог, не сервис поиска работы.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

39. **[jobs.devby.io](https://jobs.devby.io)** — `jobs-devby-io`
   - Что там: jobs.devby.io при открытии показывает заглушку Белтелекома: «Доступ к информационному ресурсу ограничен на основании решения уполномоченного органа Республики Беларусь». В описании канала @jobsdevby — «Сервис вакансий для ИТ-специалистов».
   - Источник: [@jobsdevby](https://t.me/jobsdevby), bio: https://t.me/jobsdevby.
   - Моя проверка: Сайт недоступен (заглушка Белтелекома); пользоваться им нельзя.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

40. **[jooby.dev](https://jooby.dev/vacancy_form)** — `jooby-dev-vacancy-form`
   - Что там: Jooby — форма «Создание вакансии»: выбор технологии, типа работы, описание компании; в описании канала @rubyjob — «Post your Ruby & Elixir vacancy via form».
   - Источник: [@rubyjob](https://t.me/rubyjob), bio: https://t.me/rubyjob.
   - Моя проверка: Форма публикации вакансии для работодателей; размещения резюме нет.
   - Моя рекомендация: нет.
   - Статус: **отклонено** (ваше решение) — «нет; подтверждено по описанию и рекомендации».

---

Итог: выборка собрана 2026-12-15, 40 строк, все — сайты. Полезными признаны **3 из 40**:
№9 `cryptojobslist.com`, №13 `elixirjobs.net` и №17 `find.dreamoffer.app` (точность 7,5%).
Остальные 37 отклонены; они внесены в `data/services.json` как `rejected` и в
`evidence/removed-services.json` (уникальные хосты), чтобы майнер больше их не предлагал.
Разметка сохранена в `evidence/services-sample-3.json`.

