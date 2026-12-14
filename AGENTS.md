# AGENTS.md

## Documentation is part of every change

Any change to behavior, the CLI, output format, file layout, or limits must update
the docs in the same commit or pull request. Documentation is not a follow-up task.

Before you call a change done, update all of these that apply:

- **`README.md`** — the user-facing source of truth: what the command does, copy-pasteable
  examples, what the output looks like, limits, and a troubleshooting row for each new
  user-facing error.
- **`usage()` in `start.mjs`** — the `node start.mjs --help` text must match the README.
  This is what most users actually read, so it cannot lag behind.
- **Tests that pin the docs** — `tests/batch-list.test.mjs` has usage/README contract
  tests. If a documented string or command form changes, update the test in the same
  commit.
- **`docs/superpowers/specs/` and `docs/superpowers/plans/`** — when the change came from
  a spec or plan, amend the document that describes the behavior, not just the code.

### Definition of done

A user who reads only `node start.mjs --help`, or only README §4, can run the new
behavior without asking anyone. If that is not true, the docs are incomplete.

### Open work lives in GitHub Issues

GitHub Issues is the only source of open work; `BACKLOG.md` is a stub pointing at the issue
list. Every issue is a task; new issues use the GitHub issue number as their only id. The
pre-migration items keep `BL-11`…`BL-17` in their titles as historical aliases and are
mapped in `docs/issues.md`. `docs/DONE.md` is frozen as the pre-migration archive; new
closures do not append to it. `tests/workflow.test.mjs` fails if an open `## BL-` item is
added back to `BACKLOG.md` or the migrated state drifts.

**No direct commits to `main`.** Every change, even a typo, goes through an issue (when the
type requires one) → a branch → a pull request → squash merge. The ruleset "No push to main"
rejects direct pushes; the bypass list is empty.

Issue policy: an issue is required for `feat`, `fix`, `data`, `refactor`, `perf`; optional
for `docs`, `chore`, `test`, `build`, `ci`, `style`, `revert`. If a change needs discussion
or changes behavior/data, create an issue and use its number. Labels carry type and area:
`type: feat|fix|docs|chore|data`, `area: channels|services|scraping|workflow`,
`status: blocked|needs-human`; `priority: high` only when the user says so. Blocking is
`status: blocked` + a `Blocked by:` line in the issue body; it is not a merge gate.

### Style

- Write user-facing docs in Russian, in the existing README voice; keep an English term only
  where it is the normal word (API, бот, канал), otherwise translate it. `README.md` and every
  file under `docs/manuals/` are user-facing and follow this rule, except the English originals
  under `docs/manuals/en/`.
- Keep command examples copy-pasteable and show the real syntax.
- Never document behavior that does not exist; never ship a command or option that the
  docs do not mention.
- Prefer a plain description over an invented metaphor; a file or flag is named after what it does.
- For invites and channels kept for later, say «unread» / «not read yet»; never use a car metaphor.
- On first use of a technical term, define it in one clause.
- Each manual in `docs/manuals/` that came from English keeps the English text as
  `docs/manuals/en/<name>.md`; `job-filter.md` was written in Russian and has no such copy. A behavior change
  goes into the English file first. The Russian file is then written from scratch, in Russian,
  from that file's main points — never as a sentence-by-sentence translation, because
  agent-made translations read poorly. Both files keep the same sections, commands and facts;
  the Russian file is the one the owner reads.
- When the user says they do not understand, use the `explain-plainly` skill (`.opencode/skills/explain-plainly/SKILL.md`).

## Parallel development: one issue, one branch, one PR, one worktree

Every change starts from an issue (when the type requires one), works in its own git worktree
and branch, and lands through a pull request that is squash-merged into `main`.

- One issue = one branch = one PR = one worktree = one agent session. Never run two agents in
  the same worktree.
- Branch from current `main`. If `main` moved while the feature was in progress, run
  `git rebase origin/main` and resolve conflicts in the branch (merge `main` into the branch
  only when a rebase would be worse; the squash discards merge commits). If the branch was
  already pushed, `git push --force-with-lease`.
