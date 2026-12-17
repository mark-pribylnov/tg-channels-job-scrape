# Где искали каналы

Полный список интернет-страниц, с которых собирали каналы и подборки для `channels.json`.
Источник каждой записи — страница-подборка, каталог, ссылка внутри Telegram или поисковый
запрос; проверить происхождение конкретного канала можно в поле `sources` в `channels.json`
и в `evidence/channel-sources.json`. Отчёт о расширении покрытия — в
`evidence/channel-coverage.md`.

Всего через эти источники проверено **659 каналов**: 446 осталось в `channels.json`,
213 записано в `evidence/removed-channels.json`.

В скобках — сколько каналов было в подборке. Для стартового набора это число ссылок, которые
собрали со страницы (снимок из 484 ссылок); для источников расширения 16.12.2026 — сколько
каналов просмотрели, нашли новых или отобрали в очередь на проверку.

## 1. Статьи и подборки каналов

Стартовый набор страниц; в README сказано, что он включал первые 3 страницы запроса Google
«список телеграм каналов с работой в айти».

- https://potok.io/blog/hr-howto/telegram-channels-and-chats-with-vacancies-it-digital/ — 98
- https://potok.io/blog/hr-howto/gde-najti-programmista-20-kanalov-s-vakansiyami-dlya-razrabotchikov/ — 3
- https://dzen.ru/a/ZkXR9QGMjw6UQzzl — 144
- https://vc.ru/id1553412/642591-220-chatov-i-kanalov-v-telegram-s-vakansiyami-dlya-it-specialistov — 40
- https://habr.com/ru/articles/919520/ — 29
- https://kata.academy/blog/hrhunting/20-sajtov-i-telegram-kanalov-dlya-poiska-raboty-it — 14
- https://highload.tech/25-sajtov-i-telegram-kanalov-dlya-poiska-raboty-v-it/ — 13
- https://tproger.ru/articles/top-10-telegram-kanalov-dlya-poiska-raboty-v-it — 7
- https://partnerkin.com/blog/articles/telegram-kanaly-it-vakancii — 21
- https://huntflow.media/it-vacancies-chats-and-channels/ — 7
- https://ermita.one/spisok-poleznyh-telegram-kanalov-po-it/ — 21
- https://digitalbroccoli.com/ru/30-telegram-channels-it/ — 14
- https://t-j.ru/short/tg-it-jobs/ — 7
- https://geekjob.ru/content/channels — 15
- https://gb.ru/blog/telegram-kanaly-s-vakansiyami/ — 3
- https://tlgrm.ru/channels/@progjob — 1
- https://timeweb.com/ru/community/articles/top-10-telegram-kanalov-s-vakansiyami-dlya-it-specialistov — 3
- https://itvdn.com/ru/blog/article/top-10-telegram-job-search — 10
- https://blog.maed.ru/novice/top-10-telegram-kanalov-s-vakansiyami/ — 9

## 2. Подборки tgstat

Просмотрены и дали каналы:

- https://tgstat.ru/tag/it-vacancies — 99 карточек каналов (98 с именем, ещё 12 чатов; снимок 13.12.2026, сейчас в списке 97)
- https://tgstat.ru/tag/runello — 25
- https://tgstat.ru/tag/6696d113330f1 («Вакансии для программистов») — 48
- https://tgstat.ru/tag/geekjob — 23 канала, новых 0

Пробовали, но после первой страницы отдали 403/Cloudflare и не сканировались (число каналов
не сосчитать):

- https://tgstat.ru/tag/vacancies
- https://tgstat.ru/tag/work
- https://tgstat.ru/tag/marketing-vacancies
- https://tgstat.ru/tag/top
- https://tgstat.ru/tag/vacancies-abroad
- https://tgstat.ru/tag/frilans
- https://tgstat.ru/tag/careercoaches
- https://tgstat.ru/tag/internship-and-volunteering
- https://tgstat.ru/tag/horeca-vacancies
- https://tgstat.ru/tag/about-hr
- https://tgstat.ru/tag/python
- https://tgstat.ru/tag/programming
- https://tgstat.ru/tag/relocation
- https://tgstat.ru/tag/ios-dev

