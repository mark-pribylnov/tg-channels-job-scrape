# Channel keep/drop review

**Audience:** maintainers and agents running a channel review. Follow the procedure as
written; if it and the repository disagree, fix this manual in the same change.

This document is the standing procedure for deciding whether a channel stays in
`channels.json` at all. It complements `channel-classification.en.md`, which explains how a
channel is assigned a role, and `docs/DONE.md` §BL-1, which records the original review that
produced the current list. The automatic freshness check also surfaces proposals here; see
"Automatic freshness check" below.

`start.mjs` never reads this procedure; it only reads `channels.json`.

## When to review

Run this review whenever channels enter the list or the automatic check asks for a decision:

- a new source page or batch was imported;
- a refresh added new channels;
- a live check or audit flags a channel as dead, empty or non-job;
- a channel's role was assigned by a heuristic and never checked against its posts;
- the pre-run card or end banner lists a channel proposal or soft `UNVERIFIED` row;
- `CHANNELS-TO-CHECK.md` exists and lists a channel waiting for a verdict.

## The rule

- **Keep** a channel that publishes job posts (vacancies).
- **Keep** a channel that mixes vacancies with anything else — news, community, advice,
  courses, digests. Mixed is fine as long as vacancies are a real, recurring part.
- **Drop** a channel that never posts jobs: pure media, education, libraries, chats
  without vacancies, services, redirects, dead links.

`type` and `role` in `evidence/channels-by-role.json` are heuristics from the preview,
not ground truth. Filtering on `type` alone drops real job channels: `javascript_jobs`
is typed `community`, `qa_automation` `community`, `hcareers_jobs` `service`,
`tractor_job` `redirect`. **Every candidate must be confirmed by reading recent posts.**

## Automatic freshness check

Per-channel health lives in the optional `health` map inside each role group of
`channels.json`; it is not a separate evidence file. `channels` stays an array of URL
strings. Every field in `health` is optional; a channel with no entry is due for a check.
`npm run verify` validates that every key is a live channel, that dates are `YYYY-MM-DD`,
that `failures[].at` is a UTC timestamp and `failures` has at most two entries, and that
`proposedAt` only exists on an entry with two strikes. It never requires `health`.

### The automatic rotation

- An entry is due when it has no `checkedAt`, or `checkedAt` is at least 30 days old (the
  30-day TTL). A channel checked today costs no request on the next routine run.
- One run checks at most 15 due entries (`--limit N`; `--force` checks every live entry
  and overrides both the 30-day rule and the "already proposed" suppression).
- `start.mjs` runs the check through the pre-run gate before scraping; when nothing is
  due the checker makes zero requests. A manual run is
  `node scripts/check-channels-health.mjs`.
- `CHANNELS-TO-CHECK.md` is the local, git-ignored report. It is rewritten only when a
  check ran; a later gate run with nothing due leaves it untouched.
- The check uses the same fetch and retry rules as `check-channels.mjs` and does not write
  the `evidence/channels_check.json` snapshot.

### What a strike is

- `OK` sets `checkedAt` to today and clears `failures` and `proposedAt`.
- `UNVERIFIED` sets `checkedAt` only: it is a soft signal in the report and never adds a
  strike.
- `BROKEN` after the recheck sets `checkedAt` and appends one strike `{ at, reason }`,
  where `at` is a full UTC timestamp. A second strike is added only when the existing one
  is already at least 24 h old, so two close-together failures can never become a
  proposal. There are at most two strikes.
- A channel needs two hard failures at least 24 h apart to produce a proposal.

### The BL-8 guard

A generic `Telegram: Contact @…` page does not prove a channel is dead. The checker
rechecks every `BROKEN` and `UNVERIFIED` row before recording anything; a `BROKEN` row
that the recheck flips to `OK` clears its strikes. `UNVERIFIED` means Telegram gave no
clear answer: it is a soft signal, never a strike and never a drop candidate. A person
still opens the link before approving any drop of a pre-existing channel (BL-8).

### The proposal

When an entry has two strikes at least 24 h apart and no `proposedAt`, the next check
stamps `proposedAt = today` and lists the channel in `CHANNELS-TO-CHECK.md` with the URL,
role, reason and both strike timestamps. A proposed entry is not checked again until a
human decides; `--force` overrides both suppression rules. The checker never removes a
channel and never calls the verdict command.

### The human verdict

- `node scripts/mark-channel.mjs <url> --keep` clears `failures` and `proposedAt` and
  stamps `checkedAt = today`.
- `node scripts/mark-channel.mjs <url> --drop --reason "…"` requires a non-empty reason.
  It removes the URL from `channels`, `sources` and `health`, appends
  `{ url, kind: "dead", reason, removedAt }` to `evidence/removed-channels.json`, updates
  `updatedAt`, and prints the next pipeline and verify commands. Nothing is written when
  the reason is empty or the URL is unknown; an already-removed URL is refused too.