- Branch name: `<type>/<issue-number>-<slug>` when there is an issue (e.g.
  `feat/7-bot-start-check`); `<type>/<slug>` for a trivial change without an issue (e.g.
  `chore/update-gitignore`). The branch type matches the PR title type.
- Prefer your harness's native worktree tool. If it has none, create the worktree outside the
  repository (for example `../auto-job-search-worktrees/<slug>`) or in a git-ignored
  directory; never commit worktree contents.
- Each worktree needs its own dependencies (`npm ci`) and generated artifacts. Never share
  `node_modules` or `.cache` between worktrees.
- Do not merge half-done work. Merge one PR at a time, run the full test suite after each
  merge, and verify on `main`, not only in the worktree.
- After the merge, remove the worktree and delete the branch. A short worktree list is the
  only reliable way to avoid working in the wrong checkout.
- There is no docs-only exception: even a one-line typo goes through a branch and a PR.
- Features that edit `channels.json` are data features. Do not run two of them in parallel:
  merge them one at a time or fold them into one branch. Role changes and provenance are too
  easy to conflict silently.

## Branch and commit names

- Branches: `<type>/<issue-number>-<slug>` with an issue, `<type>/<slug>` without one.
- Commit and PR title: `<type>(#<issue-number>): <imperative summary>` with an issue,
  `<type>: <imperative summary>` without one. The PR title is the squash commit on `main`, so
  it is the line that must be right; branch commits should follow the same format.