## 3. Другие каталоги и страницы-списки

- https://firstmessage.ru/telegram-kanaly-s-vakansiyami/ — 30 каналов (7 новых)
- https://portal-tg.online/category/poisk-raboty — 230 новых карточек за 7 страниц; в очередь
  на проверку отобрано 15: стр. 1 — 7, стр. 2 — 4, стр. 3 — 3, стр. 4 — 1, стр. 5–7 — 0
  (`?page=1` … `?page=7`)
- https://freelance.tg/guides/it-telegram-channels — 26 (каналы через `--at-mentions`)
- https://soprovodai.ru/blog/telegram-kanaly-s-vakansiyami — 40 (каналы через `--at-mentions`;
  вместе с `freelance.tg` 63 уникальных канала, 26 из них новые)
- https://by.tgstat.com/channel/%40jobsdevby — 1 канал (была в `scripts/sources.txt`, сборщик
  региональные поддомены tgstat игнорирует)
- https://telega.in/catalog/job_listings — не сосчитано (проверяли, не сканировали: капча
  «Are you not a robot?»)

## 4. Ссылки внутри Telegram

- https://t.me/geeklink_ru/582 — пост-хаб со списком 42 каналов сети GeekLink
- https://t.me/addlist/CULqzEqRVS1iMjhi — 1 канал (@remocatedevs)
- Перекрёстные ссылки из описаний и постов уже добавленных каналов:
  - https://t.me/devjobs — 1 (@jobs_cg, позже удалён)
  - https://t.me/ue_pub — 1 (@jobs_cg, позже удалён)
  - https://t.me/unityjobs_pub — 1 (@jobs_cg, позже удалён)
  - https://t.me/pythonrabota — 1 (@jobs404)
  - https://t.me/rabotaphp — 1 (@jobs404)
  - https://t.me/normrabota — 1
  - https://t.me/digitalcv — 3 (@over100, @devshr, @digitaltender)

## 5. Поисковики и поиск в Telegram

- Google: запрос «список телеграм каналов с работой в айти», первые 3 страницы —
  https://www.google.com/search?q=список+телеграм+каналов+с+работой+в+айти
  (19 статей-подборок из раздела 1, число каналов — в скобках у каждой)
- Яндекс, 14 запросов (43 канала просмотрено, 16 новых, 7 оставлено; в скобках — новых
  кандидатов из очереди проверки):
  - «Билайн вакансии телеграм канал beeline» — 1
  - «МТС вакансии telegram канал mtsbankcareer» — 1
  - «Магнит вакансии телеграм канал magnit» — 1
  - «Wildberries вакансии телеграм канал t.me/s вакансии» — 1
  - «site:t.me вакансии Альфа-Банк карьера канал» — 1
  - «site:t.me вакансии Касперский карьера вакансии» — 1
  - «site:t.me вакансии МТС карьера канал» — 1
  - «site:t.me вакансии МегаФон карьера канал» — 1
  - «site:t.me вакансии X5 карьера канал» — 1
  - «telegram канал вакансии Сбер t.me» — 1
  - «telegram канал вакансии Т-Банк Tinkoff t.me» — 2
  - «telegram канал вакансии Яндекса t.me» — 1
  - «telegram канал вакансии Avito t.me» — 1
  - «telegram канал вакансии Ozon t.me» — 2
- Глобальный поиск Telegram: 25 запросов, 162 новых имени, 28 новых каналов-кандидатов,
  21 оставлен. Запросы из очереди проверки (в скобках — новых кандидатов):
  - «вакансии qa тестировщик» — 4
  - «вакансии продакт» — 4
  - «вакансии hr» — 4
  - «вакансии дизайнер» — 3
  - «вакансии копирайтер» — 3
  - «вакансии go» — 2
  - «вакансии devops» — 2
  - «вакансии маркетолог» — 2
  - «вакансии java» — 1
  - «вакансии python» — 1
  - «вакансии junior» — 1
  - «вакансии продажи» — 1
- Список каналов от пользователя (2026-12-16) — 10 каналов: 4 уже были в списке, 4 новых
  добавлено, 2 отклонено.
- Ручной запрос пользователя 2026-12-12 — 1 канал (@devshr).
