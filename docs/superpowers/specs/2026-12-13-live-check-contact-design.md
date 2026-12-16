# Live check: a Contact page is not a verdict (BL-8) — design

**Status:** approved
**Added:** 2026-12-13

## Decisions and gates

| Decision | Status | Gate / owner |
|---|---|---|
| Approach A: confirm a Contact page with the public post preview and a delayed batch recheck | confirmed | user, 2026-12-13 chat |
| Add the status `UNVERIFIED` and the reason `unverified-contact` | confirmed | follows from approach A; user approved the option that named it |
| A profile fetch failure or a non-2xx response also ends as `UNVERIFIED`, not `BROKEN` | confirmed | design call: the same rule — no answer is not proof of death |
| End-of-batch recheck covers every `BROKEN` and `UNVERIFIED` row, not only Contact rows | confirmed | design call: one rule for "batch result is a hypothesis" |
| No new CLI flags; a `--url` run must pass `--out` and the script refuses to overwrite the shared evidence file with one row | confirmed | design call; prevents the documented footgun in BL-8 |
| Human removal gate stays: nothing is removed from `channels.json` automatically | confirmed | BL-1 / AGENTS.md |
| Invite and folder handling stays as it is today | confirmed | out of scope |

No open gates. The exact backoff values and fixture trimming are left to the builder; they
cannot change the rule below.

## Intent and why

`scripts/check-channels.mjs` fetches `https://t.me/<handle>` for every channel and writes
`OK` or `BROKEN` to `evidence/channels_check.json`. For a public username Telegram serves
two different pages from the same URL:

- **View** — a real channel: name, description, subscriber count in `tgme_page_extra`,
  and a «View in Telegram» button.
- **Contact** — a generic username card: `tgme_page_extra` is just `@handle` and the button
  is «Send Message». Normally this means the username does not exist.

During the 2026-12-13 batch, five live channels (`@devjobs`, `@DevZoneGD`, `@forgamedev`,
`@GameDev_and_Tech_vacancy`, `@gamedev_unity_unreal_engine_jobs`) received the Contact page
and were written as `BROKEN` / `username does not exist`. A targeted recheck minutes later
returned `View` / `OK`. BL-1 turns a `BROKEN` row into a proposed drop, so one wrong answer
can remove a good channel.

The checker already retries a Contact page four times (~7 s total) and still lost that
batch. More retries of the same URL are not enough.

## What was observed (2026-12-13)

Probed from this machine with the checker's own user agent:

| URL | Result |
|---|---|
| `https://t.me/devjobs` | `<title>Telegram: View @devjobs</title>`, `tgme_page_extra` = `44 639 subscribers`, action `View in Telegram` |
| `https://t.me/zzqqxx_nonexistent` (valid-format, missing) | `<title>Telegram: Contact @zzqqxx_nonexistent</title>`, `tgme_page_extra` = `@zzqqxx_nonexistent`, action `Send Message`, no subscriber count |
| `https://t.me/s/devjobs` | title `Game Development Jobs – Telegram`, `tgme_channel_info` present, message widgets present |
| `https://t.me/s/zzqqxx_nonexistent` | redirects to `https://t.me/zzqqxx_nonexistent`, Contact page, no `tgme_channel_info` |
| 12 quick sequential requests to `https://t.me/devjobs` | 12 × View — the transient Contact state did **not** reproduce from this IP in a small burst |

Two caveats worth pinning in tests:

- One missing username (`qzxqzxqzxqzxqzx`) returned `og:title` = `~` and
  `og:description` = `You can contact @… right away.` — the `<title>` and
  `tgme_page_extra`/action were still the Contact ones. Do not classify from `og:title`
  alone.
- A username longer than Telegram's limit redirected to `https://telegram.org/` (HTTP
  200). A real but invalid-length handle is not the same as a missing valid username;
  the checker should treat an unexpected final URL as `UNVERIFIED`, not `OK`.

The observed shapes are enough to build the rule without reproducing the outage. A
time-boxed reproduction attempt is still worth recording, but it is not a gate.

## Goals

- A single Contact page never produces `BROKEN`.
- A live channel is confirmed by an independent page: `https://t.me/s/<handle>` shows the
  public preview, or a later recheck shows the View page.
- A genuinely missing username still ends as `BROKEN` / `username does not exist` once
  two separate checks agree.
- The batch summary reports rechecked rows and rechecked failures separately.
- The decision rule is pure, tested on stored HTML fixtures, and documented in one place.
- `verify` fails on confirmed `BROKEN` rows but only warns on `UNVERIFIED` rows.

## Non-goals

