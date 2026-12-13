Русская версия (основная): [channel-review.md](channel-review.md)

# Channel keep/drop review

**Audience:** maintainers and agents running a channel review. Follow the procedure as
written; if it and the repository disagree, fix this manual in the same change.

This document is the standing procedure for deciding whether a channel stays in
`channels.json` at all. It complements `channel-classification.md`, which explains how a
channel is assigned a role, and `docs/DONE.md` §BL-1, which records the original review that
produced the current list.

Run this review whenever channels enter the list:

- a new source page or batch was imported;
- a refresh added new channels;
- a live check or audit flags a channel as dead, empty or non-job;
- a channel's role was assigned by a heuristic and never checked against its posts.

`start.mjs` never reads this procedure; it only reads `channels.json`.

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

## Evidence to read

| Source | What it gives you |
|---|---|
| `t.me/s/<handle>` | The public preview: title, description, subscriber count, last ~20 posts. |
| `.cache/channels-raw.json` | Cached previews; `messages` holds the last 20 posts, git-ignored. |
| `evidence/channels-by-role.json` | `role`, `type`, `confidence`, quoted `evidence`, `sources` per channel. |
| `channels.json` | Actual membership and per-channel `sources` provenance. |
| `evidence/channels_check.json` | Last live link check: `OK` / `BROKEN` / `UNVERIFIED` and the reason. |

Read the last several posts, not one. A job board can have a week of ads, and a media
channel can quote a vacancy once. A channel behind an invite link is read from your
account through an MTProto session — signing in to Telegram as a regular user rather
than anonymously viewing the web preview (BL-2 is done; see `local-setup.md` for the
session); without a configured session only the invitation preview is available.

## Procedure

1. **Refresh the facts.** Run the normal pipeline from `channel-classification.md`:
   `fetch-channel-previews.mjs`, `check-channels.mjs`, `classify-channels.mjs`,
   `audit-channels.mjs`. Do not review against stale previews.
2. **Build the candidate list.** For a whole-list pass run
   `node scripts/generate-drop-list.mjs`: it treats `type` outside `{vacancies, mixed}` as
   a candidate and writes the git-ignored `evidence/channels-drop-candidates.md` and
   `.json`. For a small import, review the new channels directly.
3. **Read and decide.** For each candidate record:
   - the verdict: `keep (jobs)`, `keep (mixed)` or `drop (no jobs)`;
   - a one-sentence concrete reason;
   - the evidence: a sample post (date + short quote) for every drop and for borderline
     keeps.
4. **Human review gate — required.** Present the full proposed drop list to the user:
   handle, `type`, `role`, reason, sample post. Wait for explicit approval. Nothing is
   removed before that. A vetoed channel stays and the veto is recorded.
   A batch `BROKEN` / `username does not exist` can be a false positive: Telegram
   intermittently serves the generic `Telegram: Contact @…` page to a busy checker while
   the channel itself is fine. The checker confirms such a page against the public preview
   `t.me/s/<handle>` and rechecks every `BROKEN` and `UNVERIFIED` row at the end of the
   batch, so only a confirmed `BROKEN` is proposed. A person still opens the link and asks
   the user before a pre-existing channel is dropped (BL-8). `UNVERIFIED` means Telegram
   gave no clear answer: recheck it by hand; it is never a drop candidate.
5. **Record the verdicts.**
   - Kept despite a non-job `type` → `evidence/kept-channels.json`
     (`url`, `type`, `verdict: "keep"`, `reason`, `reviewedAt`).
   - Dropped → `evidence/removed-channels.json`
     (`url`, `kind`, `reason`, `removedAt`, optional `replacedBy`).
     The file is the denylist: the extractor skips those URLs and strips them from
     `channels.json`. Keep it append-only; never prune it automatically.
   - Mixed channels that need post-level filtering → mark them in `BACKLOG.md` (BL-4).
6. **Rebuild and verify.** Re-run the pipeline in step 1, confirm the SHA-256 in
   `evidence/channels-audit.md` matches `evidence/channels-by-role.json`, then run
   `npm run verify` and `npm test`.
7. **Report.** Give counts before and after (`links`, `removed`, `kept`), and list every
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
