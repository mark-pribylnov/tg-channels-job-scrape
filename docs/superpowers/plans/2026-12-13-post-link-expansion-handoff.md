# Handoff prompt: BL-6 post link expansion

Paste this whole block into a new session.

```text
Implement BL-6 (follow external links inside digest posts) in this worktree:

  C:\Users\marug\.local\share\opencode\worktree\9ed0e2\post-link-expansion
  branch feature/post-link-expansion (based on main at f6410ea)

Read first, in this order:
1. AGENTS.md
2. docs/superpowers/specs/2026-12-13-post-link-expansion-design.md
3. docs/superpowers/plans/2026-12-13-post-link-expansion.md
4. BACKLOG.md item BL-6

The plan is approved. Execute it task by task with the executing-plans skill.
Do not redesign it and do not work in the main checkout or in another worktree:
post-cv-here and post-job-filter belong to other sessions.

Already done in this worktree (commit 1d61987):
- the approved design spec
- the implementation plan with five tasks
- three real HTML fixtures in tests/fixtures/: hcareers_jobs.html (posts 2761
  and 2762), hcareers-job.html, hh-vacancy.html
- nothing else is implemented; working tree is clean

Start with Task 1. Run `npm ci` before the first full test run (node_modules is
not present in this worktree).

Commands and expected output:
- node --test tests/post-links.test.mjs        -> PASS per task
- node --test "tests/*.test.mjs"               -> PASS, zero failures
- npm run verify                               -> verify: OK
- node start.mjs --help                        -> mentions --links, --links-fresh,
                                                  .cache/post-links, 20 000 chars
- node start.mjs hcareers_jobs 1 --links --out results
  -> one card with a «Ссылки-вакансии» section; h.careers/job/... pages are
     fetched, h.careers/search and h.careers/jobs are skipped; second run
     reports cache hits and downloads nothing

Human approval: none. All design decisions are confirmed in the spec.

Finish when:
- BL-6 is removed from BACKLOG.md and appended to docs/DONE.md with
  Status: done 2026-12-13 and its acceptance criteria marked met;
- README.md, usage() in start.mjs, tests/batch-list.test.mjs and
  docs/manuals/post-links.ru.md are updated in the same commits as the code;
- npm test and npm run verify pass in the worktree;
- git status is clean.

Do not merge, remove the worktree or delete the branch; report back with the
branch state and the test output so the human partner can review and merge.
```
