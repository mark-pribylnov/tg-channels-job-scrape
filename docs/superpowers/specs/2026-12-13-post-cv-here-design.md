# POST-CV-HERE — resume publishing directory — design

**Date:** 2026-12-13
**Status:** approved 2026-12-13
**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\post-cv-here`
**Branch:** `feature/post-cv-here`
**Plan:** `docs/superpowers/plans/2026-12-13-post-cv-here.md`

## Decisions and gates

| Decision | Status | Gate |
|---|---|---|
| Scope: every place with a real resume flow, not only Telegram | confirmed | user answer, 2026-12-13 |
| Storage: hand-written Markdown with fixed fields + a contract test | confirmed | user answer, 2026-12-13 |
| Test checks the text's structure, not the internet | confirmed | user asked what the test means, 2026-12-13 |
| `@digitalcv` is paused (last post 2026-02-10 says the channel is on pause) | confirmed 2026-12-13 | default taken: kept visible under **Приостановленные** |
| `@geeklink_ru` bot stays verified although the channel has not posted since 2026-03-10 | confirmed 2026-12-13 | default taken: the bot card works, the stale channel date is in the evidence line |
| No CLI flag, no scraper, no `channels.json` change | confirmed | BL-5 acceptance |

## Intent

BL-5 asks for a systematic list of places where a candidate can **send a resume and be seen**:
channels, chats, bots, platforms, and services that take a resume. `POST-CV-HERE.md` exists but
holds two entries, one of which (`@digitalcv`) stopped publishing in 2022 and only has a "I will
relaunch this year" post from 2026-02-10. The deliverable is a verified directory with dates,
prices, moderation rules and a way to flag dead entries.

This track is the opposite of the scraper: it publishes nothing, reads no vacancies and does not
touch `channels.json`.

## Current state (2026-12-13)

- `POST-CV-HERE.md`: `@digitalcv` (free, DM `@pilot_bbk`, rules at `t.me/digitalcv/11`), GeekLink
  bot `@it_jobs_resumes_bot` (100 ⭐ general/level, 300 ⭐ niche), one unverified candidate
  `@refer_me_it`.
- `README.md` §10 already links `POST-CV-HERE.md`; the one-line pointer is missing.
- `.cache/channels-raw.json` holds bios for 506 channels. Filtering those bios for resume
  submission found candidates with explicit submission paths: `@gamedevjob` (`@gamedevHR_bot`),
  `@job_java` (free queue or 10 ⭐ via `@rinaka`), `@youritjob` (Google form),
  `@rabota_v_ii` (`@Work_in_ai`), `@GameDev_and_Tech_vacancy` (free, `@mr_Tony0`),
  `@Designs_job` (`@MPdesigns_bot`), `@devjobs` (`@DevJobs_Resume`, `@stetsofa`),
  `@kopirayter_kopirayting` (`@call_sauls`), `@uiux_jobs` / `@mobile_jobs` (chat posts), and
  `@refer_me_it` (suggestion bot, resume acceptance unconfirmed).
- Live check on 2026-12-13: `@DevJobs_Resume` (8.59K) publishes resumes up to 2026-12-01;
  `@GameDev_and_Tech_resume` (183) publishes a weekly resume digest and accepts resumes for free
  via `@mr_Tony0`; `@gamedevjob` (46.6K) has resumes up to 2026-11-27; `@refer_me_it` (32K) is
  active daily but only one resume-like post is visible, so it stays a candidate.
- `@uiux_jobs` no longer advertises resumes in its current bio ("вакансии и аналитика"), and its
  preview shows no posts: it moves to candidates until someone reads the chat.

## What counts as a place

A place is listed when it satisfies both:

1. It accepts a resume from a candidate (DM, bot, form, chat post, or profile on a platform).
2. Recruiters or companies can see that resume, or the place sends it to vacancies on the
   candidate's behalf.

Out of scope, with a one-line note in the file:

- vacancy-only feeds and channels that explicitly say "резюме не публикуются" (`@jobskolkovo`);
- resume writers, interview prep, courses, salary data — future BL-7 material;
- `@digitalcv` and other paused places: listed under **Приостановленные**, never silently kept
  as if live.

Sections: **Каналы**, **Чаты**, **Боты**, **Платформы**, **Сервисы**. Bots are first-class: an
entry works with just a handle and the bot card. "Сервисы" is limited to services that intake a
resume (Sofi, Runello); the full services directory stays BL-7.

## Verification standard

Every verified entry carries the same fields:

```markdown
### @DevJobs_Resume — Game Development Resume
- **Ссылка:** https://t.me/DevJobs_Resume
- **Как попасть:** написать `@stetsofa`; правила и формат — в канале.
- **Цена:** бесплатно (не указана в канале; уточнить у админа).
- **Модерация:** ручная, через админа.
- **Кому:** геймдев: художники, разработчики, звук, продакшн.
- **Аудитория:** 8.59K подписчиков (2026-12-13).
- **Язык и регион:** русский; удалёнка и РФ.
- **Проверено:** 2026-12-13 — последнее резюме 2026-12-01, https://t.me/DevJobs_Resume/1189.
```

Rules:

- `Проверено` is a date plus what was actually seen. For a channel/chat, that means at least one
  resume post in the public preview; for a bot, that means the bot card opens and the instruction
  post states the flow; for a platform, that means the resume page opens or the page states how a
  resume is submitted.
- Price is "бесплатно", an exact tariff, or "не указана — уточнить"; it is never guessed. A price
  carries the check date because it changes.
- Moderation is "нет", "ручная через <контакт>", or "автоматическая" only when stated.
- A place we cannot verify does not go into a checked section. It stays under **Кандидаты** as a
  bullet that contains the phrase «не проверено» and ends with the date of the attempt, so a
  reader can see the difference between a checked place and an unchecked one without reading the
  history. Example: `- **@refer_me_it** — бот-предложка; приём резюме не проверен (2026-12-13).`
- A place that stopped working moves to **Приостановленные** with `Закрыто` date and `Причина`;
  it is never deleted, so the next check can see what happened.

## File shape

```
# POST-CV-HERE.md — куда отправить своё резюме
intro: what is listed, what is not, how to read a checked date
## Как читать список
## Каналы
### <name> — <handle>
- **Ссылка:** ...
- **Как попасть:** ...
- **Цена:** ...
- **Модерация:** ...
- **Кому:** ...
- **Аудитория:** ...
- **Язык и регион:** ...
- **Проверено:** YYYY-MM-DD — evidence
## Чаты
## Боты
## Платформы
## Сервисы
## Кандидаты
- bullet per candidate: starts with «не проверено», link, what is known, what to verify, date
## Приостановленные
### <name> — <handle>
- **Закрыто:** YYYY-MM-DD
- **Причина:** ...
## Пополнение
how to verify and add a place; channels.json is not used
```

## Test

`tests/post-cv.test.mjs` is a spell-check for the file's promised structure. It reads
`POST-CV-HERE.md` as text and does not use the network, so it cannot and does not check whether a
place is alive, cheap or moderated — that is the manual job recorded in the `Проверено` date.

It fails when:

- a `###` entry in a checked section is missing one of the eight labelled lines: `Ссылка`,
  `Как попасть`, `Цена`, `Модерация`, `Кому`, `Аудитория`, `Язык и регион`, `Проверено`
  (the failure names the entry and the missing line, e.g. `@newplace: missing Цена`);
