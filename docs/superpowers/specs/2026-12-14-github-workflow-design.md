# GitHub Issues, pull requests, and a protected `main` — design

**Date:** 2026-12-14 (revised after the user's review: single ID, optional issues for
chores/docs, `Closes #N`, ruleset settings, agent merge via API)
**Status:** approved by the user 2026-12-14 (Q1 and Q2 confirmed; all other decisions
confirmed). The ruleset "No push to main" is active on GitHub. Implementation follows
`docs/superpowers/plans/2026-12-14-github-workflow.md`.
**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\github-workflow`
(created 2026-12-14 from `main` at `517c87c`)
**Branch:** `chore/1-github-workflow` (migration issue `#1`; legacy issues BL-11 `#2` … BL-15 `#6`, BL-16 `#8`, BL-17 `#9`)
**Plan:** `docs/superpowers/plans/2026-12-14-github-workflow.md`

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| GitHub stays the only forge. No GitLab/Gitea copy, no VPN. | confirmed by the evidence 2026-12-14 | — |
| Access is the **local** `github-mcp-server` with a fine-grained PAT; the Copilot-hosted remote MCP stays disabled. | confirmed by the user 2026-12-14; setup guided in Task 1 | user creates the PAT |
| **One ID: the GitHub issue number `#N`** is used in branches, commit/PR titles and PR bodies. No new `BL-*` ids and no `CS-*` prefix. Labels carry type and area. | confirmed by the user 2026-12-14 (Q1) | — |
| The legacy items BL-11…BL-17 keep their BL id in the issue title as a historical alias; `docs/issues.md` maps BL → `#N`. No new BL ids. | confirmed by the user 2026-12-14 (Q1) | — |
| Open work lives in GitHub Issues. `BACKLOG.md` becomes a stub. `docs/DONE.md` is frozen. | confirmed by the user 2026-12-14 | — |
| **No direct commits to `main`.** Every change, even a typo, goes through a branch and a PR. | confirmed by the user 2026-12-14; ruleset active | ruleset "No push to main" |
| **Issues are required** for `feat`, `fix`, `data`, `refactor`, `perf`; **optional** for `docs`, `chore`, `test`, `build`, `ci`, `style`, `revert`. | confirmed by the user 2026-12-14 (Q2) | — |
| Branch: `<type>/<issue-number>-<slug>` when an issue exists; `<type>/<slug>` for a trivial change without an issue. | confirmed by the user 2026-12-14 | — |
| Commit and PR title: `<type>(#<issue-number>): <summary>` when an issue exists; `<type>: <summary>` without an issue. | confirmed by the user 2026-12-14 | — |
| PRs close related issues with `Closes #<issue-number>` in the PR body; the CI check requires it when an issue is used. | confirmed by the user 2026-12-14 | `pr-lint` check |
| Squash merge only: one commit per PR on `main`; the PR keeps the full diff and discussion. | confirmed by the user 2026-12-14 | repository + ruleset settings |
| 0 required approvals: CI is the gate. The agent squash-merges via the GitHub API after CI is green; it waits for the user's comment on `status: needs-human` PRs and on destructive channel data. | confirmed by the user 2026-12-14 (GitHub cannot approve your own PR) | process rule |
| Types: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`, `build`, `ci`, `style`, `revert`, plus repo-specific `data`. | confirmed by the user 2026-12-14 | — |
| Milestones are optional and do **not** block anything. No GitHub Projects board. | confirmed by the user 2026-12-14 | — |
| Blocking is recorded as `status: blocked` + a `Blocked by:` line in the issue body. It is not a merge gate. | confirmed by the user 2026-12-14 | — |

**Resolved 2026-12-14.** Q1: one ID `#N`; no new `BL-*`/`CS-*`; the legacy BL ids live
only in the migrated issue titles and `docs/issues.md`. Q2: issues are required for
`feat`/`fix`/`data`/`refactor`/`perf` and optional for `docs`/`chore`/`test`/`build`/`ci`/
`style`/`revert`; no strict ticket-for-everything.

## Intent

