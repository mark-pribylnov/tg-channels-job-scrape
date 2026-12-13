# Post-level job filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to
> implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Label every scraped post as job or not job, deterministically, and expose an
opt-in jobs-first view without losing a single post.

**Architecture:** A standalone rule module `scripts/job-filter.mjs` scores post text,
links and hints. `start.mjs` always decorates posts with the verdict; `buildMarkdown`
renders the verdict only when `--job-flags` or `--jobs-only` is passed. The jobs view
splits the same file into «Вакансии» and «Остальные посты» sections. A labeled sample
and an evaluation script produce the precision/recall evidence.

**Tech Stack:** Node.js ESM, `node:test`, no new dependency.

**Spec:** `docs/superpowers/specs/2026-12-13-post-job-filter-design.md`

**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\post-job-filter`
**Branch:** `feature/post-job-filter`

## Status and Decisions

| Decision | Status | Gate / owner |
|---|---|---|
| Default `.md` and console output stay unchanged | confirmed | — |
| `--job-flags` adds flags only; `--jobs-only` adds sections | confirmed | — |
| All posts stay in the file in both modes | confirmed | — |
| Threshold 5 plus a strong signal; precision first | confirmed | — |
| Labeled sample: 166 posts from the four marked channels | confirmed | — |

## Global Constraints

- Never remove or rewrite post text.
- Same dump in → same flags out; no clock, network or randomness in the classifier.
- One rule set: `scripts/job-filter.mjs` plus `docs/manuals/job-filter.md`.
- Vetoes, not point penalties: `candidate_resume` and `policy_news` always; `case_study`
  and `service_ad` only when the post is not a concrete vacancy. `ищу работу` and
  «Ищу в команду разработчика» are different things.
- No new dependency.
- `README.md`, `usage()` and the usage/README contract tests change in the same commit.
- BL-4 moves from `BACKLOG.md` to `docs/DONE.md` when acceptance is met.

## Review Focus

- A service ad that mentions vacancies, resumes and applications must stay `other`, even
  with a role-shaped headline, salary and «удалёнка».
- A candidate resume («ищу работу», «ищу компанию») must stay `other`, even with salary
  expectations and a reply contact.
- «Ищу в команду backend-разработчика» must stay a job post, not a candidate resume.
- A digest of vacancies is a job post; an advice/news digest is not.
- A long case study with «вакансии», «отклики», «резюме» must stay `other`.
- `--jobs-only` must keep every non-job card in the second section.
- Default output must stay byte-compatible for existing runs.

## Tasks

### Task 1: Classifier module

**Files:**
- Create: `scripts/job-filter.mjs`
- Create: `tests/job-filter.test.mjs`

**Interfaces:**
- Produces: `classifyPost({ text, links?, hints? }) -> { isJob: boolean, score: number, signals: string[] }`
- Produces: `jobCounts(posts) -> { jobs: number, other: number }`
- Produces: `JOB_RULES` with `threshold` and `weights` for tests and docs.

- [ ] **Step 1: Write the failing tests**

Cover: single vacancy, digest, service ad, candidate resume, case study, news article,
course ad, empty/media-only post, determinism, and stable sorted signals.

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/job-filter.test.mjs`
Expected: `Cannot find module .../scripts/job-filter.mjs`.

- [ ] **Step 3: Implement the rule module**

Fixed weights and regexes; `isJob = score >= 5 && strong.length > 0`.

- [ ] **Step 4: Run and verify it passes**

Run: `node --test tests/job-filter.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/job-filter.mjs tests/job-filter.test.mjs
git commit -m "feat: add deterministic post-level job filter"
```

### Task 2: Labeled sample and measured evidence

**Files:**
- Create: `evidence/job-posts-labeled.json`
- Create: `scripts/evaluate-job-filter.mjs`
- Create: `evidence/job-filter-evaluation.md`
- Modify: `evidence/README.md`

**Interfaces:**
- Consumes: `classifyPost`, `jobCounts` from Task 1.
- Produces: `node scripts/evaluate-job-filter.mjs [--json]` printing precision, recall,
  confusion matrix and mismatches.

- [ ] **Step 1: Write the failing test**