- `Проверено:` has no `YYYY-MM-DD` date after it;
- an entry under **Приостановленные** misses `Закрыто` (with a date) or `Причина`;
- a **Кандидаты** bullet does not contain the phrase «не проверено», so a reader cannot tell it
  apart from a checked entry;
- the intro/`Пополнение` stops saying that these places do not go into `channels.json`;
- `README.md` stops linking `POST-CV-HERE.md`.

In one line: the test pins what the text promises, not what the internet currently says.

## Non-goals

- No scraper, no automation, no new dependency, no CLI flag. The only new code is a test.
- No changes to `channels.json`, `start.mjs`, `usage()` or the dump format.
- No paid/affiliate placement and no ranking by price.

## Acceptance mapping

- Every entry states submit path, price, moderation and `checked` date → fixed fields + test.
- Closed/dead entries flagged or removed, never silent → **Приостановленные** + `@digitalcv`.
- `README.md` links `POST-CV-HERE.md` → already in §10; add a one-line pointer.
- No vacancy scraping → docs-only change plus test; no `start.mjs` edit.
- BL-5 moves to `docs/DONE.md` and leaves `BACKLOG.md`; `tests/backlog.test.mjs` stays green.

## Open questions

- Keep `@digitalcv` visible in **Приостановленные** as a caution, or drop it from the file
  entirely? Recommendation: keep it with the 2022 pause and the 2026-02-10 "relaunch" post, so a
  reader does not try a dead channel. **Resolved 2026-12-13:** kept under **Приостановленные**.
- Include AI services (Sofi, Runello) in this file or leave them to BL-7's `SERVICES.md`?
  Recommendation: include them under **Сервисы** because the user chose the broad scope, and state
  that they do not publish into a recruiter-visible catalog; BL-7 will own the full list.
  **Resolved 2026-12-13:** included under **Сервисы**; BL-7 owns the full services list.