Today a task is born in `BACKLOG.md`, lives in a series of commits on `main`, and is closed by
a `docs: close BL-N` commit that edits `BACKLOG.md` and `docs/DONE.md`. Finding “what changed
for BL-12” means reading the log and guessing which surrounding commits belong to it. Merge
commits and several small commits per feature make `git log --oneline` noisy. There is no
review surface: the diff and the explanation are not in one place.

The user wants:

1. One identifiable home and state per task, with one number used everywhere.
2. Every change has a reviewable diff and an explanation; `main` receives **one** commit per
   PR instead of the branch history.
3. It works from Belarus without a VPN.

The fix is GitHub Issues + pull requests + a protected `main`, with the official **local**
GitHub MCP server talking to `api.github.com` using a fine-grained PAT. No second forge and no
parallel task-id system.

## Current state (measured 2026-12-14)

- Repository `mark-pribylnov/tg-channels-job-scrape` is public, issues are enabled, and at
  the time of measurement there were **0 issues and 0 pull requests**. After approval, the
  migration issue `#1` and legacy items BL-11…BL-17 (`#2`…`#6`, `#8`, `#9`; PR `#7` is the
  migration PR) were created on 2026-12-14; see `docs/issues.md`. There was no `.github/`
  directory and no CI workflow before this change.
- `BACKLOG.md` held five open items (BL-11…BL-15) at first measurement; BL-16 and BL-17 were
  added on `main` (commit `0f3a9fb`) just before the migration, so this change migrates seven
  legacy items (BL-11…BL-17). `docs/DONE.md` holds BL-1…BL-10 with their closure history. The
  old `tests/backlog.test.mjs` enforced “open in `BACKLOG.md`, done in `docs/DONE.md`”.
- Commit types in the last ~200 commits: `docs` 79, `feat` 47, `fix` 22, `chore` 10, `test` 8,
  `merge` 14. No `refactor`, `perf`, `build`, `ci`, `style` or `revert` yet.
- `npm test` passes on Node **22.24.0**: 307 tests, 0 failures. On the installed Node 23.11 it
  intermittently fails with `Unable to deserialize cloned data` in the test runner; the same
  suite passes when the file is run alone. CI pins Node 22 LTS.
- `npm run verify` and `npm run verify:services` pass.
- The ruleset **“No push to main”** is Active on GitHub, targets `main`, has an empty bypass
  list, and already checks: Require a pull request before merging (0 approvals), Restrict
  deletions, Block force pushes. Still to set: Allowed merge methods = Squash, Require linear
  history, the `pr-lint`/`test` status checks, and the matching repo merge settings.
- `github.com`, `api.github.com` and SSH to GitHub work. `api.githubcopilot.com/mcp/` returns
  403 — that is the Copilot-hosted MCP, and GitHub Copilot is export-restricted in Belarus.
  A fine-grained PAT is an ordinary GitHub API credential and is not the blocked product.
- OpenCode has a disabled remote `github` MCP entry pointing at
  `https://api.githubcopilot.com/mcp/`. There is no `gh` CLI and no working Docker command.
- The official `github-mcp-server` v2.3.0 publishes a Windows x86_64 zip. It runs over stdio,
  reads `GITHUB_PERSONAL_ACCESS_TOKEN`, and exposes the `repos`, `issues`, `pull_requests`,
  `actions`, `labels` and `governance` toolsets. It is not the Copilot service.

## Approaches considered

1. **GitHub-native with the local MCP server (chosen).** One forge, native issue/PR links,
   squash merge, no copy step. The only new moving parts are a local binary and a PAT.
2. **GitLab or Gitea as the working forge, GitHub as a mirror.** GitLab is reachable, but a
   git mirror copies code only. Issues, PR discussions, reviews and issue↔commit links do not
   transfer; recreating them creates a second source of truth and loses history. Rejected.
3. **Keep `BACKLOG.md`, add pull requests only.** Smallest change, but the task still has no
   single home, and “when did BL-12 close” is still a log search. Rejected.
4. **VPN plus the remote Copilot MCP.** Works technically, but adds a VPN dependency and uses
   a product GitHub does not offer in Belarus. Rejected.