- No change to private invite reading, MTProto, `start.mjs`, or the scraping output.
- No crawling of preview posts; the preview is used only as a presence signal.
- No automatic removal from `channels.json`; the BL-1 human gate stays.
- No general redesign of the classification pipeline or the evidence format.
- No new runtime dependency.

## Anti-goals

- A live channel written as `BROKEN` on one Contact page — the bug this closes.
- `npm run verify` failing because a page was temporarily unavailable.
- Tests that call the live network; all classification tests use fixtures and a fake
  `getPage`.

## Approaches considered

| Approach | What it does | Trade-off | Verdict |
|---|---|---|---|
| **A. Preview-confirmed Contact + delayed recheck** | On Contact, fetch `t.me/s/<handle>`; if it shows the channel, it is alive; if both pages say Contact, recheck the whole batch later; if no answer, write `UNVERIFIED` | Two extra requests only for suspects; needs a testable core module and one new status | **Chosen** |
| B. Delayed recheck only | Re-fetch every `BROKEN` row after the batch | Smallest change, but the same endpoint can stay in the transient state for the whole batch | Rejected: does not add a second signal |
| C. Contact is never `BROKEN` | Every Contact page becomes `UNVERIFIED` and waits for a human | Safest, but genuinely dead usernames never resolve and `verify` warns forever | Rejected: does not meet the acceptance criterion that a missing username is still detected |

## Design

### Status and reason vocabulary

| Status | Reason | Meaning |
|---|---|---|
| `OK` | `public` | View page with a subscriber count |
| `OK` | `public (preview-limited)` | View page without a visible count |
| `OK` | `public (contact page, preview confirms)` | The profile showed Contact, but `t.me/s/<handle>` showed the real channel |
| `OK` | `public (contact page, recheck confirms)` | The profile and preview showed Contact during the batch, but the later recheck showed View/preview |
| `OK` | `private invite` / `folder` | Unchanged |
| `BROKEN` | `username does not exist` | Two separate checks (first pass + recheck) both saw Contact on profile and preview |
| `BROKEN` | `invalid/expired invite link` | Unchanged |
| `UNVERIFIED` | `unverified-contact` | Contact page, but the preview and recheck could not produce a clear answer |
| `UNVERIFIED` | `fetch failed: …` | The profile page never loaded after the retries (was `BROKEN`) |
| `UNVERIFIED` | `http <status>` | Non-2xx response |
| `UNVERIFIED` | `unexpected page` | Final URL outside `t.me`/`telegram.me` (for example `telegram.org`), or a public page that is neither View nor Contact |

`UNVERIFIED` is the third state: Telegram did not give a usable answer. It is a warning
for the human, never a drop candidate.

### Per-channel flow

1. Fetch the profile URL with the current retry budget (4 attempts, exponential backoff).
2. If the profile is a public Contact page:
   - wait briefly, fetch `https://t.me/s/<handle>`;
   - **alive** if the preview page has `tgme_channel_info` or a `… – Telegram` title and is
     not a Contact page (a redirect back to a View profile also counts);
   - **missing** if it is a Contact page;
   - **error** if it fails or returns a non-2xx.
3. Non-Contact results keep today's classification: View → `OK`, invite/folder → as
   before. A profile fetch failure or a non-2xx response → `UNVERIFIED`.
4. After every target has been checked once, wait (default 5 s), then recheck every
   `BROKEN` or `UNVERIFIED` row sequentially with a short gap. Apply the second result as
   the final one and record it in the row.
5. A Contact row ends as:
   - `OK` if any preview/recheck showed the channel;
   - `BROKEN` / `username does not exist` if the profile and preview were Contact in both
     rounds;
   - `UNVERIFIED` / `unverified-contact` if any round only produced errors and no round
     confirmed the channel.
6. Sort by URL and write the JSON as today.

### Row fields

Existing fields stay. Rows whose **first profile page** was Contact get:

```json
"contact_check": { "preview": "alive|missing|error", "recheck": "alive|missing|error|null" }
```

Rows rechecked at the end get:

```json
"recheck": { "status": "OK|BROKEN|UNVERIFIED", "reason": "…" }
```

No timestamps inside these fields: the evidence stays deterministic for a re-run.

### Batch report

Per-row lines keep the `STATUS url | reason` shape. The final summary separates the
recheck:

```
wrote <path>: 365 links, 360 OK, 4 BROKEN, 1 UNVERIFIED
recheck: 5 suspect row(s) -> 4 OK, 1 BROKEN
recheck still BROKEN: https://t.me/x (username does not exist)
recheck unverified: https://t.me/y (unverified-contact)
```

A `--url` run prints the same summary for one row.

### `--url` safety

If `--url` is given without `--out`, the script refuses to run: the default output is the
shared `evidence/channels_check.json`, and overwriting it with one row destroys the batch
evidence. The error names the required form:

```
--url требует --out <tmp>: иначе общий evidence/channels_check.json перезапишется одной строкой
```

Exit code 1; the existing file is untouched. With `--out`, behavior is as documented in
the manuals. A `--url` that matches no channel is also an error and writes no file.

### Consumers

- `scripts/verify-channels.mjs`: `BROKEN` rows in `channels.json` stay errors;
  `UNVERIFIED` rows become warnings (`… unverified-contact — перепроверьте вручную`).
  An unrecognized status is an error, so a typo cannot hide a dead row.
- `scripts/classify-channels.mjs` and `scripts/audit-channels.mjs` already read only
  `status === 'BROKEN'`; `UNVERIFIED` is ignored, which is the intended behavior. Add a
  line to the manuals so this is not accidental.
- `scripts/check-channels.mjs` remains the only file that performs network requests; the
  rule lives in a new importable `scripts/check-channels-core.mjs`.

### Tests and fixtures

`tests/fixtures/check-pages/` gets trimmed real pages:

- `view.html` — a View profile with a count;
- `view-no-count.html` — View without a count;
- `contact.html` — the generic Contact card (including the `og:title` = `~` variant);
- `preview.html` — a public preview with `tgme_channel_info`;
- `telegram-org.html` — the unexpected redirect target.

`tests/check-channels.test.mjs` uses a fake `getPage` and injected `sleep`:

1. View → `OK` / `public`.
2. View without count → `OK` / `public (preview-limited)`.
3. Contact + preview alive → `OK` / `public (contact page, preview confirms)`, no
   `BROKEN` at any point.
4. Contact + preview missing + recheck View → `OK` / `… recheck confirms`, `recheck`
   recorded.
5. Contact + preview missing + recheck missing → `BROKEN` / `username does not exist`.
6. Contact + preview error + recheck error → `UNVERIFIED` / `unverified-contact`.
7. Profile fetch error → `UNVERIFIED` / `fetch failed: …`.
8. Non-2xx or `telegram.org` redirect → `UNVERIFIED` / `http …`.
9. Invite and folder behavior unchanged.
10. `summarize()` counts `OK`, `BROKEN`, `UNVERIFIED`, rechecked and rechecked-failures.
11. One Contact followed by View inside the same first pass retries and ends `OK`
    (proves one page is not a verdict even before the batch recheck).
12. `--url` without `--out` is rejected by the argument parser.

Existing tests get two additions:

- `tests/verify-channels.test.mjs`: an `UNVERIFIED` row produces a warning, not an error;
  an unknown status produces an error.
- `tests/batch-list.test.mjs`: the evidence doc names `UNVERIFIED` / `unverified-contact`,
  and the classification manual names `t.me/s/`.

## Docs touched

- `README.md` — file table: `check-channels-core.mjs`; `channels_check.json` row names the
  three statuses.
- `evidence/README.md` — status/reason vocabulary, `contact_check` and `recheck` fields,
  the 2026-12-13 false-positive note, refreshed counts and date after the final batch.
- `docs/manuals/channel-classification.ru.md` — the dead-link rule, `UNVERIFIED`, the
  `--url --out` requirement, and the fact that `UNVERIFIED` is ignored by the classifier.
- `docs/manuals/channel-review.ru.md` — the BL-8 guard paragraph now describes automatic
  confirmation; a human still opens the link before dropping a pre-existing channel.
- `docs/comprehension-log.md` — already updated in this session with «страница канала» /
  «лента последних постов».
- `BACKLOG.md` → `docs/DONE.md` — BL-8 moved with its result and acceptance criteria.

## What is left to the builder

- Trim the fixture HTML to the markers above; keep them small and readable.
- Choose the exact recheck gap (default 5 s) and confirm it in the tests as injected
  values, not wall-clock waits.
- Word the summary lines; if the wording changes, update `evidence/README.md` and the
  batch-list contract test in the same commit.
- Optional, time-boxed: try once to reproduce the transient Contact state with a higher
  concurrency; record the result in `evidence/README.md`. If it does not reproduce, say so
  and rely on the fixtures. It does not block the feature.

## Acceptance mapping (BL-8)

| BL-8 acceptance criterion | Where it is met |
|---|---|
| One generic Contact page is not enough; a second signal or delayed recheck decides | Task 2 tests 3–6, 11 |
| Tests cover View, transient Contact and a missing username | Task 1–2 fixtures and tests |
| A full batch reports rechecked failures separately | Task 2 `summarize()` + Task 3 CLI summary |
| Manuals say what to do | Task 5 |
| Status/reason vocabulary changes update README, evidence README and contract tests | Task 4–5 |