- This command is the only way a channel leaves `channels.json`. Any real drop still needs
  the user's explicit yes.

### Commands

```powershell
node scripts/check-channels-health.mjs
node scripts/check-channels-health.mjs --limit 5
node scripts/check-channels-health.mjs --force
node scripts/mark-channel.mjs https://t.me/example --keep
node scripts/mark-channel.mjs https://t.me/example --drop --reason "username does not exist"
node start.mjs --list channels.json --no-service-check
```

`--no-service-check` disables both the service and the channel checks. The checker accepts
`--groups`, `--report`, `--limit`, `--force`, `--concurrency` and `--delay`.

## Evidence to read

| Source | What it gives you |
|---|---|
| `t.me/s/<handle>` | The public preview: title, description, subscriber count, last ~20 posts. |
| `.cache/channels-raw.json` | Cached previews; `messages` holds the last 20 posts, git-ignored. |
| `evidence/channels-by-role.json` | `role`, `type`, `confidence`, quoted `evidence`, `sources` per channel. |
| `channels.json` | Actual membership, per-channel `sources` provenance and `health`. |
| `evidence/channels_check.json` | Last live link check: `OK` / `BROKEN` / `UNVERIFIED` and the reason. |
| `CHANNELS-TO-CHECK.md` | Local decision list: proposals and soft `UNVERIFIED` rows. |

Read the last several posts, not one. A job board can have a week of ads, and a media
channel can quote a vacancy once. A channel behind an invite link is read from your
account through an MTProto session — signing in to Telegram as a regular user rather
than anonymously viewing the web preview (BL-2 is done; see `local-setup.en.md` for the
session); without a configured session only the invitation preview is available.

## Procedure

