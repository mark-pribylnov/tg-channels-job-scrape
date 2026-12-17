# Services directory: rules, commands and the health check

`SERVICES.md` is a directory of services that help look for a job and apply for it:
websites and Telegram bots. The source of truth is `data/services.json`; `SERVICES.md` is
always built from it and is never edited by hand. Vacancies and channels live separately,
in `channels.json`.

## What goes on the list and what does not

A service is a place that helps a job seeker look for work or apply: a job board, an
aggregator, AI search and auto-apply, resume checking and writing, salary data, interview
preparation, a career community. The key requirement is being able to leave your resume; a
service that only accepts vacancies for employers does not fit (user decision 2026-12-15).

Not a service:

- a channel that is a source of vacancies (it lives in `channels.json`);
- a service or bot that only posts vacancies for employers and does not accept a resume from
  a job seeker;
- mentoring programmes and paid consultations on their own (user decision 2026-12-15);
- shortened links (`clck.ru`, `bit.ly`, `goo.gl`, `tinyurl.com`, `cutt.ly`, `u.habr.com`):
  they are not expanded here; expanding them is a separate task, BL-6;
- `hh.ru` vacancy and employer links (`/vacancy/…`, `/employer/…`);
- a link to a single vacancy or an application to it: deep pages `/jobs/…`,
  `/career(s)/…`, `/vacancies/…`, `/j/<code>` and applicant-tracking domains such as
  `apply.workable.com`, `jobs.ashbyhq.com`, `boards.greenhouse.io` are one vacancy, not a
  service;
- articles and news: paths `/blog/…`, `/news/…`, `/article/…` and hosts `blog.*`,
  `news.*`;
- advertising and support bots ("post an ad", "feedback bot", "support bot"), course and
  career-consultant funnels, lotteries and shops;
- services in Ukrainian: Russian and English are allowed if the service is on topic,
  Ukrainian is not (user decision 2026-12-13);
- language learning and educational platforms: a service for learning English or any other
  language (dictionaries, grammar, pronunciation, speaking practice, language exchange, and the
  like) is excluded before sampling (`isEducationalExcluded`, `isProposableService`), deleted
  from `data/services.json`, and its host or bot is added to `evidence/removed-services.json`
  so the miner never adds it again (owner decision 2026-12-17). Interview preparation and
  career education stay;
- social profiles (`vk.com`, `instagram.com`, `youtube.com`, `facebook.com`, `x.com`,
  `twitter.com`, `linkedin.com`);
- one's own channel (`t.me/<channel>`), Telegram folders and invites;
- `mailto:` and `tel:`.

A website and a bot are equal: a bot has no website, and that is a normal entry. A bot is
checked by its card `https://t.me/<handle>` and by `/start` through the existing MTProto
session (login is `node start.mjs --login` or `--login-qr`). The bot receives `/start` at most
once every 30 days; the check skips rejected and dead bots.

## Categories

Categories are fixed and go in this order:

1. `boards` — job boards and aggregators;
2. `ai-search` — AI vacancy search and auto-apply;
3. `resume` — resume checking and writing;
4. `salary` — salaries;
5. `interview` — interview preparation;
6. `community` — career communities and mentoring;
7. `relocation` — relocation and visas;
8. `posting` — vacancy posting;
9. `other` — other.

The category is guessed from keywords in the description or post and falls into `other`
when nothing matches. A human can change it: this is a decision field, not automation.

## Where candidates come from

The search rules live in one module, `scripts/services-signals.mjs`; this section repeats
them for a human reader.

| Source | What counts as a candidate |
|---|---|
| Channel description (bio) from `.cache/channels-raw.json` and `results/.cache/channels.json` | any non-excluded link and any `@…bot` |
| Downloaded dumps `results/**/*.md` (except `invite_*`) | a link only if the post has a service phrase ("разместить", "опубликовать", "бот", "сервис", "платформа", "отклик", "резюме", "подписка", "бесплатно") **and** the post is not a vacancy by the rules of `scripts/job-filter.mjs`; `@…bot` — always |

