# Comprehension log

Words and translations that failed: one row per event, newest last. The `explain-plainly`
skill appends here and reads only the last few rows. The plain wording lives in the last
three columns — reuse it the next time the same thing comes up.

| date | the phrase that failed | where it appeared | what it actually meant | plain Russian | plain English | what to say next time |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-13 | `придуманное имя файла` | BL-2 design session (chat) | An invented metaphor for invite links we cannot read yet but must not lose | ссылки-приглашения, которые мы пока не умеем читать, но не должны потерять | invite links we cannot read yet but must not lose | Do not name a file after a metaphor; name it after what it does (`evidence/invites-not-read-yet.json`). |
| 2026-12-13 | `a verified entry misses a field/data` | BL-5 design approval (chat) | The test fails when a checked entry lacks one of the eight agreed lines, or `Проверено` has no date | проверенная запись без одной из восьми обязательных строк или без даты проверки | a checked entry missing a required line or the check date | Say «a checked entry is missing one of the eight lines» and show the entry; do not say «field/data». |
| 2026-12-13 | `stale service` | BL-7 design session (chat) | A directory entry nobody has re-checked for months, not a service that is down right now | запись в справочнике, которую давно не перепроверяли: адрес или бот могли измениться | a directory entry nobody has rechecked for months; not a service that is down at this moment | Say «запись, которую пора перепроверить», not «устаревший сервис» on its own. |
| 2026-12-13 | `проверка живости (liveness check)` | BL-7 design session (chat) | Fetching a URL and getting HTTP 200; it cannot tell whether the service still does its job | скрипт видит, что страница отвечает, но не знает, работает ли сервис; это подтверждает человек, открыв ссылку | an HTTP fetch proves the page answers, not that the service still works; only a human opening the link confirms it | Say «человек открыл ссылку и подтвердил», not «скрипт проверил живость». |