5. **GitHub Projects for a board.** Fine-grained PATs cannot access user-owned Projects, and
   issue state plus labels already answer “what is open / blocked”. A board can be added
   later if the issue list stops being enough.

## Numbering system (recommended)

This is the part the user asked about most: **one number per task**.

- **GitHub issue number is the ID.** `#34` is used in the branch, the commit/PR title, the PR
  body and any discussion. It is unique, auto-incremented, autolinked by GitHub, and needs no
  manual counter.
- **No `CS-*` prefix.** A second prefix on top of `#34` would be a second ID for the same
  thing and would drift (`CS-34` ≠ issue #34). Teams that use `PROJ-123` do so because the
  ticket system (Jira/Linear) *is* the tracker and `PROJ-123` is its only number; they do not
  also create a GitHub issue with a different number. In a GitHub-only repository the
  production-native ID is `#N`.
- **Categorisation is metadata, not an ID prefix.** Labels `type: feat`, `type: fix`,
  `type: docs`, `type: chore`, `type: data`; `area: channels`, `area: services`,
  `area: scraping`, `area: workflow`; `status: blocked`, `status: needs-human`;
  `priority: high` only when the user says so. GitHub issue types (Task/Bug/Feature) can be
  used too if they are enabled; labels are the guaranteed baseline.
- **Legacy BL ids are migrated, not continued.** The open items become issues titled
  `BL-11 — …` … `BL-17 — …` so old docs and `docs/DONE.md` references still resolve.
  `docs/issues.md` maps each BL id to its issue number and PR. New issues have plain titles
  and no `BL-*` id. From the first new work on, `BL-*` does not grow.
- **Chores, typos and docs:** an issue is optional (Q2). If the change is trivial and
  self-explanatory, a `docs:`/`chore:` PR on a `<type>/<slug>` branch is the record. If it
  needs discussion or affects behavior/data, create an issue and use its number.
- **Is having two numbers normal in production?** No. A task key in one system and a
  different issue number in another for the same unit of work is a known source of confusion
  and duplicate state. Real setups pick one tracker as the source of truth. The only normal
  two-number situation is “issue #34 closed by PR #35”: those are two different objects
  (the task and the change), and both numbers are useful.

## Design

### 1. Access without a VPN

Use the **local** `github-mcp-server` binary, not the remote endpoint:

- Download
  `https://github.com/github/github-mcp-server/releases/download/v2.3.0/github-mcp-server_Windows_x86_64.zip`
  and extract `github-mcp-server.exe` to `%LOCALAPPDATA%\auto-job-search\bin\` (outside the
  repository).
- Create a fine-grained PAT owned by `mark-pribylnov`, limited to
  `mark-pribylnov/tg-channels-job-scrape`, with:
  - **Contents:** read and write — compare branches and merge;
  - **Issues:** read and write — create and close issues, labels;
  - **Pull requests:** read and write — create, inspect and merge PRs;
  - **Actions:** read — read CI results;
  - **Metadata:** read-only (automatic).
  Do **not** grant `Administration`. The ruleset is created once in the GitHub UI; the token
  stays repository-scoped and cannot change repository settings.
- Store the token in the Windows **user environment** as `GITHUB_PERSONAL_ACCESS_TOKEN`;
  never in the repository. OpenCode inherits it and passes it to the server with
  `{env:GITHUB_PERSONAL_ACCESS_TOKEN}`. Restart the OpenCode service after setting it.
- Replace the disabled remote `github` entry in the global `opencode.jsonc` with:

  ```jsonc
  "github": {
    "type": "local",
    "command": [
      "C:\\Users\\marug\\AppData\\Local\\auto-job-search\\bin\\github-mcp-server.exe",
      "stdio",
      "--toolsets", "context,repos,issues,pull_requests,actions,labels"
    ],
    "environment": {
      "GITHUB_PERSONAL_ACCESS_TOKEN": "{env:GITHUB_PERSONAL_ACCESS_TOKEN}"
    }
  }
  ```

- Verify in this order before creating any issue:
  1. `Invoke-RestMethod` to `https://api.github.com/user` with
     `Authorization: Bearer $env:GITHUB_PERSONAL_ACCESS_TOKEN` returns the login. This proves
     the PAT works from Belarus.
  2. `opencode mcp list` shows `github` connected.
  3. The agent can read the (still empty) issue list and repository metadata.
- Fallback if the MCP server fails but the token works: install the GitHub CLI
  (`winget install --id GitHub.cli`) and use `gh issue` / `gh pr` with `GH_TOKEN` set to the
  same PAT. The workflow and the branch/commit rules do not change.
- If the token itself returns 401/403, stop and diagnose the token, not the network. A move to
  GitLab is a separate design, not a silent fallback.

The Copilot endpoint is removed from the configuration. No VPN is used at any point.

### 2. Task tracking: GitHub Issues is the only source of open work

- Every task is an issue. For the migrated BL-11…BL-17 the title is `BL-12 — <summary>`; new
  issues have a plain descriptive title. The number in the URL and in `#12` references is the
  ID.
- The issue body uses the task template:
  **Motivation**, **Scope**, **Acceptance criteria**, **Related**, **Decisions**. The current
  `BACKLOG.md` sections map one-to-one.
- State is the issue state (`open` / `closed`) plus the labels above. A blocked issue carries
  `status: blocked` and `Blocked by: #N` lines in the body. GitHub issue dependencies exist
  but are informational and are not used as a merge gate; no rule prevents a PR from merging
  because another issue is open. Real teams coordinate blocking in planning and labels, not
  by gating merges.
- Milestones are optional groups of issues with a progress bar and an optional due date
  (releases, sprints, batches). They do not block anything. No milestone is required for this
  migration; the `Services review` batch can be a milestone later if useful.
- There is no GitHub Projects board. If the list becomes unwieldy, a board can be added
  later; the fine-grained PAT limitation is documented here so it is not a surprise.
- `BACKLOG.md` becomes a short stub pointing at the issue list (exact text in §5). It keeps old
  links working and says explicitly that it is not a source of truth.
- `docs/DONE.md` is frozen at migration. It keeps the pre-migration history and gains a note:
  “New closed work is recorded in GitHub Issues and pull requests.” New closures do not append
  full copies to it.
- `docs/issues.md` is only the legacy map for the migrated items:

  | BL id | Issue | PR |
  |---|---|---|
  | BL-11 | [#2](https://github.com/mark-pribylnov/tg-channels-job-scrape/issues/2) | — |
  | BL-12 | [#3](https://github.com/mark-pribylnov/tg-channels-job-scrape/issues/3) | — |
  | BL-13 | [#4](https://github.com/mark-pribylnov/tg-channels-job-scrape/issues/4) | — |
  | BL-14 | [#5](https://github.com/mark-pribylnov/tg-channels-job-scrape/issues/5) | — |
  | BL-15 | [#6](https://github.com/mark-pribylnov/tg-channels-job-scrape/issues/6) | — |
  | BL-16 | [#8](https://github.com/mark-pribylnov/tg-channels-job-scrape/issues/8) | — |
  | BL-17 | [#9](https://github.com/mark-pribylnov/tg-channels-job-scrape/issues/9) | — |

  The row is added when the issue is created. The PR column is filled by a commit pushed to
  the **same PR** that closes the item, once the PR number exists; no post-merge commit is
  needed. New issues have no BL id and no row here. If an issue is closed without a PR
  (duplicate, won't do), the PR cell stays `—`; the issue itself says why.

### 3. Every change goes through a branch and a pull request

**Hard rule:** there are no direct commits to `main`. This includes docs, typo fixes and
one-line changes. The ruleset “No push to main” enforces it; GitHub rejects a direct push from
anyone, including the owner (the bypass list is empty).

This is normal production practice: protected `main`, PR required, CI required. A typo fix
does not need a ticket in most teams, but it does need a branch and a PR. Real teams with
Jira/Linear often require a ticket for everything because of audit or time tracking; smaller
teams allow trivial docs/chore PRs without one. The policy in this repository is in Q2:
issues for behaviour/data changes, optional for trivial docs/chores.

The lifecycle:

1. **Issue (if the type requires one).** Create an issue with a plain title; the template has
   acceptance criteria. Note the number `#N`.
2. **Worktree and branch.** From a clean `main`:

   ```powershell
   git worktree add ..\auto-job-search-worktrees\<slug> -b <type>/<N>-<slug> main
   ```

   Examples: `feat/7-bot-start-check`, `fix/12-contact-page-recheck`,
   `docs/18-services-manual`. For a trivial change without an issue:
   `docs/fix-readme-typo`, `chore/update-gitignore`. The branch type matches the primary
   commit type. The issue number in the branch is the GitHub issue number, not a BL id.
   GitHub links the PR by `Closes #N`; the branch name is for humans and traceability. A
   branch pushed from a local worktree is not guaranteed to show in the issue's Development
   sidebar before the PR exists (GitHub's “Create a branch” button is the separate feature
   that connects a branch immediately); the PR is the reliable link.
3. **Commits in the branch.** Follow the convention in §4. Small commits are fine; the PR
   squashes them. Before pushing: `git fetch origin` and `git rebase origin/main`; resolve
   conflicts in the branch. If the branch was already pushed, `git push --force-with-lease`.
4. **Pull request.** Push the branch and open a PR with the MCP tool. The PR title is the
   commit title. The body follows `.github/pull_request_template.md` and includes
   `Closes #<issue-number>` when there is an issue. Labels are copied from the issue. For a
   legacy BL item, add the PR number to its `docs/issues.md` row in the same PR.
5. **CI.** Two required checks on Node 22:
   - `test` — `npm ci`, `npm test`, `npm run verify`, `npm run verify:services`;
   - `pr-lint` — validates the PR title, the branch name, and (when the title has `#N` or the
     type requires an issue) that the PR body contains `Closes #N` and issue `#N` exists and
     is open.
   The agent fixes failures by pushing to the branch or editing the PR body; it does not merge
   a red PR.
6. **Squash merge.** Merge with `merge_method: squash` through the GitHub API/MCP. GitHub
   writes the PR title plus `(#<pr-number>)` as the single commit on `main`; the branch
   history stays in the PR. Delete the remote branch.
7. **Cleanup and close.** `git switch main`, `git pull --ff-only`, remove the worktree, delete
   the local branch. Verify the issue is closed by the `Closes #` link. The `docs/issues.md`
   row (if any) already points to the PR.

**How the agent merges and why it waits for CI.** The agent calls the GitHub merge API
(`merge_pull_request` via MCP, `merge_method: squash`); it does not click in the browser. It
waits for CI because:

- local tests run on the user's Windows machine with Node 23.11, where the suite is
  intermittently flaky; CI runs a clean Ubuntu checkout on Node 22 with `npm ci` and no local
  caches — a real “works on my machine” guard;
- branch protection rejects the merge API until the required checks are green, so CI is the
  actual gate, not a formality;
- `pr-lint` checks the title, branch and linked issue, which no local test checks;
- the green checks on the PR are the public record a reviewer (or future employer) sees.

Local tests are the fast inner loop; CI is the independent gate. Real teams do the same with
branch protection and auto-merge. The agent can read workflow runs via the MCP `actions`
toolset (`Actions: read` on the PAT) and retry the merge when both checks pass.

**Ruleset settings (one-time, GitHub UI).** The ruleset “No push to main” already exists and
is Active. Keep the following:

- Target branches: `main` (Default).
- Bypass list: **empty** — this is the rulesets equivalent of “do not allow bypassing”; even
  the owner cannot push directly. For a break-glass fix, temporarily edit the ruleset or add a
  bypass actor, then restore it.
- Branch lifecycle: **Restrict deletions** and **Block force pushes** (already checked);
  check **Require linear history**; leave Restrict creations and Restrict updates unchecked
  (Require a pull request already blocks direct pushes).
- Peer review: **Require a pull request before merging** with **Required approvals: 0**.
  Uncheck “Require an additional approval for unattributed Copilot pull requests” (no Copilot
  here). Set **Allowed merge methods** to **Squash only** (the dropdown currently shows
  “Merge, Squash, Rebase”). Optional: “Require conversation resolution before merging”.
- Automated verification: after the first PR has run the CI workflow once, check **Require
  status checks to pass** and add `test` and `pr-lint`; keep “branches must be up to date”
  on. The checks are not selectable before they have run at least once.
- Security & Quality: leave code scanning, code quality, coverage and deployments off (not
  used). Commit metadata: leave signed commits off (the agent's commits are not signed).
- Repository Settings → General → Pull Requests: allow **squash merging** only; disable merge
  commits and rebase merging; enable **Automatically delete head branches**. This complements
  the ruleset's Allowed merge methods.

Required approvals stay at 0 because GitHub does not let an account approve its own PR; with 1
required approval and an empty bypass list, the only account could never merge. If the user
wants to review a PR first, the agent waits for an explicit “merge” comment on that PR; that
is a team rule, not a ruleset setting.

### 4. Commit and PR convention

Two forms, depending on whether the PR has an issue:

```
<type>(#<issue-number>): <imperative summary>     # issue-linked PR
<type>: <imperative summary>                      # trivial docs/chore/test/... without an issue
```

Examples:

```
feat(#7): send /start through the existing session
fix(#12): treat a Contact page as unverified
data(#3): drop seven dead channels
refactor(#4): split job scoring from the renderer
docs: fix the typo in the README
chore: update .gitignore
```

- **Type** is one of: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`, `build`,
  `ci`, `style`, `revert`, and the repository-specific **`data`** (changes to `channels.json`,
  `services.json`, evidence regenerated from data, denylist entries).
- **Issue-required types:** `feat`, `fix`, `data`, `refactor`, `perf`. **Optional-issue
  types:** `docs`, `chore`, `test`, `build`, `ci`, `style`, `revert`.
- **Scope** is the GitHub issue number with a `#`: `feat(#7): …`. It is optional only for the
  optional-issue types. The summary is lowercase, imperative, no trailing period, at most 72
  characters including the prefix.
- **`!`** after the scope (or after the type when there is no scope) marks a breaking change:
  `feat(#7)!: …`.
- **PR title is identical to the commit title.** The PR title becomes the squash commit, so
  this is the line that matters. Branch commits should follow the same convention by habit,
  but the enforced check is the PR title; with squash merge the branch commits do not land on
  `main`.
- **PR body** follows the template: Summary, Why, Changes, Tests, `Closes #<n>`, checklist.
  `Closes #N` is the GitHub closing keyword: on merge into the default branch (`main`) it
  links the PR to the issue and closes it. Multiple issues use the full syntax for each:
  `Closes #7, closes #12`. A related but not closed issue uses `Refs #N`.
- **Why `Closes` in the PR body, not only the branch name?** The documented automatic link is
  the closing keyword in the PR description (or a commit message): GitHub links the PR to the
  issue, shows it in the issue's Development sidebar, moves the issue status to In progress /
  In review where available, and closes the issue on merge. The branch name alone is not a
  documented closing mechanism; it is a naming convention.
- **Squash commit on `main`:** GitHub writes `feat(#7): … (#35)` — `#7` is the issue, `#35`
  is the PR. Both are useful. If the user prefers only the issue number, the merge API can
  pass a custom `commit_title` without `(#35)`; the default keeps the PR number for
  traceability.
- **Why not area scopes** (`feat(services): …`)? The user's goal is finding a task's changes,
  not reading history by subsystem. Area is in the labels. An area scope can be added later
  only if the team decides to change the convention; not in this design.
- **Alternatives considered:** Angular's `type(scope)` with area scope (rejected: task search
  gets worse); Atom's `type: summary` (rejected: no task identity); Gitmoji (rejected: visual
  noise, extra tooling). Conventional Commits 1.0.0 is the base; `#N` as the scope is the
  Jira-style “ticket in scope” convention applied to GitHub issues; `data` is a documented
  extension.

`scripts/check-pr.mjs` validates the PR title, branch name, `Closes #N` and (using the workflow
token) that the issue exists and is open. It is the `pr-lint` job and can be run locally with
`node scripts/check-pr.mjs --title "feat(#7): …" --branch "feat/7-…" --body "Closes #7"`.
(`npm run lint:pr` works with env vars `PR_TITLE`/`PR_HEAD_REF`/`PR_BODY`; npm 11 strips
`--title`-style flags, so use `node` for the flag form.) It has no dependencies and is covered
by `tests/commit-convention.test.mjs` (format parser) and `tests/pr-lint.test.mjs`
(branch/body/issue rules).

### 5. Migration of the current backlog

1. Bootstrap access (PAT, local binary, OpenCode config, verify as in §1).
2. Create the **migration issue** with a plain title, no BL id:
   `Move task tracking to GitHub Issues and require a PR for every change`. It is issue `#1`
   and the migration PR closes it.
3. Create issues for BL-11, BL-12, BL-13, BL-14, BL-15, BL-16 and BL-17 with their current
   `BACKLOG.md` bodies (minus the `Status: open` line; the issue state is the status) and
   titles `BL-11 — …` … `BL-17 — …`. Add labels, and on BL-15 `status: blocked` plus
   `Blocked by: BL-12, BL-13, BL-14` in the body. No milestone is required. BL-16 and BL-17
   arrived on `main` in `0f3a9fb` just before the migration; read their bodies from that
   commit if the worktree's `BACKLOG.md` is already the stub.
4. Fill `docs/issues.md` with the seven legacy rows (Issue = the new issue numbers, PR = `—`).
5. Replace `BACKLOG.md` with this stub:

   ```md
   # Backlog moved to GitHub Issues

   Open work is tracked in the GitHub Issues of this repository:
   https://github.com/mark-pribylnov/tg-channels-job-scrape/issues

   The pre-migration items BL-11…BL-17 are mapped to their issue numbers in
   [docs/issues.md](issues.md). Do not add new items to this file; create an issue instead.
   ```

   Freeze `docs/DONE.md` with a note at the top: “Frozen 2026-12-14. New closed work is
   recorded in GitHub Issues and pull requests; this file is the pre-migration archive.”
6. The migration itself runs through the new flow: branch
   `chore/1-github-workflow`, PR title `chore(#1): …`, body `Closes #1`, CI, squash merge.
   After the PR is opened, CI runs once; then add the `test` and `pr-lint` checks to the
   ruleset and merge. This is the first proof that the flow works end to end.
7. Only after the migration PR is merged do BL-11…BL-17 proceed under the new flow (their
   branches use `feat/<issue-number>-…` / `chore/<issue-number>-…`, their PR titles use
   `#<issue-number>`, not `BL-12`).

The migration PR must not “fix” the content of the seven items beyond formatting and links to
the new issues. Their acceptance criteria stay as written.

### 6. Docs, tests and the definition of done

- `AGENTS.md`:
  - replace “Backlog is open work only” with “Open work is GitHub Issues; `BACKLOG.md` is a
    stub”;
  - add the hard rule “no direct commits to `main`, every change through a branch and PR”;
  - add the issue policy (required/optional types), the branch naming and the commit/PR
    convention;
  - replace the worktree → `git merge --ff-only` lifecycle with the PR lifecycle above;
  - update the “Before you merge” checklist: PR opened, CI green (`test`, `pr-lint`), issue
    linked with `Closes #`, squash merge, issue closed, worktree removed, branch deleted;
  - remove the “docs-only changes may go directly on `main`” exception;
  - update conflict hotspots and the handoff section.
- `README.md`: add `docs/manuals/git-workflow.ru.md` and `docs/issues.md` to the docs table; one
  short paragraph that work is tracked in Issues and lands through PRs.
- `docs/manuals/git-workflow.ru.md` (Russian) and `docs/manuals/en/git-workflow.en.md` (English
  original): PAT and MCP setup, issue policy, branch and worktree, commit/PR convention,
  `Closes`, CI, squash merge via API, cleanup, ruleset, troubleshooting rows for 401, “MCP not
  connected”, red CI, “protected branch” and “branch behind”. The English file is written
  first; the Russian file is written from its points, not translated sentence by sentence.
- `.github/ISSUE_TEMPLATE/task.yml`, `bug.yml`, `config.yml`;
  `.github/pull_request_template.md`; `.github/workflows/ci.yml`.
- `scripts/check-pr.mjs`, `tests/commit-convention.test.mjs`, `tests/pr-lint.test.mjs`,
  `tests/workflow.test.mjs` (replaces `tests/backlog.test.mjs`).
- `.opencode/skills/github-production-workflow/SKILL.md` — the project skill that records
  this repo's conventions (single `#N` id, types, issue policy, title formats, `Closes #N`,
  CI checks, local MCP path, cleanup) and points at the manual. The generic
  `github-production-workflow-setup` skill in `~/.config/opencode/skills` offers to set the
  workflow up in other, not-yet-configured repositories and is not part of this repo.
- `.gitignore`: add `.env`, `.env.*`, `*.token`, `github.token` so a token can never be
  committed by accident. The existing `tests/secrets-ignore.test.mjs` stays green.
- No change to `start.mjs`, `usage()` or the CLI contract tests: this feature does not change
  the scraper's behavior.

**Definition of done for every future change:** the PR is merged with squash, CI is green,
the linked issue is closed, the squash commit is on `main`, the worktree is removed, and the
branch is deleted. A change that skips any of these is not done.

## Acceptance criteria

- A direct push to `main` is rejected by the ruleset. A PR from a branch without the required
  issue number is rejected in review and by `pr-lint`.
- GitHub Issues contains the migration issue and BL-11…BL-17 with their full bodies, labels,
  and the `Blocked by:` line on BL-15; `docs/issues.md` maps every legacy BL id to an issue
  number and, once a PR exists, to its PR number.
- `BACKLOG.md` is the stub; `docs/DONE.md` carries the frozen note; the workflow test fails if
  an open `## BL-` item is added back to `BACKLOG.md`.
- The migration PR title matches `chore(#1): …`, its body contains `Closes #1`, both
  `test` and `pr-lint` are green, and it lands as exactly one squash commit on `main`.
- `pr-lint` rejects a title without a scope on an issue-required type, with an unknown type,
  with an uppercase/empty summary, with a branch that does not match the title's issue number,
  or with a missing `Closes #N`; it accepts the examples in this document and the no-issue
  `docs:`/`chore:` forms.
- `npm test` on Node 22 passes with the new tests; `npm run verify` and
  `npm run verify:services` pass in CI.
- The local MCP server connects without a VPN; `api.githubcopilot.com` is no longer in the
  configuration; no token appears in the repository or its history.
- A user who reads only `docs/manuals/git-workflow.ru.md` can create an issue, branch, PR and
  squash merge without asking anyone.
- The merge rule is explicit: 0 required approvals, the agent merges after CI via the API, and
  it waits for the user's “merge” comment on `status: needs-human` PRs and destructive channel
  data. Destructive channel data always waits for an explicit yes.

## Security and rollback

- The PAT lives in the Windows user environment, never in a file inside the repository. The
  fine-grained token is limited to this one repository and to the permissions above. Rotate it
  before the expiry date; revoking it does not affect the git remote (SSH).
- The local MCP binary is downloaded from the official `github/github-mcp-server` release. The
  install step records the version and, when the release publishes checksums, compares the
  SHA256 before first use.
- If the MCP server is unavailable, the `gh` CLI with the same PAT is the fallback. If the
  GitHub API itself is unreachable, work pauses; the issues remain on GitHub and the last
  `BACKLOG.md` is in git history. A GitLab mirror is not part of this design; it would need its
  own design because issue/PR copy is lossy.
- If the ruleset blocks a legitimate merge, fix the PR or temporarily allow a bypass in the
  ruleset UI, then restore it. Do not disable the ruleset permanently.
- If the user later wants a different id scheme or convention, `check-pr.mjs` and the manual
  are the two places to change; no history rewrite is needed.

## What is left to the builder

- Exact YAML of the issue forms and the PR template (the sections are fixed above).
- Exact `ci.yml` job names (`test`, `pr-lint`) and the order of enabling the required checks
  (after the first CI run).
- The body of `scripts/check-pr.mjs` and its test cases (the accepted examples and rules are
  fixed above).
- The exact wording of the Russian manual and the English original.
- Label creation via the MCP `labels` toolset or the UI.
- The exact `docs/issues.md` table links and the issue-creation commands for the seven legacy
  items.
