---
name: GitHub production workflow (this repository)
description: Use when making any change in this repository. It runs a GitHub production workflow: every change goes through a GitHub issue (required for feat/fix/data/refactor/perf, optional for trivial docs/chore/test/ci/style) → a branch named with the issue number → a pull request whose body has `Closes #N` → squash merge into a protected main; CI runs `test` and `pr-lint` on Node 22. Load this to follow the exact conventions, title formats, and cleanup commands.
---

# Production workflow for this repository

This repository is configured for a real production git workflow. Never commit to `main`;
the ruleset "No push to main" rejects direct pushes from anyone, including the owner.

- **Docs:** `docs/manuals/git-workflow.ru.md` (Russian) / `docs/manuals/en/git-workflow.en.md`
  (English) — the runbook. `docs/issues.md` maps the legacy BL ids to issue numbers.
- **Design/plan:** `docs/superpowers/specs/2026-12-14-github-workflow-design.md`,
  `docs/superpowers/plans/2026-12-14-github-workflow.md`.
- **Access:** local GitHub MCP server at
  `%LOCALAPPDATA%\auto-job-search\bin\github-mcp-server.exe` (stdio, toolsets
  `context,repos,issues,pull_requests,actions,labels`), token in
  `GITHUB_PERSONAL_ACCESS_TOKEN`. It talks to `api.github.com`; the Copilot remote MCP
  endpoint is disabled.

## One ID: the GitHub issue number

- New work uses only `#N` (the GitHub issue number). No new `BL-*` ids, no `CS-*`.
- The legacy items BL-11…BL-17 keep their BL id only in the issue title as a
  historical alias; `docs/issues.md` maps BL → `#N`.
- Category is metadata, not an id prefix: labels `type: feat|fix|docs|chore|data`,
  `area: channels|services|scraping|workflow`, `status: blocked|needs-human`,
  `priority: high`.

## Issue policy

- Issue **required**: `feat`, `fix`, `data`, `refactor`, `perf`.
- Issue **optional**: `docs`, `chore`, `test`, `build`, `ci`, `style`, `revert`.
  A trivial typo is a `docs:` PR with no issue. If a change needs discussion or
  changes behavior/data, create an issue and use its number.

## Types

`feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`, `build`, `ci`, `style`,
`revert`, and repo-specific `data` (changes to `channels.json`, `services.json`,
evidence, denylist).

## Making a change (the whole loop)

1. **Issue** (if the type requires one). Plain descriptive title; note `#N`.
2. **Worktree + branch** from a clean `main`:
   ```powershell
   git worktree add ..\auto-job-search-worktrees\<slug> -b <type>/<N>-<slug> main
   ```
   Without an issue: `-b <type>/<slug>` (e.g. `docs/fix-readme-typo`). The branch type
   equals the primary commit type.
3. **Commits** in the branch. Small commits are fine; the PR squashes them. Before
   pushing: `git fetch origin` and `git rebase origin/main` (resolve conflicts in the
   branch; `git push --force-with-lease` if already pushed).
4. **Run the checks locally:**
   ```powershell
   npx -y node@22 --test "tests/*.test.mjs"
   npm run verify
   npm run verify:services
   ```
5. **Push and open the PR** (GitHub MCP). Title `<type>(#N): <summary>` or
   `<type>: <summary>`; body with Summary / Why / Changes / Tests and `Closes #N`.
   Add the PR number to the `docs/issues.md` row if the change closes a legacy BL item.
6. **CI** must be green on `test` and `pr-lint` (both Node 22). Fix by pushing to the
   branch or editing the title/body (both re-trigger `pr-lint`).
7. **Squash merge** via the GitHub MCP/API (`merge_method: squash`) after CI. 0
   approvals; wait for the user's "merge" comment only on `status: needs-human` PRs and
   destructive `channels.json` changes. With the PAT in `GITHUB_PERSONAL_ACCESS_TOKEN`
   the REST `PUT /pulls/N/merge` returns 404; the GraphQL `mergePullRequest` mutation
   (`mergeMethod: SQUASH`) works. Confirm `merged: true` before step 8: deleting the head
   branch of an open PR closes it without merging.
8. **Cleanup:**
   ```powershell
   git switch main
   git pull --ff-only
   git worktree remove ..\auto-job-search-worktrees\<slug>
   git branch -D <type>/<N>-<slug>
   git fetch origin --prune
   ```
   Delete the remote branch too, and delete stale branches and worktrees from earlier
   sessions: a branch is stale when its work is already on `main`. A squash merge hides it
   from `git branch --merged`, so check `git diff main <branch>` (empty = already on
   `main`), then `git branch -D`, `git push origin --delete <branch>`, `git worktree remove
   <path>`, and remove an empty worktree directory a harness left behind (e.g.
   `~/.local/share/opencode/worktree/`). Do the same check at session start.

## Commit / PR title format

```
<type>(#<issue-number>): <imperative summary>   # issue-linked
<type>: <imperative summary>                    # trivial docs/chore/... without an issue
```

- Summary lowercase, imperative, no trailing period, ≤ 72 characters with the prefix.
- `!` before `:` marks a breaking change: `feat(#7)!: …`.
- PR title = the squash commit title. The default squash commit is `feat(#7): … (#35)`
  (issue #7, PR #35); that is fine.
- `Closes #N` is the closing keyword in the PR body; it links the PR to the issue and
  closes it on merge into `main`. Multiple: `Closes #7, closes #12`. Related but not
  closed: `Refs #N`.

## Session status and handoffs

Every assistant message that ends a turn starts with `WAIT — ...` (work continues),
`YOUR TURN — ...` (the user must answer or decide), or `DONE — ... You can close this
session.` (`DONE` only after the merge, cleanup, clean `git status` on `main`, and no
background work or open question). When the user asks for a handoff, use the `handoff`
skill (`.opencode/skills/handoff/SKILL.md`, the Hermes copy is
`.hermes/skills/handoff/SKILL.md`); it is not run automatically after plan
approval.

## Rules

- Write issues and pull requests (titles and bodies) in English; the Russian rule
  applies to the user-facing docs (`README.md`, `docs/manuals/`) only.
- Do not commit to `main`. Do not bypass the ruleset. Destructive `channels.json`
  changes always wait for the user's explicit yes.
- No secrets in the repo; the PAT lives in the Windows user environment, and
  `.gitignore` covers `.env`, `*.token`, `github.token`.
- Docs change with behavior: `README.md`, `usage()` in `start.mjs`, and the contract
  tests in the same change (see `AGENTS.md`).
- Keep worktrees short: after the merge delete the local and remote branch and remove the
  worktree; also delete stale branches and worktrees from earlier sessions (check by content
  with `git diff main <branch>` — squash merges hide them from `git branch --merged`).
