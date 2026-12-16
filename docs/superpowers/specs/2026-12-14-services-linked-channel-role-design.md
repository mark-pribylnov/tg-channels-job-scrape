# Linked channel and role for services (BL-13 / issue #4) — design

**Date:** 2026-12-14
**Status:** approved (user approved the design in session on 2026-12-14)
**Issue:** [#4](https://github.com/mark-pribylnov/tg-channels-job-scrape/issues/4) · BL-13 — Follow the channel a service links to, judge its rhythm and derive the role
**Plan:** `docs/superpowers/plans/2026-12-14-services-linked-channel-role.md`

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Reuse the role slugs from `channels.json` (`gamedev`, `embedded`, `design`, `onec-bitrix`, …) instead of inventing a new vocabulary | approved by the user 2026-12-14 | — |
| Deterministic keyword rules for the role guess; no dependency on the still-open BL-12 agent fallback | approved by the user 2026-12-14 | — |
| Human can override a role with `mark-service <id> --role <slug>`; automatic checks never overwrite a non-empty role | approved by the user 2026-12-14 | — |
| One hop only: read the channel preview, never crawl the channel or message a bot | approved by the user 2026-12-14 | — |
| A silent channel is recorded and goes to the human list, never auto-deletes a service | approved by the user 2026-12-14 | — |
| 30-day silence → human list; 180-day silence → `stale` (mirrors the existing TTLs) | approved by the user 2026-12-14 | — |
| Confirmation holds all linked-channel reasons (30-day silence, failed preview, undefined role) until a preview fetched after `checked`; contact/admin mentions in a bio are not linked channels unless the phrase names a channel | amended by issue #46 2026-12-16 | — |

## Intent

A bot or site often links to the channel where it actually works. That channel tells more than
the card: whether it posts at all, how often, and what it is about. Two review findings drove this
item: `@FastCodeIM_Bot` lives next to a channel that posts once every two weeks and does not let a
candidate post a vacancy; `@find_dream_offer_bot` points to a channel with no posts for a year,
which means the service is dead. The user also asked to mark a role (gamedev, embedded, design,
1C) automatically — `@gamedevHR_bot` is clearly gamedev from its name, description and
`@gamedevjob`.

The registry already knows service *categories* (boards, resume, …) and checks whether a site or
bot card opens. It does not know which channel a service works in, when that channel last posted,
or the job role it serves. This feature adds that, one hop at a time, with every failure recorded
and never fatal.

## Goals

- Follow one linked channel per service and record `linkedChannel`, `lastPostAt` and
  `postsPerMonth`.
- Derive a `role` from the service name, description and the linked channel; store it in the
  registry and show it in `SERVICES.md`; let the human override it.
- Put a silent channel on the existing human list; mark a very stale channel `stale`.
- Keep the whole thing deterministic and testable with an injected fetch function — no live
  network in tests.

## Non-goals

- No crawling beyond the channel preview (`https://t.me/s/<handle>`).
- No messaging a bot; no reading private channels through MTProto here.
- No dependency on the BL-12 agent fallback (still open). Ambiguous roles go to the human.
- No automatic deletion: a silent channel never changes `status` to `dead` by itself.
- No change to the service category rules in `services-signals.mjs`.

## Current state

- `scripts/check-services.mjs` checks a service's own URL, updates `autoChecked`, counts hard
  failures toward `dead`, and builds the human list. It has no notion of a linked channel.
- `scripts/fetch-channel-previews.mjs` fetches `https://t.me/s/<handle>` and parses the title,
  description, counter and message text — but stores message text only, with no dates.
- `data/services.json` has `categories` and service entries; there is no role field.
- `channels.json` groups channels by role slug and human label; role slugs are the vocabulary to
  reuse. `evidence/channels-by-role.json` is the corresponding classifier evidence.
- `scripts/services-registry.mjs` validates the registry and renders `SERVICES.md`, grouped by
  category. `scripts/mark-service.mjs` applies a one-line human verdict.
- Tests: `tests/check-services.test.mjs`, `tests/services-registry.test.mjs`,
  `tests/services-signals.test.mjs`, `tests/services-docs.test.mjs`.

## Approach considered

- **Deterministic rules + reused roles (chosen).** A small pure module extracts the handle, parses
  the preview, computes cadence and guesses a role from keyword rules. Reuses `channels.json`
  slugs and the existing cache/human-list plumbing. Works offline with an injected fetch.
- **Agent/LLM fallback (BL-12).** Would add a nondeterministic dependency on work that is not
  done. Rejected; the human override covers ambiguous cases.
- **New role vocabulary.** Would diverge from `channels.json` and `evidence/channels-by-role.json`.
  Rejected.
- **Deep crawl of the channel.** Expensive, out of scope, and not needed for cadence. Rejected.

## How it works

### Linked channel extraction

`scripts/services-linked-channel.mjs` is the single source of truth for the rules.

- Text sources, in order: `name`, `what`/description, `sources[].snippet`.
- Match `@[A-Za-z][A-Za-z0-9_]{3,31}` and `t.me/<handle>` (also `telegram.me/<handle>`), strip
  trailing punctuation and `/<digits>`.
- Skip a handle that ends in `bot` (that is the service itself), equals the service's own handle,
  or is already seen. Keep the first remaining handle — one hop, one channel.
- A handle introduced as a contact — «админ», «по вопросам», «реклама», «размещение»,
  «сотрудничество», «поддержка», «связь», «контакт» in the phrase before the handle — is skipped
  unless the same phrase also says «канал» (issue #46). Admin and ad contacts are not the
  service's channel; their preview only ever answers «канал не найден».
- If nothing is found, `linkedChannel` stays empty and no preview request is made.

### Preview fetch and cadence

- `GET https://t.me/s/<handle>` with the existing UA, `accept-language`, redirect follow and a
  10 s timeout (same as `check-services.mjs`).
- Parse `og:title`, `tgme_channel_info_description`, and each message's `<time datetime="…">`
  inside `tgme_widget_message_date`. The preview shows at most ~20 messages.
- `lastPostAt` = the newest message date, `YYYY-MM-DD`. `postsPerMonth` = number of messages with
  a date in the last 30 days (integer). If no dates are present, both stay empty.
- Cache keyed by handle in `.cache/services-linked-channels.json`, holding `{ ok, title,
  description, lastPostAt, postsPerMonth, fetchedAt, reason? }`. A cached entry younger than 30
  days wins; a failed fetch keeps `ok: false` and is retried only after the TTL. Failures are
  recorded in `reason` and never throw.
- A `notFound` preview (page has `tgme_page_title` but no `tgme_channel_info`) is a recorded
  failure, not a `dead` verdict.

### Role derivation

- Rules are fixed keyword → role-slug pairs over `name + ' ' + description + ' ' + linked-channel
  title + ' ' + linked-channel description` (lowercased):
  `gamedev` (gamedev, игра, unity, unreal), `embedded` (embedded, встраиваем, микроконтролл,
  stm32, esp32), `design` (дизайн, ux, ui, figma), `onec-bitrix` (1c, 1с, битрикс, onec, bitrix),
  `data-ai` (ml, нейросет, data scientist, ai), `frontend`, `backend`, `mobile`, `qa`, `devops`,
  `security`, `hr`, `marketing`, `product`, `project`, `junior`, `relocation`.
- First matching rule wins; fixed order keeps it deterministic. No match → empty role.
- The role is written only when the registry field is empty. A human-set role is preserved.
- Role slugs are validated against a `roles` array in `data/services.json` (mirroring
  `channels.json`), so unknown ids fail `validateRegistry`.

### Human list and status

- A service with a successfully read linked channel whose `lastPostAt` is older than 30 days is
  added to `needsHuman` with the reason «канал молчит N дней» and the channel handle.
- Older than 180 days additionally sets `status: stale` with
  `statusReason: "канал сервиса молчит N дней"` — only for a currently public service
  (`verified`/`stale`), reversible by the human, never for `candidate`/`rejected`.
- An ambiguous role (no rule matched) is added to `needsHuman` with the reason
  «роль не определена» and the exact `--role` command.
- A failed preview is recorded in the cache and added to `needsHuman` with the failure reason, but
  never counted as a hard failure and never marks the service `dead`.
- All three linked-channel reasons and the `stale` transition are gated by the human
  confirmation: they apply only when the preview was fetched after `checked` (an empty `checked`
  counts as eligible). A cached or same-day preview never puts a confirmed entry back on the list
  (issue #46).
- Existing service-URL health checks are unchanged; both feed the same `needsHuman` list and
  `SERVICES-TO-CHECK.md`.

### Registry and rendering

New optional fields on a service entry: `linkedChannel` (string or `''`), `lastPostAt`
(`YYYY-MM-DD` or `''`), `postsPerMonth` (non-negative integer or `null`), `role` (role slug or
`''`). All absent/empty by default, so existing entries validate unchanged. `data/services.json`
gains a top-level `roles` array of `{ id, label }` mirroring the `channels.json` groups.

`renderServices` adds a «Роль» column to the verified table, using the role label from `roles` or
`—` when empty. No other generated output changes; rendering stays deterministic.

### CLI

- `check-services.mjs` runs linked-channel checks as part of `checkServices`, sharing the existing
  `--limit`, `--force`, cache and report paths. It writes `.cache/services-linked-channels.json`.
- `mark-service.mjs <id> --role <slug>` sets `role` (validated against `roles`) and leaves status,
  dates and the service URL alone. `--ok` / `--dead` / `--stale` are unchanged.

## Tests

- `tests/linked-channel.test.mjs` (new): handle extraction (bio snippet, t.me link, bot self,
  own handle, no link, dedupe); preview parsing with a fixture (title, description, dated
  messages, notFound); cadence computation; role guess for the four named examples + ambiguous;
  one-hop limit.
- `tests/check-services.test.mjs`: extend with silent-channel → human list, 180-day → stale,
  failed preview non-fatal, cached preview reuse, role written only when empty.
- `tests/services-registry.test.mjs`: validate new fields (bad date, negative cadence, unknown
  role, missing roles array tolerated) and render the «Роль» column.
- `tests/services-docs.test.mjs`: README / manual mention the new fields, `--role`, and the human
  reasons.

## Docs

- English manual `docs/manuals/en/services-directory.en.md` first, then Russian
  `docs/manuals/services-directory.ru.md` rewritten from its main points: new fields, role rules,
  thresholds, `--role`, and the human reasons.
- `README.md` and `usage()` in `start.mjs`: a short note that services now record a linked
  channel, its rhythm and a role, plus `mark-service … --role`. `tests/batch-list.test.mjs`
  contract test updated in the same change.
- `docs/issues.md`: fill the PR column for the BL-13 / #4 row once the PR exists.

## Acceptance mapping (issue #4)

| Criterion | Where it is proven |
|---|---|
| `check-services.mjs` follows one linked channel, caches, records last post date and cadence | `linked-channel` + `check-services` tests |
| 30 days silent → human list; 180 days → stale | `check-services` tests |
| Role derived from name, description and linked channel, stored, shown in `SERVICES.md`, human override | `linked-channel`, `services-registry`, `mark-service` tests |
| No crawl beyond preview; failures recorded, never fatal | preview parser + `check-services` failure test |
| Tests cover a live channel, a silent channel, a missing link and a role guess | `linked-channel` + `check-services` tests |

## Risks

- Telegram preview markup may change; parsing is defensive — a missing date is recorded as empty,
  never a crash.
- The 20-message preview undercounts cadence for very busy channels; `postsPerMonth` is explicitly
  «posts in the last 30 days within the preview», documented as such.
- `channels.json` role slugs can change; `roles` is a snapshot in the registry, validated on load,
  and a human can edit it with the rest of `data/services.json`.