One service found in several places stays one entry and keeps all its sources:
`@channel, bio`, `@channel, post #123`, `вручную, чат`, `вручную, файл`,
`pinned (manual)`. In `SERVICES.md` the channel handle becomes a link to
`https://t.me/<channel>`, and a post is rendered as a link to the post itself:
`пост: https://t.me/<channel>/<number>`.

A link from a post is not taken if the post is a vacancy: a company website or framework
mentioned in vacancy text is not a service. This is decided by the same filter as
`--job-flags`, `scripts/job-filter.mjs`; a bot in a vacancy ("post a vacancy: @bot") still
stays a candidate, because that is the posting service. Advertising and webinar posts in
job channels are not vacancies and can contain `t.me/...?start=...` links; such a bot reaches
the candidate queue and is filtered out during manual review.

The deduplication key is `web:<host><path>` (host lowercased, without `www.`, query,
anchor or trailing `/`) or `bot:<handle>`. The entry `id` is derived from the key.

The channel description is taken from the same HTML the scraper already downloads: no
separate request, and the `.md` format does not change. Pinned messages are not marked in
the public Telegram preview, so a service from a pin is added by hand with
`foundIn: "pinned (manual)"` — a known gap, not a bug.

## Commands

```powershell
# find candidates in descriptions and dumps
node scripts/find-services.mjs

# check websites and bots, fill in empty names and descriptions
node scripts/check-services.mjs

# view a sample of candidates to review
node scripts/find-services.mjs --sample 40 --out evidence/services-sample.md

# confirm that the service still does what it says;
# for a candidate this is the "yes" — the entry becomes verified and enters SERVICES.md
node scripts/mark-service.mjs <id> --ok

# set or override the role, alone or together with a verdict
node scripts/mark-service.mjs <id> --role <slug>

# mark closed or stale — the reason is required
node scripts/mark-service.mjs <id> --dead --reason "домен продан"
node scripts/mark-service.mjs <id> --stale --reason "сменился формат"

# rebuild SERVICES.md from the registry
node scripts/build-services.mjs

# check the schema and that SERVICES.md is up to date
npm run verify:services

# check that the file matches the registry without writing
node scripts/build-services.mjs --check
```

## Unfit services: a separate list

Everything a human rejected is not discarded silently. There are two levels of memory:

- an entry in `data/services.json` with `status: "rejected"` and a reason — so the same
  address is not proposed again;
- `evidence/removed-services.json` — a list of hosts and bots that never fit (a shop, a
  framework, an advertising bot, a company website). The miner reads it and skips such
  candidates completely, just as `evidence/removed-channels.json` skips channels.

```json
{
  "removed": [
    { "kind": "host", "value": "apex.ru", "reason": "магазин автозапчастей", "removedAt": "2026-12-13" },
    { "kind": "bot", "value": "eth_jobs_bot", "reason": "мёртвый бот, не отвечает", "removedAt": "2026-12-13" }
  ]
}
```

`kind` is `host` or `bot`; `value` is a domain without a scheme or a handle without `@`;
`reason` is required. The file is filled in by hand together with rejecting an entry;
`npm run verify:services` checks its shape. Another list is `--denylist <file>` of
`find-services.mjs`; by default it uses `evidence/removed-services.json`.

`find-services.mjs` only adds: it does not change `status`, `checked`, `autoChecked`,
`what`, `name` or `category` of existing entries. Therefore a repeated run does not
overwrite human decisions or dates. If the `id` hash matches but the entry already exists,
no new entry is created: only missing sources are added. A rejected service is not
proposed again.

`mark-service.mjs <id> --ok` is a human "yes". For a candidate it sets `verified` and the
check dates, but only if the entry already has `what`: the automatic check fills it from
the page description, and if there is no description, add one line to `data/services.json`
and repeat. For `dead` and `stale` the same command returns the entry to `verified`. After
the answer, rebuild `SERVICES.md` with `node scripts/build-services.mjs`.

`mark-service.mjs <id> --role <slug>` sets only the role. The slug is validated against
the `roles` array in `data/services.json`; status, dates and the service URL are untouched.
It can be used alone or together with `--ok` / `--dead` / `--stale`. An unknown slug is an
error with the message `неизвестная роль: <slug> (нет в registry.roles)`; the available
slugs are the `id` values in `data/services.json` under `roles` (the same 24 slugs as the
role groups in `channels.json`).