Add to `tests/job-filter.test.mjs`: the stored sample has 166 entries, both labels, and
the evaluation script prints precision/recall for it.

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/job-filter.test.mjs`
Expected: missing evidence file or script.

- [ ] **Step 3: Generate the sample from the collected dump**

Store 166 hand-labeled posts (52 `careerspace`, 40 `habr_career`, 34 `devjobs`,
40 `DevZoneGD`), each with channel/id/url/iso/text/label.

- [ ] **Step 4: Implement the evaluator and run it**

Run: `node scripts/evaluate-job-filter.mjs`
Expected: precision/recall printed; record the numbers and date in
`evidence/job-filter-evaluation.md`.

- [ ] **Step 5: Commit**

```bash
git add evidence/job-posts-labeled.json scripts/evaluate-job-filter.mjs evidence/job-filter-evaluation.md evidence/README.md tests/job-filter.test.mjs
git commit -m "test: measure the job filter on a labeled sample"
```

### Task 3: CLI flags and Markdown output

**Files:**
- Modify: `start.mjs` (`parseArgs`, `decorate`, `buildMarkdown`, `writeOutputs`,
  `runBatch`, `runSingle`, `usage`)
- Modify: `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: `classifyPost`, `jobCounts`.
- Produces: `parseArgs` fields `jobFlags`, `jobsOnly`.
- Produces: `buildMarkdown({ ..., jobFlags, jobsOnly })`.

- [ ] **Step 1: Write the failing tests**

Cover: `parseArgs` accepts both flags; default Markdown has no `is_job`; `--job-flags`
adds the three lines; `--jobs-only` has both sections, all posts and a summary; batch
prints the per-channel summary.

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/batch-list.test.mjs`
Expected: failing flag/render assertions.

- [ ] **Step 3: Implement the flags and rendering**

Keep default rendering identical. `--jobs-only` implies flags; split into `## Вакансии`
and `## Остальные посты`, cards at `###`. Print summaries only when a flag is used.

- [ ] **Step 4: Run and verify it passes**

Run: `node --test tests/batch-list.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add start.mjs tests/batch-list.test.mjs
git commit -m "feat: add opt-in job flags and jobs-first view"
```

### Task 4: Docs, backlog move and final verification

**Files:**
- Modify: `README.md`
- Create: `docs/manuals/job-filter.md`
- Modify: `usage()` in `start.mjs`
- Modify: `BACKLOG.md`, `docs/DONE.md`
- Modify: `evidence/README.md`

- [ ] **Step 1: Write the docs contract test**

Assert README and `usage()` document `--job-flags`, `--jobs-only`, `is_job`, the summary
and the fact that no post is lost.

- [ ] **Step 2: Run and verify it fails**

Run: `node --test tests/batch-list.test.mjs`
Expected: missing documentation assertions.

- [ ] **Step 3: Write the docs and move BL-4 to DONE**

Document the rule set, threshold, examples, limits and the evidence refresh command.
Move the whole BL-4 item to `docs/DONE.md` with the measured result.

- [ ] **Step 4: Run the full checks**

Run: `npm test`
Expected: all tests pass.

Run: `npm run verify`
Expected: `verify: OK`.

- [ ] **Step 5: Commit**

```bash
git add README.md docs/manuals/job-filter.md start.mjs BACKLOG.md docs/DONE.md evidence/README.md
git commit -m "docs: document the post-level job filter"
```

## Handoff

- **Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\post-job-filter`
- **Branch:** `feature/post-job-filter`, based on `f6410ea`.
- **Start with:** Task 1. Merge current `main` first if it moved.
- **Commands:** `node --test tests/job-filter.test.mjs`;
  `node --test "tests/*.test.mjs"`; `npm run verify`;
  `node scripts/evaluate-job-filter.mjs`.
- **Expected output:** 166 labeled posts; precision/recall in
  `evidence/job-filter-evaluation.md`; all tests green; `verify: OK`.
- **Open gates:** none.
- **Files touched:** `scripts/job-filter.mjs`, `scripts/evaluate-job-filter.mjs`,
  `start.mjs`, `tests/job-filter.test.mjs`, `tests/batch-list.test.mjs`,
  `evidence/job-posts-labeled.json`, `evidence/job-filter-evaluation.md`,
  `evidence/README.md`, `README.md`, `docs/manuals/job-filter.md`, `BACKLOG.md`,
  `docs/DONE.md`.