- Types: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`, `build`, `ci`, `style`,
  `revert`, plus the repo-specific `data` (changes to `channels.json`, `services.json`,
  evidence regenerated from data, denylist entries).
- Summary lowercase, imperative, no trailing period, at most 72 characters including the
  prefix. `!` before the colon marks a breaking change: `feat(#7)!: …`.
- The PR body includes `Closes #<issue>` (one keyword per issue: `Closes #7, closes #12`).
  The `pr-lint` job checks the title, the branch, the `Closes` line, and that the issue exists
  and is open. Locally:
  `node scripts/check-pr.mjs --title "feat(#7): …" --branch "feat/7-…" --body "Closes #7"`.
- One logical change per commit; keep data/evidence regeneration in the same commit as the
  code that caused it.

Conflict hotspots in this repository: `channels.json`, `README.md`, `docs/issues.md`,
`docs/DONE.md`, and the tables in `docs/manuals/channel-classification.md`. Keep edits to them
small, and merge `main` early instead of at the very end.

Lifecycle:

```powershell
# start, from main
git switch main
git pull
git worktree add ../auto-job-search-worktrees/<slug> -b <type>/<issue-number>-<slug> main
npm ci

# inside the worktree
npx -y node@22 scripts/run-tests.mjs
npm run verify
npm run verify:services
git fetch origin
git rebase origin/main
git push -u origin <type>/<issue-number>-<slug>

# open the PR with the GitHub MCP tools:
#   title: <type>(#<issue-number>): <summary>
#   body:  Summary / Why / Changes / Tests, Closes #<issue-number>
# wait for CI (test and pr-lint), then squash merge via the MCP merge tool

# cleanup, from main
git switch main
git pull --ff-only
git worktree remove ../auto-job-search-worktrees/<slug>
git branch -D <type>/<issue-number>-<slug>
```

Use `npx -y node@22` for the local test run: CI pins Node 22 LTS, and the installed Node 23
intermittently fails the test runner.

## Before you merge

- [ ] The change is in an issue (when the type requires one), on a branch with the issue
      number, with an open PR whose title matches the convention and whose body has
      `Closes #<issue>`.
- [ ] CI is green: `test` (Node 22: `npm test`, `npm run verify`, `npm run verify:services`)
      and `pr-lint`.
- [ ] The docs listed above are updated, including the counts and dates in
      `evidence/README.md` when channel data changed.
- [ ] The design or plan status is `approved`, and every open decision is resolved or
      explicitly marked as needing human approval rather than silently assumed.
- [ ] Destructive data changes (channel drops, denylist entries) have explicit user
      approval; the procedure is in `docs/manuals/channel-review.md`.
- [ ] The issue is closed by `Closes #`; `docs/issues.md` points to the PR if a legacy BL item
      was closed; `docs/DONE.md` stays frozen.
- [ ] The PR is squash-merged on top of current `main`, not a stale base; the worktree is
      removed and the branch is deleted. No direct commit to `main`.
- [ ] `git status` is clean after the merge.

`npm run verify` is the data-side check: unique roles and links, provenance entries,
kept/removed consistency, evidence coverage, the audit hash, and broken links that are
still in `channels.json`. While a batch is still being sorted, run it with
`--allow-unclassified`.

## Specs and decisions

Every file in `docs/superpowers/specs/` starts with `Status: proposed` or
`Status: approved` and a short "Decisions and human approval" table. A decision only
the human partner can make (a drop, a destructive data change, a scope change) gets
`Status: open` and names the person who must answer it in the "Human approval / owner"
column. Do not implement past an open decision; ask.

Write plans from `docs/superpowers/plans/_template.md` and fill in its handoff section:
worktree, branch, exact commands, expected output and open decisions.

## Where the procedures live

- Production workflow (issues, branches, PRs, CI, protected `main`):
  `docs/manuals/git-workflow.md` (Russian) / `docs/manuals/en/git-workflow.md` (English)
- Legacy BL id → issue map: `docs/issues.md`
- Project skill with this repository's conventions:
  `.opencode/skills/github-production-workflow/SKILL.md`
- Channel keep/drop review: `docs/manuals/channel-review.md`
- Local MTProto setup and its pitfalls (keys, session, masked login prompt):
  `docs/manuals/local-setup.md`
- Classification pipeline and evidence refresh: `docs/manuals/channel-classification.md`
- Design specs: `docs/superpowers/specs/`
- Implementation plans: `docs/superpowers/plans/`
- Plan template: `docs/superpowers/plans/_template.md`
- Workflow design and plan:
  `docs/superpowers/specs/2026-12-14-github-workflow-design.md`,
  `docs/superpowers/plans/2026-12-14-github-workflow.md`

## Handoffs between sessions

There are two different messages, posted at two different moments. Do not mix them: a
handoff asks another session to start work, a completion report says the work is already
merged and nothing is left to pick up.

### Handoff after plan approval

Use this only when a plan is approved and implementation has not started yet. Post it in
the chat — not only inside the plan — before the session ends, so another session can pick
the work up from real state. Worktrees are the hardest thing to keep track of: several exist
at once, the harness may show a different one, and an agent that guesses the path works in
the wrong checkout or in `main`. The handoff is how the next session avoids that.

A plan written for another session must be self-contained: the worktree path and branch,
the issue number and PR, the exact commands, the expected counts or output, the open
decisions and who must approve them, and the files the next agent will touch. Never assume
the next session has this conversation, the other agent's context, or an uncommitted
working tree.

Start from real output, never from memory:

```powershell
git worktree list
git -C <worktree> status --short
git -C <worktree> log --oneline -3
```

Then post these blocks, in this order:

- **Worktree:** the absolute path, copied from `git worktree list`. Say explicitly whether
  it exists and is clean, or must be created.
- **Branch:** the branch checked out in that worktree and the commit it is based on.
- **Issue / PR:** the GitHub issue number the branch belongs to and the PR number if one is
  open.
- **Already done:** commits already in the worktree, so the next session does not redo them.
- **Start:** the first task number, and `git rebase origin/main` if `main` moved.
- **Commands:** the test, verify and data-refresh commands with their expected output.
- **Human approval:** every open decision, who must answer it, and which task it blocks.
- **Finish:** what "done" looks like — the acceptance line that closes the item.

If the worktree is gone or the branch is already merged, say so instead of handing over a
path that does not exist. Do not post a handoff for work that is already merged — use the
completion report below.

### Completion report after squash merge

Use this after the PR is squash-merged, when the work is finished. There is nothing left
for another session to start, so do not include the Worktree, Start or Finish blocks, and
do not phrase anything as a task for someone else. Keep it short and state only facts:

- the squash commit on `main` — hash and title;
- the issue and PR numbers, and the `Closes #` link that closed the issue;
- the checks that passed — `test`, `verify`, `verify:services` and `pr-lint`;
- the worktree removed and the branch deleted;
- `git status` clean on `main`.
