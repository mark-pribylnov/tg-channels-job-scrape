# Post-level job filter for mixed channels

Date: 2026-12-13
Status: approved (the user asked to implement BL-4; the backlog item is the approved spec)

## Intent and why

Channel-level `type` is too coarse for channels such as `@careerspace`, `@habr_career`,
`@devjobs` and `@DevZoneGD`: they publish job posts next to advice, news and case studies.
BL-1 keeps the channels, so the scraper saves every post and half of the result is noise.
The user needs the vacancies, not a mixed feed with a job post somewhere inside.

The classifier labels each post as job or not job. It does not delete, rewrite or shorten
the post: the full text stays the source of truth.

## Decisions and gates

| Decision | Status | Gate / owner |
|---|---|---|
| Classify every post, never drop text | confirmed | BL-4 acceptance criteria |
| Default output stays backward-compatible | confirmed | BL-4 plan step 5 |
| Flags and the jobs view are opt-in: `--job-flags`, `--jobs-only` | confirmed | user asked for an opt-in view |
| `--jobs-only` keeps all posts: jobs first, other posts in a second section | confirmed | "no text is lost, only the flag/section changes" |
| One deterministic rule set in `scripts/job-filter.mjs` | confirmed | acceptance: rules in one documented place |
| High precision over recall; threshold 5 + a strong signal | confirmed | "false positives are worse than misses" |
| Dangerous genres are vetoes, not just point penalties | confirmed | review found resume+salary and ad+format false positives |
| Labeled sample stored in `evidence/`, metrics in `evidence/` | confirmed | acceptance criteria |
| No channel drops and no `channels.json` change | confirmed | BL-4 says do not drop the channel |

No open gates. The human partner approved the work by asking to implement BL-4.

## Rule set

One module, `scripts/job-filter.mjs`, owns the rules:

- Fixed numeric weights, no randomness, no clock, no network: same post in, same verdict out.
- A post is a job when `score >= 5` **and** at least one strong signal matched **and** no
  veto signal matched.
- Strong signals: `vacancy_word`, `hiring`, `role_line`, `apply`, `apply_link`,
  `job_hashtag`, `title_label`. A salary alone, a requirements block alone, or a link alone
  is not enough.
- Positive signals: explicit vacancy/hiring words, salary/currency, requirements and
  responsibilities blocks, work format/employment, apply link, company label, job hashtag,
  digest wording, contacts.
- Negative signals: service advertising («карьерная поддержка», «подберём вакансии»,
  «откликнемся за вас», discounts), candidate resumes («ищу работу», «ищу компанию»),
  case studies and first-person past-tense stories, news/research/articles, course ads,
  community giveaways.
- Vetoes, not point penalties: `candidate_resume` and `policy_news` always; `case_study`
  and `service_ad` when the post is not a concrete vacancy. A resume with salary
  expectations or a service ad with «удалёнка» must not cross the threshold on those words
  alone. `service_ad` is softened to −1 only for a concrete vacancy (`apply_link`,
  `job_hashtag`, or `title_label` + `salary` + `requirements`) that also has hiring +
  salary + format. A real vacancy that mentions a case or carries an ad footer still wins.
- `ищу` is a hiring word only in job phrasing. Candidate phrasing (`ищу работу/компанию/
  проекты/команду`) is a veto, while «Ищу в команду разработчика» stays a job post.
- A digest of vacancies is a job post: the digest wording is a positive signal, and the
  vacancy words/apply links carry it. Advice and news digests are not.
- The verdict is `{ isJob, score, signals }`; `signals` are stable ids, sorted by weight
  then alphabetically, so the output can be re-checked and diffed.

The threshold, weights and signal ids live in the module and in
`docs/manuals/job-filter.md`; changing one without the other is a docs bug.

## Output contract

Default (`node start.mjs careerspace`) is unchanged: the same `.md`, no extra lines.

`--job-flags` keeps one file and one card order; each card gains three frontmatter lines:

```md
- is_job: да
- job_score: 8
- сигналы: hiring, requirements, format
```

`--jobs-only` implies `--job-flags` and writes the same file with two sections:

```md
## Вакансии (42)

### 1. … (job cards)

## Остальные посты (58)

### 43. … (non-job cards)
```

Both sections are in the same file; every post is still saved in full. Cards use `###`
inside the sections so the section headings stay readable. The header says
`# Вакансии: 42 из 100`.

With either flag, the run prints a summary:

- single channel: `Вакансии: 42, остальные: 58 (из 100).`
- batch, per channel: `  @careerspace — вакансии: 42, остальные: 58.`

Without a flag the summary is not printed, so existing console output is unchanged.

`--jobs-only` and `--job-flags` work in both single-channel and `--list`/`--all` runs.
They do not change `--days`, `--since`, `--role`, `--out`, `--fresh`, checkpoints, or the
existing file naming. A channel folder still appears when a channel has more than one
result file.

## Evidence

`evidence/job-posts-labeled.json` stores 166 real posts from the four marked channels, each
with `channel`, `id`, `url`, `iso`, `text`, and a hand-assigned `label` (`job` / `other`).
`scripts/evaluate-job-filter.mjs` runs the classifier over that file and prints precision,
recall, the confusion matrix and every mismatch. The measured numbers and the date are
written to `evidence/job-filter-evaluation.md`.

The sample is a snapshot: Telegram changes, so the metrics are dated evidence, not a
permanent guarantee.

## Non-goals

- No channel reclassification and no `channels.json` edit.
- No deletion or rewriting of post text.
- No link following (BL-6) and no service directory (BL-7).
- No ML model, network call or per-channel tuning.

## Docs and tests in the same change

- `README.md`: a new section for the two flags, the card lines, the summary and the limits.
- `usage()` in `start.mjs`: the same flags and examples.
- `tests/job-filter.test.mjs`: rule cases, determinism, explainable signals.
- `tests/batch-list.test.mjs`: usage/README contract tests and Markdown rendering.
- `docs/manuals/job-filter.md`: the rule set, threshold, evaluation command and how to
  refresh the evidence.
- `evidence/README.md`: what the sample and the evaluation prove.
- `BACKLOG.md` → `docs/DONE.md`: move BL-4 with its result and acceptance criteria.