The automatic check updates `autoChecked`, which is rendered in `SERVICES.md`; therefore
`check-services.mjs` and the card before a run rebuild `SERVICES.md` themselves. A manual
edit of `data/services.json` does not — after it, run `build-services.mjs`.

## Statuses

- `candidate` — found, but the human has not said "yes" yet; not shown in `SERVICES.md`;
- `verified` — confirmed by a human and shown in the directory;
- `rejected` — the human said "no"; stays in the registry so mining does not propose it
  again;
- `stale` — the human has not yet confirmed that the service is the same; **or** the
  linked channel has been silent for more than 180 days (see below). Shown separately,
  never deleted;
- `dead` — the automatic check got a hard 404/410/451 twice in a row for an entry that was
  already `verified` or `stale`; shown separately, never deleted. A candidate never becomes
  `dead` automatically: it is not published yet.

`dead` is reversible: `mark-service --ok` returns the entry to `verified`. Nothing is
deleted silently.

## Automatic health check

`check-services.mjs` is the routine a human should not have to do.

- **When to check:** `autoChecked` is empty or older than **30** days. A fresh entry spends
  no request. Website and bot checks form one queue capped at `--limit` entries (15 by
  default); linked channel previews form a separate queue, also capped at `--limit`. Each
  queue runs in three workers, so up to six requests run at once, each with a 10-second
  timeout. A fresh cached preview is reused without a request. `--force` bypasses that
  reuse, ignores both freshness checks (30 days for `autoChecked` and for the preview
  cache) and includes `dead` and `rejected` entries in both queues instead of skipping them.
- **Website success:** a 2xx response, a non-empty `<title>`, and not a soft-404 (`404`,
  `not found`, `domain for sale`, `parked`). Then `autoChecked` becomes today's date and
  empty `name` and `what` are filled from the page.
- **Bot success:** page `t.me/<handle>` with a title and **not** the generic placeholder
  `Telegram: Contact @…`. The bot is never messaged.
- **Hard failure:** 404, 410 or 451. One such response is recorded in
  `.cache/services-health.json` and shows the entry to a human. **Two** hard failures at
  least 24 hours apart move the entry to `dead` with the reason
  `автопроверка: HTTP … (2 проверки)`. One bad run does not kill a service.
- **Offline/network:** DNS, TLS and timeouts are not proof of death. The entry goes to a
  human, but `dead` is never set.
- **Suspicious:** the page responded but looks like a placeholder. `autoChecked` is not
  updated, and the entry goes to a human with a reason.

An offline run breaks nothing: the check could not run, and scraping continues.

## Linked channel and role

For each service the registry can store the channel the service links to, how often that
channel posts, and the job role it serves. The rules live in
`scripts/services-linked-channel.mjs`.

New optional fields on a service entry in `data/services.json` (all empty by default, so
existing entries validate unchanged):

- `linkedChannel` — the channel handle without `@`, or `''`;
- `lastPostAt` — the newest post date, `YYYY-MM-DD`, or `''`;
- `postsPerMonth` — the number of posts in the last 30 days visible in the preview, a
  non-negative integer, or `null`; the preview shows at most about 20 messages, so for a
  very busy channel this is a lower bound;
- `role` — a role slug, or `''`.

`data/services.json` also has a top-level `roles` array of `{ id, label }` objects, 24
roles mirroring the role groups in `channels.json` (for example `gamedev`, `embedded`,
`design`, `onec-bitrix`, `data-ai`, `frontend`, `backend`, `mobile`, `qa`, `devops`,
`security`, `hr`, `marketing`, `product`, `project`, `junior`, `relocation`; the other
slugs exist for a human override).

