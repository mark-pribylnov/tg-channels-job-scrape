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

### Backlog is open work only

`BACKLOG.md` lists open items only; a `Status: done` entry must not be left there. When an item's
acceptance criteria are met, move the whole item — motivation, plan, result and acceptance
criteria — to `docs/DONE.md` in the same commit, and keep its `BL-*` id: open items and the
manuals refer to finished work by that id. Update the numbers in the moved item to the current
state instead of copying a stale count. `tests/backlog.test.mjs` fails the build when a finished
item stays in the backlog or an open item is missing its `Status: open` line, so the move is
checked, not remembered by the next session.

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

## Parallel development: one feature per worktree

Start every new feature in its own git worktree and branch, then merge it into `main` when
it is finished. Do this even when only one agent is active: it keeps uncommitted work away
from `main`, lets several agents work at the same time without editing each other's files,
and makes "which changes belong to this feature?" answerable.

- One feature = one branch = one worktree = one agent session. Never run two agents in the
  same worktree.
- Branch from current `main`. If `main` moved while the feature was in progress, merge
  `main` into the feature branch and resolve conflicts there before merging back.
- Prefer your harness's native worktree tool. If it has none, create the worktree outside
  the repository (for example `../auto-job-search-worktrees/<name>`) or in a git-ignored
  directory; never commit worktree contents.
- Each worktree needs its own dependencies (`npm ci`) and generated artifacts. Never share
  `node_modules` or `.cache` between worktrees.
- Do not merge half-done work. Merge one feature at a time, run the full test suite after
  each merge, and verify on `main`, not only in the worktree.
- After the merge, remove the worktree and delete the branch. A short worktree list is the
  only reliable way to avoid working in the wrong checkout.
- Docs-only changes that touch one file may go directly on `main`; anything that changes
  behavior, data or the CLI gets a worktree.
- Features that edit `channels.json` are data features. Do not run two of them in
  parallel: merge them one at a time or fold them into one branch. Role changes and
  provenance are too easy to conflict silently.

## Branch and commit names

- Branches: `feature/<slug>`, `fix/<slug>`, `docs/<slug>`, `chore/<slug>`.
- Commits: `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`, then a short
  imperative summary. One logical change per commit; keep data/evidence regeneration in
  the same commit as the code that caused it.

Conflict hotspots in this repository: `channels.json`, `README.md`, `docs/DONE.md`, and the
tables in `docs/manuals/channel-classification.md`. Keep edits to them small, and merge
`main` early instead of at the very end.

Lifecycle (git fallback):

```powershell
# start
git switch main
git pull
git worktree add ../auto-job-search-worktrees/<name> -b feature/<name> main

# finish, from inside the worktree
git fetch
git merge main
node --test "tests/*.test.mjs"
git switch main
git merge --ff-only feature/<name>
node --test "tests/*.test.mjs"
git worktree remove ../auto-job-search-worktrees/<name>
git branch -d feature/<name>
```

## Before you merge

- [ ] `npm test` passes and `npm run verify` reports `verify: OK`.
- [ ] The docs listed above are updated, including the counts and dates in
      `evidence/README.md` when channel data changed.
- [ ] The design or plan status is `approved`, and every open decision is resolved or
      explicitly marked as needing human approval rather than silently assumed.
- [ ] Destructive data changes (channel drops, denylist entries) have explicit user
      approval; the procedure is in `docs/manuals/channel-review.md`.
- [ ] Every finished backlog item has been moved to `docs/DONE.md` and removed from
      `BACKLOG.md`; `tests/backlog.test.mjs` is green.
- [ ] The branch is merged with current `main`, not a stale base.
- [ ] `git status` is clean after the merge, and the worktree and branch are removed.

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

- Channel keep/drop review: `docs/manuals/channel-review.md`
- Local MTProto setup and its pitfalls (keys, session, masked login prompt):
  `docs/manuals/local-setup.md`
- Classification pipeline and evidence refresh: `docs/manuals/channel-classification.md`
- Design specs: `docs/superpowers/specs/`
- Implementation plans: `docs/superpowers/plans/`
- Plan template: `docs/superpowers/plans/_template.md`

## Handoffs between sessions

A plan written for another session must be self-contained: the worktree path and branch,
the exact commands, the expected counts or output, the open decisions and who must
approve them, and the files the next agent will touch. Never assume the next session has this conversation,
the other agent's context, or an uncommitted working tree.

### Required: a handoff message after plan approval

The moment a plan is approved, and before the session ends, write a handoff in the chat —
not only inside the plan. Worktrees are the hardest thing to keep track of: several exist
at once, the harness may show a different one, and an agent that guesses the path works in
the wrong checkout or in `main`. The handoff is how the next session avoids that.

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
- **Already done:** commits already in the worktree, so the next session does not redo them.
- **Start:** the first task number, and `git merge main` if `main` moved.
- **Commands:** the test, verify and data-refresh commands with their expected output.
- **Human approval:** every open decision, who must answer it, and which task it blocks.
- **Finish:** what "done" looks like — the acceptance line that closes the item.

If the worktree is gone or the branch is already merged, say so instead of handing over a
path that does not exist. When the feature is finished, the same message lists the cleanup:
worktree removed, branch deleted, verification run on `main`.
