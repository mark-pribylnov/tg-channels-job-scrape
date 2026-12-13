# Comprehension log

Words and translations that failed: one row per event, newest last. The `explain-plainly`
skill appends here and reads only the last few rows. The plain wording lives in the last
three columns — reuse it the next time the same thing comes up.

| date | the phrase that failed | where it appeared | what it actually meant | plain Russian | plain English | what to say next time |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-13 | `придуманное имя файла` | BL-2 design session (chat) | An invented metaphor for invite links we cannot read yet but must not lose | ссылки-приглашения, которые мы пока не умеем читать, но не должны потерять | invite links we cannot read yet but must not lose | Do not name a file after a metaphor; name it after what it does (`evidence/invites-not-read-yet.json`). |
| 2026-12-13 | `пропущено: сверх лимита — N` | `--links` console summary (chat) | The post had more than 20 vacancy links; N of them were not downloaded | в посте больше 20 ссылок, N из них не скачано | N links were left out because the post has more than 20 | Do not cap links at all: download every selected link one after another with `--delay`; a skipped link must not become the user's manual work. |
| 2026-12-13 | `ENOTFOUND` | `--links` failure reason (chat) | DNS did not resolve the site's name, so there is nothing to download | сайт не найден по имени (DNS) | the site's name does not resolve | Start network reasons with «Ошибка сети:», translate the code, keep the code in parentheses. |
| 2026-12-13 | `canonicalUrl` | `scripts/post-links.mjs` interface (chat) | The one cleaned spelling of a link, used to deduplicate links and name the cache file | приведённая ссылка: без якоря и меток, одна на одну страницу | the cleaned link used as the dedupe and cache key | Say «приведённая ссылка» and what it is for, not the function name. |
| 2026-12-13 | `Gates: none` | plan handoff (chat) | No design decision was waiting for the user's approval; nothing blocked implementation | открытых решений нет, ничего не блокирует работу | no open decisions blocking the work | Say «Human approval: none» / «открытых решений нет» instead of the English word `gate`. |