1. **Handle automatic proposals first.** If `CHANNELS-TO-CHECK.md` lists a channel with
   two strikes, open the link, read the posts, and record the verdict with
   `node scripts/mark-channel.mjs <url> --keep` or `--drop --reason "…"` (see "The human
   verdict"). A soft `UNVERIFIED` row is rechecked by hand; it is never a drop candidate.
2. **Refresh the facts.** Run the normal pipeline from `channel-classification.en.md`:
   `fetch-channel-previews.mjs`, `check-channels.mjs`, `classify-channels.mjs`,
   `audit-channels.mjs`. Do not review against stale previews.
3. **Build the candidate list.** For a whole-list pass run
   `node scripts/generate-drop-list.mjs`: it treats `type` outside `{vacancies, mixed}` as
   a candidate and writes the git-ignored `evidence/channels-drop-candidates.md` and
   `.json`. For a small import, review the new channels directly.
4. **Read and decide.** For each candidate record:
   - the verdict: `keep (jobs)`, `keep (mixed)` or `drop (no jobs)`;
   - a one-sentence concrete reason;
   - the evidence: a sample post (date + short quote) for every drop and for borderline
     keeps.
5. **Human review gate — required.** Present the full proposed drop list to the user:
   handle, `type`, `role`, reason, sample post. Wait for explicit approval. Nothing is
   removed before that. A vetoed channel stays and the veto is recorded.
   A batch `BROKEN` / `username does not exist` can be a false positive: Telegram
   intermittently serves the generic `Telegram: Contact @…` page to a busy checker while
   the channel itself is fine. The checker confirms such a page against the public preview
   `t.me/s/<handle>` and rechecks every `BROKEN` and `UNVERIFIED` row at the end of the
   batch, so only a confirmed `BROKEN` is proposed. A person still opens the link and asks
   the user before a pre-existing channel is dropped (BL-8). `UNVERIFIED` means Telegram
   gave no clear answer: recheck it by hand; it is never a drop candidate.
6. **Record the verdicts.**
   - Kept despite a non-job `type` → `evidence/kept-channels.json`
     (`url`, `type`, `verdict: "keep"`, `reason`, `reviewedAt`).
   - Dropped → `node scripts/mark-channel.mjs <url> --drop --reason "…"` writes
     `evidence/removed-channels.json` (`url`, `kind: "dead"`, `reason`, `removedAt`).
     The file is the denylist: the extractor skips those URLs and strips them from
     `channels.json`. Keep it append-only; never prune it automatically.
   - Mixed channels that need post-level filtering → add them to the «Каналы, которым нужен фильтр» list in `docs/manuals/job-filter.md`.
7. **Rebuild and verify.** Re-run the pipeline in step 2, confirm the SHA-256 in
   `evidence/channels-audit.md` matches `evidence/channels-by-role.json`, then run
   `npm run verify` and `npm test`.
8. **Report.** Give counts before and after (`links`, `removed`, `kept`), and list every
   decision with its reason. No silent removals.

## Verdict vocabulary

| Verdict | Meaning | Where it goes |
|---|---|---|
| `keep (jobs)` | The channel's main content is vacancies. | `channels.json` only |
| `keep (mixed)` | Vacancies are a recurring part of a broader channel. | `channels.json`; note in BL-4 if filtering is needed |
| `keep` with a non-job `type` | Kept after reading posts, so the type heuristic was wrong. | `evidence/kept-channels.json` |
| `drop (no jobs)` | Confirmed: no vacancy posts. | `evidence/removed-channels.json` |
| `drop (dead/folder/redirect/empty)` | Mechanically unusable link. | `evidence/removed-channels.json` |

## Adding a new source

New channels normally arrive through `scripts/extract-telegram-links.mjs`:

1. Put the page URL in `scripts/sources.txt` (one per line) or pass it as an argument.
   If the page writes channels as bare `@handle` text instead of `t.me` links, add it to
   `scripts/sources-at-mentions.txt` and run the extractor with `--at-mentions`.
   The extractor opens pages in a real browser; headed mode is the default because some
   sites serve an anti-bot page to headless clients.
2. The extractor records that URL as a `source` for every channel it finds. Channels
   already in the list only gain the source; new ones go to `role: unclassified`.
3. A channel is removed only when it loses its **last** source. Sources are never
   guessed: every channel must keep the page it actually came from.
4. Run the pipeline, classify, and review the new channels with this procedure.
5. If the source is a tag/catalogue page, check whether it lists both channels and chats
   (for example tgstat's «каналов и чатов» counter). This list (`channels.json`) holds
   channels only: chats do not belong here. A channel without a public `@username` is read
   only through an invite link (BL-2); otherwise `start.mjs` cannot see it.
6. When the batch needs owner review, write a Markdown file (for example
   `evidence/channel-coverage-check.md`) with one block per channel: clickable link to the
   channel, role, source with a clickable link where a page exists (or the exact Telegram
   search query when there is no page), short description, date of the last post, and the
   recommendation `Оставить в channels.json: да/нет`. Do not use subscriber count or a
   «large» flag: only topic fit and that the channel is alive matter. Set the recommendation
   by the rules below, not «да» by default, and put the reason for «нет» on the same line.

### How to set the recommendation «да» or «нет»

Set **нет** when:

- the channel is not about IT and technology: copywriters, editors and scriptwriters; media,
  news and video production; creative industries; SMM, targeting, traffic arbitrage and CPA;
  sales (even of IT products); general job feeds and «job search» without an IT focus;
  internships, volunteering and career centres unless the channel is IT-specific;
- it is a service, platform or career service with no vacancies in the channel itself;
- vacancies are rare or few and the main content is news, advice, team stories, corporate
  life or events;
- the vacancy profile is unclear or the channel does not fit the project's roles.

Set **да** when the channel is about IT/technology/IT products, fits a project role, is alive,
and vacancies are a regular noticeable part. If vacancies come with news or articles but the
channel is tech-focused and vacancies are regular, set «да» and add the line
`Нужен фильтр: отделять вакансии от новостей: да`, and add the channel to the «Каналы, которым
нужен фильтр» list in `docs/manuals/job-filter.md`. If vacancies are drowned by news, that is
«нет». Subscriber count does not affect the recommendation.

On 2026-12-13 `https://tgstat.ru/tag/it-vacancies` showed 111 «каналов и чатов»:
99 channel cards (98 with a username, 1 without) and 12 chats. The extractor found the
98 usernames, skipped the 2 denylisted education channels, and imported the remaining 96;
the chat tab and the username-less card were ignored. Those counts are an example, not a
promise.

## Worked examples

- `@careerspace` — about half job posts, half career content → **keep (mixed)**, tracked
  in BL-4.
- `@hcareers_jobs` — typed `service`, but posts vacancy digests → **keep**, recorded in
  `kept-channels.json`; the posts' inner links are BL-6.
- `@exploitex` — media about internet culture, never vacancies → **drop**; it is in
  `removed-channels.json`.
- An interview-prep channel with CSS tips and no vacancies → **drop (education)** even if
  it sits on a jobs tag page.

## Common mistakes

| Mistake | Why it is wrong |
|---|---|
| Dropping on `type` alone | The type is a preview heuristic; it misses community/service job channels. |
| Dropping without reading posts | The rule is about what the channel publishes, not its description. |
| Removing without the human gate | BL-1 requires explicit approval for every drop. |
| Dropping on a batch `BROKEN` without a human check | The checker already confirms Contact against `t.me/s/<handle>` and rechecks every suspect, so a `BROKEN` row has a second signal; a person still opens the link and approves a pre-existing drop. `UNVERIFIED` is not a verdict — recheck it by hand (BL-8). |
| Deleting the `removed-channels.json` entry later | The denylist is the only thing stopping a re-scan from re-adding the channel. |
| Recording a `keep` only in the git-ignored review file | The review artifact is deleted after closure; use `kept-channels.json`. |
| Editing the preview cache by hand | It is regenerated; fix the source list or the classifier instead. |
