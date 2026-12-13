# Выборка сервисов: 40 строк и что за каждой ссылкой

> Это запись **первого** прогона (2026-12-13). После разбора правила ужесточены: ссылки из
> вакансий больше не считаются кандидатами (`scripts/job-filter.mjs`), плюс исключены ссылки на
> одну вакансию и статьи. Следующий прогон даёт другую, более короткую выборку; этот файл
> остаётся доказательством того, как выглядел первый.

Собрана `node scripts/find-services.mjs --sample 40` из первого прогона (2026-12-13).
Проверка ссылок — 2026-12-13: я открывал каждую страницу и читаю здесь её заголовок и
описание. Для Telegram-ботов — карточку `t.me`.

Как читать:

- **Что там** — что реально отдаёт страница (заголовок/описание), а не догадка.
- **Моя проверка** — годится ли это в справочник «сервисы для поиска работы».
- **Статус** — `отклонено` только там, где вы уже сказали «нет»; остальное ждёт вашего
  подтверждения. Моя рекомендация не меняет статус сама.

---

1. **[academy.openai.com](https://academy.openai.com)** — `academy-openai-com`
   - Что там: OpenAI Academy — учебная платформа OpenAI, курсы и материалы по ИИ.
   - Источник: @Job_IT_Junior, пост #10848.
   - Моя проверка: не про поиск работы; это обучение, а не сервис.
   - Статус: **отклонено** (ваше решение) — «не про вакансии».

2. **[agency.choicy.work](https://agency.choicy.work)** — `agency-choicy-work`
   - Что там: ChoicyWork — рекрутинговое агентство для продуктовых команд.
   - Источник: @choicy_work, bio.
   - Моя проверка: сайт рекрутингового агентства из Европы, не сервис для соискателя.
   - Статус: **отклонено** (ваше решение).

3. **[agents.md](https://agents.md)** — `agents-md`
   - Что там: AGENTS.md — открытый формат-инструкция для кодинг-агентов.
   - Источник: @itjobs_nocode, пост #3980 (в тексте вакансии).
   - Моя проверка: это имя файла/формат, а не сервис. Вы правы.
   - Статус: **отклонено** (ваше решение).

4. **[aghanim.com](https://aghanim.com)** — `aghanim-com`
   - Что там: Aghanim — платформа для мобильных игр (коммерция, платежи, liveops).
   - Источник: @zarubezhom_jobs, пост #4466 (текст вакансии).
   - Моя проверка: сайт компании-работодателя.
   - Статус: **отклонено** (ваше решение).

5. **[agima.ru](https://www.agima.ru/)** — `agima-ru`
   - Что там: AGIMA — digital-агентство, «здесь работают агенты».
   - Источник: @myresume_ru, пост #15438 (текст вакансии Team Lead).
   - Моя проверка: сайт компании-работодателя, не сервис.
   - Моя рекомендация: нет.

6. **[ai.stanford.edu/stanford-ai-courses](https://ai.stanford.edu/stanford-ai-courses/)** — `ai-stanford-edu-stanford-ai-courses`
   - Что там: Stanford A.I. Courses — страница курсов Stanford AI Lab.
   - Источник: @Job_IT_Junior, пост #10876.
   - Моя проверка: курсы, не сервис поиска работы.
   - Моя рекомендация: нет.

7. **[aimindset.org](https://aimindset.org/)** — `aimindset-org`
   - Что там: AI Mindset — образовательные лаборатории, сообщество и продукты про ИИ.
   - Источник: @zarubezhom_jobs, пост #4449 (текст вакансии).
   - Моя проверка: образовательное сообщество, не про найм.
   - Моя рекомендация: нет.

8. **[aiscout.mellow.io/l](https://aiscout.mellow.io/l)** — `aiscout-mellow-io-l`
   - Что там: страница отдаёт только «AI Scout»; содержимое рисуется скриптом.
   - Источник: @allgigs, пост #1073.
   - Моя проверка: по названию — AI-инструмент подбора; без содержимого не берусь судить.
   - Моя рекомендация: спорно, нужен ваш взгляд.

9. **[amplifyarts.org/events-blog/ac-call](https://www.amplifyarts.org/events-blog/ac-call)** — `amplifyarts-org-events-blog-ac-call`
   - Что там: Call for Alternate Currents Contributors — приём заявок арт-организации.
   - Источник: @allgigs, пост #1081.
   - Моя проверка: не сервис поиска работы.
   - Моя рекомендация: нет.

10. **[apex.ru](https://apex.ru/)** — `apex-ru`
    - Что там: APEX.RU — магазин автозапчастей.
    - Источник: @progjob, пост #66086 (вакансия руководителя автосервиса).
    - Моя проверка: магазин, не сервис.
    - Моя рекомендация: нет.

11. **[artworkout.app](https://artworkout.app/)** — `artworkout-app`
    - Что там: ArtWorkout — интерактивное приложение для рисования.
    - Источник: @zarubezhom_jobs, пост #4447 (текст вакансии QA).
    - Моя проверка: продукт-приложение, не сервис поиска работы.
    - Моя рекомендация: нет.

12. **[asp.net](https://dotnet.microsoft.com/en-us/apps/aspnet)** — `asp-net`
    - Что там: ASP.NET Core — фреймворк для веб-разработки.
    - Источник: @hiddengurus, пост #3021 (упомянут в тексте вакансии C#).
    - Моя проверка: фреймворк. Конечно, не сервис.
    - Статус: **отклонено** (ваше решение).

13. **[attuni.live](https://attuni.live/)** — `attuni-live`
    - Что там: Attuni — синхронный перевод речи для встреч.
    - Источник: @javascript_jobs_feed, пост #45552.
    - Моя проверка: продукт для переводов, не про поиск работы.
    - Моя рекомендация: нет.

14. **[bbc.co.uk/learningenglish](https://www.bbc.co.uk/learningenglish)** — `bbc-co-uk-learningenglish`
    - Что там: BBC Learning English — обучение английскому.
    - Источник: @Job_IT_Junior, пост #10867.
    - Моя проверка: обучение языку, не сервис поиска работы.
    - Моя рекомендация: нет.

15. **[bellintegrator.ru](https://bellintegrator.ru/)** — `bellintegrator-ru`
    - Что там: Bell Integrator — разработка цифровых сервисов (ИТ-компания).
    - Источник: @myresume_ru, пост #15494 (текст вакансии).
    - Моя проверка: сайт компании-работодателя.
    - Моя рекомендация: нет.

16. **[blasfora.cy](https://blasfora.cy/)** — `blasfora-cy`
    - Что там: Blasfora — «Solutions that make business smarter» (ИТ-компания на Кипре).
    - Источник: @cyithr, пост #20331 (текст вакансии сисадмина).
    - Моя проверка: сайт компании-работодателя.
    - Моя рекомендация: нет.

17. **[blist.bet](https://blist.bet)** — `blist-bet`
    - Что там: не открылась при проверке (таймаут); домен похож на беттинг-сайт.
    - Источник: @javascript_jobs_feed, пост #45944 (резюме frontend).
    - Моя проверка: не сервис поиска работы.
    - Моя рекомендация: нет.

18. **[boardoutsource.com](https://boardoutsource.com)** — `boardoutsource-com`
    - Что там: не открылась при проверке (таймаут).
    - Источник: @BoardOutsource, bio: биржа проектов, лидов и ресурсов.
    - Моя проверка: биржа заявок/фриланса, не вакансии; и страница не отвечает.
    - Моя рекомендация: нет.

19. **[boosty.to/nobordersabroad](https://boosty.to/nobordersabroad)** — `boosty-to-nobordersabroad`
    - Что там: Boosty — платформа донатов и платного контента (аналог Patreon).
    - Источник: @rusukrjobs, пост #1292.
    - Моя проверка: платформа донатов. Не сервис.
    - Статус: **отклонено** (ваше решение).

20. **[boosty.to/vvvaaaccc](https://boosty.to/vvvaaaccc)** — `boosty-to-vvvaaaccc`
    - Что там: Boosty-страница автора (платный контент).
    - Источник: @vacinartmsk, bio.
    - Моя проверка: платформа донатов, не сервис поиска работы.
    - Моя рекомендация: нет.

21. **[@adtgassetsbot](https://t.me/adtgassetsbot)** — `bot-adtgassetsbot`
    - Что там: «You can contact @adtgassetsbot right away» — карточка без описания.
    - Источник: @perezvonyu, bio: реклама и размещение.
    - Моя проверка: бот для рекламы/связи, не поиск работы.
    - Моя рекомендация: нет.

22. **[@Bloconomicabot](https://t.me/Bloconomicabot)** — `bot-bloconomicabot`
    - Что там: карточка без описания; по bio канала — «Crypto HeadHunter».
    - Источник: @bloconomica, bio.
    - Моя проверка: похоже на бота канала, а не на самостоятельный сервис.
    - Моя рекомендация: спорно.

23. **[@boardOutsourceBot](https://t.me/boardOutsourceBot)** — `bot-boardoutsourcebot`
    - Что там: «Manage resources requests on @BoardOutsource and boardoutsource.com».
    - Источник: @BoardOutsource, bio.
    - Моя проверка: бот заявок на бирже, не вакансии.
    - Моя рекомендация: нет.

24. **[@brain_drain_feedback_bot](https://t.me/brain_drain_feedback_bot)** — `bot-brain-drain-feedback-bot`
    - Что там: карточка без описания; в bio — реклама и сотрудничество.
    - Источник: @brain_drain_ru, bio.
    - Моя проверка: бот обратной связи.
    - Моя рекомендация: нет.

25. **[@CryptoJobsListBot](https://t.me/CryptoJobsListBot)** — `bot-cryptojobslistbot`
    - Что там: «Latest jobs in crypto & web3»; бот проекта CryptoJobsList.
    - Источник: @cryptojobslist, bio.
    - Моя проверка: да, бот вакансий в крипте/web3.
    - Моя рекомендация: да (категория `boards`).

26. **[@Design_rabota_vacansy_bot](https://t.me/Design_rabota_vacansy_bot)** — `bot-design-rabota-vacansy-bot`
    - Что там: «Напишите, чтобы разместить резюме или вакансию дизайнера».
    - Источник: @designwork_vacansii, bio.
    - Моя проверка: да, размещение вакансий и резюме для дизайнеров.
    - Моя рекомендация: да (`posting` или `resume`).

27. **[@Design_reklama_bot](https://t.me/Design_reklama_bot)** — `bot-design-reklama-bot`
    - Что там: «Напишите, чтобы разместить рекламу в наших каналах».
    - Источник: @designwork_vacansii, bio.
    - Моя проверка: реклама, не сервис поиска работы.
    - Моя рекомендация: нет.

28. **[@digitaltenderbot](https://t.me/digitaltenderbot)** — `bot-digitaltenderbot`
    - Что там: бот подачи заявок на публикацию в @digitaltender (фриланс-заказы).
    - Источник: @digitaltender, bio.
    - Моя проверка: заказы/тендеры, не вакансии.
    - Моя рекомендация: нет.

29. **[@EmbeddedWorkBot](https://t.me/EmbeddedWorkBot)** — `bot-embeddedworkbot`
    - Что там: «Бот для отправки вакансий в канал Embedded Work».
    - Источник: @rabotaembedded, bio.
    - Моя проверка: да, размещение вакансий.
    - Моя рекомендация: да (`posting`).

30. **[@eth_jobs_bot](https://t.me/eth_jobs_bot)** — `bot-eth-jobs-bot`
    - Что там: «makes posting job vacancies in Blockchain, Ethereum… easier».
    - Источник: @ethereum_hh, bio.
    - Моя проверка: да, размещение вакансий.
    - Моя рекомендация: да (`posting`).

31. **[@exploitex_bot](https://t.me/exploitex_bot)** — `bot-exploitex-bot`
    - Что там: карточка без описания; в bio — связь с редакцией.
    - Источник: @exploitex, bio.
    - Моя проверка: бот обратной связи издания.
    - Моя рекомендация: нет.

32. **[@FastCodeIM_Bot](https://t.me/FastCodeIM_Bot)** — `bot-fastcodeim-bot`
    - Что там: «Здесь можно найти работу, разместить вакансию или задачу» (сообщество 1С).
    - Источник: @FastCodeCareer, bio.
    - Моя проверка: да, работа и размещение вакансий.
    - Моя рекомендация: да (`boards`).

33. **[@feedback_2_bot](https://t.me/feedback_2_bot)** — `bot-feedback-2-bot`
    - Что там: карточка без описания; в bio — бот обратной связи.
    - Источник: @helpemigrant, bio.
    - Моя проверка: обратная связь, не сервис.
    - Моя рекомендация: нет.

34. **[@find_dream_offer_bot](https://t.me/find_dream_offer_bot)** — `bot-find-dream-offer-bot`
    - Что там: «Бот, отправляющий вакансии» (рассылка вакансий).
    - Источник: @jobs_in_it_remoute, bio.
    - Моя проверка: да, бот присылает вакансии.
    - Моя рекомендация: да (`boards`).

35. **[@gamedevHR_bot](https://t.me/gamedevHR_bot)** — `bot-gamedevhr-bot`
    - Что там: «Бот для публикации вакансий и резюме в канале @gamedevjob».
    - Источник: @gamedevjob, bio.
    - Моя проверка: да, размещение вакансий и резюме.
    - Моя рекомендация: да (`posting`).

36. **[@gamedevjobBot](https://t.me/gamedevjobBot)** — `bot-gamedevjobbot`
    - Что там: карточка без описания; в bio — «Бот для размещения».
    - Источник: @job_gamedev, bio.
    - Моя проверка: вероятно, размещение вакансий; карточка пустая.
    - Моя рекомендация: спорно.

37. **[@GetClient_TG_bot](https://t.me/GetClient_TG_bot)** — `bot-getclient-tg-bot`
    - Что там: карточка без описания; в bio канала — «Бот с вакансиями».
    - Источник: @Designs_job, bio.
    - Моя проверка: вероятно, бот вакансий; карточка пустая.
    - Моя рекомендация: спорно.

38. **[@GezelligNederlandsleren_bot](https://t.me/GezelligNederlandsleren_bot)** — `bot-gezellignederlandsleren-bot`
    - Что там: приложение для изучения нидерландского (грамматика A1–B2, тесты).
    - Источник: @Relocats, пост #5643.
    - Моя проверка: обучение языку, не поиск работы.
    - Моя рекомендация: нет.

39. **[@happymonday_chatbot](https://t.me/happymonday_chatbot)** — `bot-happymonday-chatbot`
    - Что там: «Чат-бот пошуку вакансій від @HappyMonday» (Украина и за границей).
    - Источник: @happymonday, bio.
    - Моя проверка: да, бот поиска вакансий.
    - Моя рекомендация: да (`boards`).

40. **[@hexlet_help_bot](https://t.me/hexlet_help_bot)** — `bot-hexlet-help-bot`
    - Что там: бот поддержки школы Hexlet (help.hexlet.io).
    - Источник: @junior_vacancies, bio.
    - Моя проверка: поддержка, не поиск работы.
    - Моя рекомендация: нет.

---

Итог на 2026-12-13: из 40 строк **6 отклонено вами**, **8 предложены как «да»**
(25, 26, 29, 30, 32, 34, 35, 39), **4 спорных** (8, 22, 36, 37), остальные 22 — «нет».
Точность будет посчитана только после того, как вы подтвердите или поправите эти
пометки; сейчас это не измерение, а черновик разбора.