**One hop, one channel.** The linked handle is taken from `name`, `what`,
`sources[].snippet`, and `botCheck.reply` (the bot's answer to `/start`), in that order:
`@handle` or a `t.me/<handle>` link (also `telegram.me/<handle>`). A handle ending in `bot`
(the service itself), the service's own handle, and repeats are skipped; the first remaining
handle wins. A handle introduced as a contact — «админ», «по вопросам», «реклама»,
«размещение», «сотрудничество», «поддержка», «связь», «контакт» — is skipped unless the
same phrase also says «канал»: an admin or ad contact is not the service's channel, and its
preview would only answer «канал не найден». If nothing is found, `linkedChannel` stays
empty and no preview is requested.
Only the public preview `https://t.me/s/<handle>` is read: the channel is never crawled.

**Checking the posting place.** If the card, bot reply, or source contains a link to a
channel or another resource where the resume or vacancy will be posted, that place must be
opened and checked to be alive. For a Telegram channel, `check-services.mjs` reads the preview
itself and adds `канал молчит N дней (@handle)` or `канал @handle: …` to the human list when
the channel is silent or missing; during sample review the agent or human opens the link and
checks that recent posts exist. A dead channel or resource is a reason to reject the
candidate.

**Preview cache and cadence.** Previews are cached by handle in the fixed file
`.cache/services-linked-channels.json` (there is no new CLI flag). An entry younger than
**30** days is reused; a failed fetch is kept with `ok: false` and retried only after that
TTL. `check-services.mjs` runs linked-channel checks together with the URL checks: the two
form separate queues, each capped at `--limit` and each running in its own three workers;
both honor `--force`, and both skip `dead` and `rejected` entries unless `--force` is
given (a fresh cached preview is likewise reused unless `--force` is given). A failure
(network error, non-2xx, or a `notFound` preview page without a
channel) is recorded in the cache and shown to a human with the reason
`канал @handle: <reason>`. It is never fatal, never counts as a hard failure, and never
marks the service `dead`.

**Confirmation holds the reasons.** The linked-channel reasons — «канал молчит N дней»,
«канал @handle: …» and «роль не определена» — are shown to the human only when the preview
was fetched after the last human confirmation (`checked`; an empty `checked` counts as
eligible). A preview fetched on the confirmation day or earlier, and a cached one, do not
put a confirmed entry back on the list; a preview fetched after that date asks again. That
is why `mark-service --ok` clears these entries from the card until a newer preview is
observed.

**Silent channel.** If the preview was read and `lastPostAt` is older than **30** days,
the service goes to the human list with the reason «канал молчит N дней (@handle)» — unless
the preview is not newer than the last human confirmation. If it
is older than **180** days, the service additionally gets `status: stale` with
`statusReason: "канал сервиса молчит N дней"` — only for an entry that is currently public
(`verified` or `stale`), and only under the same rule. The human can
reverse it with `mark-service --ok`, which sets `checked` to today: the confirmation holds
until a preview fetched after that date is observed. It is never set automatically to
`dead` and never applied to `candidate` or `rejected`.

**Role derivation.** The role is guessed by deterministic keyword rules, in a fixed
order, over the lowercased `name + what + linked channel title + linked channel
description`. The first matching rule wins, so the result is reproducible; no match leaves
`role` empty. The rules reuse the 24 role slugs from `channels.json`. A non-empty role is
written only when the field is empty: a human-set role is never overwritten by automatic
checks. If the role is still empty after the guess, the service goes to the human list
with the reason «роль не определена» and the exact command
`node scripts/mark-service.mjs <id> --role <slug>` — again only when the preview is newer
than the last human confirmation.

**Showing the role.** In `SERVICES.md` the verified table has a «Роль» column between
«Что делает» and «Источник»: it shows the role label from `roles`, or `—` when the role is
empty. Rendering stays deterministic. Rebuild with `node scripts/build-services.mjs` and
verify with `npm run verify:services`.

## Card, banner and `--no-service-check`

This replaces memory. A date does not remind anyone by itself, so the program puts the
question in front of your eyes.

- Before scraping, if there are entries waiting for a human, a large card is printed: what
  the entry is, why, what to do and two exact commands. `[1]` — exit and review the list,
  `[2]` or Enter — continue without the check.
- The pre-run check is printed while it runs: a header (`Проверка сервисов и каналов перед
  запуском: …`), then two explanation lines — `зачем: …` (we check that sites, bots and
  channels are still alive so a run does not waste time on dead sources) and `почему
  подтверждает человек: …` (automation only sees that a page responds, not that the service
  still does what its description says; that is why a human confirms it every 180 days), then
  one line per site, linked channel and bot (`проверяю сайт …`, `проверяю канал …`), and a
  closing line with how many were checked and how many wait for a human. A run waiting on the
  network does not look frozen.
- After the work, a short banner is printed with the number of entries and the path to the
  list: a long run must not bury it.
- `SERVICES-TO-CHECK.md` is local, created automatically, and not tracked by git. It has
  the same information as the card, with `mark-service.mjs` commands. If nothing is
  waiting, the file is deleted.
- `--no-service-check` disables both the card and the banner: for automatic runs where
  nobody sits at the terminal.
- Without a TTY (output to a file, CI, a pipe) the card is printed but does not wait for
  input: scraping continues.

## Manual review every 180 days

Automation can prove that a page responds. It cannot prove that the service still does what
it says. Therefore a `verified` entry whose `checked` is older than **180** days goes to the
same list and the same card. The answer is one command:
`node scripts/mark-service.mjs <id> --ok` (updates `checked` and `autoChecked`) or
`--dead/--stale --reason "…"`. A linked channel silent for more than 180 days also sets
`stale` for a public entry, as described above; `mark-service --ok` confirms it again and
the confirmation holds until a newer preview of the channel is fetched.

`checked` is the date of the last human confirmation. `autoChecked` is the date of the last
successful automatic check; a human does not edit it.

## Sample review and one-time approval

1. `node scripts/find-services.mjs` — add candidates.
2. `node scripts/check-services.mjs` — give them names and check the pages.
3. `node scripts/find-services.mjs --sample 40 --out evidence/services-sample.md` — a
   sample to review (later batches use `evidence/services-sample-2.md` and so on). The sample
   skips `language: "uk"` candidates, old Ukrainian entries recorded as `language: "ru"`
   (language is re-checked from the name and snippets), and educational services.
4. The agent or human opens every row: for a bot, the card and the `/start` reply; for a
   website, the page. If the message contains a link to a channel or another resource where
   the resume or vacancy will be posted, it is opened and checked to be alive. In the sample
   file the source field links to the post (`пост: https://t.me/<channel>/<number>`) and to the
   channel for `bio`; an approved bot also shows the place where it was found or posts resumes.
5. The human answers "useful / not useful" for each row. Useful means a place where a job
   seeker can leave a resume or search for a job; vacancy-only services for employers,
   mentoring programmes, paid consultations, ads, support bots and funnels are rejected.
   Plain vacancy-listing sites are not added: such lists can be found through Google. If the
   service is already in the directory (for example, its Telegram bot), a second duplicate
   website is not added. Approved entries become `verified` with `checked`, one line of `what`
   and `autoChecked`; a resume posting price goes to `price` with a date and into `what`.
   Rejected ones become `rejected` with a reason and are added to
   `evidence/removed-services.json`.
6. After that, automation: only the 180-day check, suspicious pages and a silent linked
   channel bring a human back, and they do it through the card.

## How accuracy is measured

Accuracy is measured on a manual sample, not on the whole registry: for each candidate
from `--sample` a human writes `useful` or `not-useful`, the result is stored in
`evidence/services-sample.json`, `evidence/services-sample-2.json` and later files, and
precision = useful / all labeled. The numbers and limits are in
`evidence/services-mining.md`. An empty sample gives no precision: writing "100%" without
labels is not allowed.

## Limitations

- The public preview does not show pinned messages: a service from a pin is added by hand.
- The linked channel preview shows only about 20 recent messages: `postsPerMonth` is the
  count within the preview and can undercount a very busy channel; only one channel per
  service is read (one hop), and its failures are recorded rather than fatal.
- The role guess is a set of deterministic keyword rules and can be wrong; the human
  override `--role` fixes it and is never overwritten.
- A bot is checked by its card and first `/start` reply; what it really does and whether it
  helps a job seeker is confirmed by a human or an agent from the description and reply.
- Privacy and prices are not checked automatically; `price` is filled by a human with a
  date.
- 403 and other non-404 responses are not treated as death: this may be bot protection.
- Mining reads git-ignored `.cache/` and `results/`; a fresh worktree does not have this
  data until it is copied.
