# Backlog

## BL-1 — SORT THE CHANNELS: keep only channels that actually post jobs

**Status:** open
**Added:** 2026-12-12
**Motivation:** `channels.json` contains channels that never post vacancies. They got in because the
harvest took every `t.me` link from a source page wholesale, and nothing later checked what the
channel actually publishes. Example: `@exploitex` arrived from the dzen.ru block
(`evidence/channel-sources.json`, source `https://dzen.ru/a/ZkXR9QGMjw6UQzzl`) and is a media
channel about internet culture — it has never been a jobs channel.

### Rule

- **Keep** a channel if it publishes job posts (vacancies).
- **Keep** a channel that publishes `jobs + news` / `jobs + community` / `jobs + anything else` — mixed
  content is fine as long as vacancies are a real, recurring part of it.
- **Drop** a channel that never posts jobs: pure media, education, libraries, chats-without-vacancies,
  services, redirects, dead channels.

### Not a valid criterion on its own

`evidence/channels-by-role.json` already carries `type` and `role`, but the type is a heuristic from
the channel preview, not ground truth. Filtering on `type` alone would drop real job channels —
e.g. `javascript_jobs` is typed `community`, `qa_automation` `community`, `hcareers_jobs` `service`,
`tractor_job` `redirect`. Every candidate must be confirmed by reading recent posts.

### Scope

- `type` breakdown in the audit: 297 `vacancies`, 12 `mixed`, 175 non-job candidates
  (38 `media`, 49 `education`, 33 `community`, 12 `service`, 5 `redirect`, 3 `inactive`, 2 `folder`,
  2 `unknown`, 31 `dead`).
- Non-job candidates are listed in `evidence/channels-by-role.json` (`type` field) and summarized in
  `evidence/channels-audit.md`.

### Plan

1. Generate the candidate drop list from `evidence/channels-by-role.json`
   (`type` not in `{vacancies, mixed}`).
2. For each candidate, read the channel preview / recent posts and record the verdict:
   `keep (jobs)` / `keep (mixed)` / `drop (no jobs)`. Store the evidence next to the verdict.
3. Add the dropping step to the channel-list build so the output contains only job channels.
4. Produce `evidence/channels-job-filter.md`: dropped handle, type, role, reason, sample post.
5. Re-check borderline cases where `type` looks wrong but posts include vacancies.

### Acceptance criteria

- `channels.json` (and any generated list) contains only channels that publish vacancies, or
  vacancies mixed with other content.
- Every dropped channel has a written reason and evidence (no silent removals).
- Mixed channels (`jobs + news`) are preserved.
- Counts before/after are reported.
- If CLI behavior, output format, or limits change: update `README.md`, `usage()` in `start.mjs`, and
  the usage/README contract tests in `tests/batch-list.test.mjs` in the same change (see `AGENTS.md`).

### Related

- Root cause: source harvest is indiscriminate — see the dzen block at
  `evidence/channel-sources.json:300`, which contributes 144 links of mixed quality, including
  `@exploitex`, `@dataleak`, `@techrocks`, `@cisoclub`, `@nuancesprog`, `@itlenta`.
  Consider tightening source parsing (article body only) so bad links never enter the pipeline.
