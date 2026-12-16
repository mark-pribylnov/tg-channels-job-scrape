# GitHub workflow: issues, branches, pull requests

How changes are tracked and merged in this repository. GitHub Issues is the tracker and
`main` is protected; there is no local backlog file.

## Why this workflow

- One ID per task: the GitHub issue number `#N`. Branches, commit/PR titles and the PR body
  all use it; there is no second `BL-*` or `CS-*` id for new work.
- Every change, even a typo, goes through a branch and a pull request. A PR shows the diff and
  the explanation; the squash merge leaves exactly one commit per task on `main`.
- The PR body closes the linked issue with `Closes #N` when it is merged into `main`.
- CI runs `test` and `pr-lint` on Node 22; the ruleset "No push to main" rejects direct pushes.

## One-time setup (already done on this machine)

1. **Fine-grained PAT** (`mark-pribylnov/tg-channels-job-scrape` only): Contents read/write,
   Issues read/write, Pull requests read/write, Actions read; no Administration. Store it in
   the Windows user environment, never in the repository:
   ```powershell
   $secure = Read-Host "Paste GitHub token" -AsSecureString
   $token = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
   [Environment]::SetEnvironmentVariable('GITHUB_PERSONAL_ACCESS_TOKEN', $token, 'User')
   Remove-Variable token, secure
   ```
2. **Local MCP server** instead of the blocked Copilot endpoint: the official
   `github-mcp-server.exe` v2.3.0 in `%LOCALAPPDATA%\auto-job-search\bin\`, started through
   the `github-mcp.cmd` wrapper, which reads `GITHUB_PERSONAL_ACCESS_TOKEN` from the user
   environment. The global `opencode.jsonc` points `mcp.servers.github` at that wrapper with
   `stdio --toolsets context,repos,issues,pull_requests,actions,labels`.
3. **Verify**:
   ```powershell
   $h = @{ Authorization = "Bearer $env:GITHUB_PERSONAL_ACCESS_TOKEN"; 'User-Agent' = 'opencode' }
   (Invoke-RestMethod -Headers $h https://api.github.com/user).login
   opencode mcp list
   ```
   Expected: `mark-pribylnov`, and `github connected`.

No VPN is used: the server talks to `api.github.com`, not `api.githubcopilot.com`. If the
local server fails but the token works, the GitHub CLI (`gh issue`, `gh pr`) with the same
PAT is the fallback.

## Issue policy

| Type | Issue |
|---|---|
| `feat`, `fix`, `data`, `refactor`, `perf` | required |
| `docs`, `chore`, `test`, `build`, `ci`, `style`, `revert` | optional |

A change that needs discussion or changes behavior/data gets an issue. A typo in the docs can
be a `docs:` PR on a `docs/<slug>` branch with no issue. Labels carry type and area:
`type: feat|fix|docs|chore|data`, `area: channels|services|scraping|workflow`,
`status: blocked|needs-human`. Blocking is recorded with `status: blocked` and a
`Blocked by: #N` line in the issue body; it is not a merge gate.

## Create or pick an issue

Use the **Task** or **Bug** issue template; a new issue has a plain descriptive title and its
number `#N` is the only id. The migrated items keep `BL-11`…`BL-17` in their titles as
historical aliases (see `docs/issues.md`). Milestones are optional groups with a progress bar;
they block nothing.

## Branch and worktree

From a clean `main`:

```powershell
git switch main
git pull
git worktree add ../auto-job-search-worktrees/<slug> -b <type>/<N>-<slug> main
npm ci
```

With an issue: `feat/7-bot-start-check`, `fix/12-contact-page-recheck`,
`docs/18-services-manual`. Without an issue: `docs/fix-readme-typo`, `chore/update-gitignore`.
One issue = one branch = one PR = one worktree. If `main` moved, `git fetch origin` and
`git rebase origin/main`; `git push --force-with-lease` if the branch was already pushed.

## Commit and PR titles

```
<type>(#<issue-number>): <imperative summary>   # issue-linked PR
<type>: <imperative summary>                    # trivial docs/chore/... without an issue
```

Examples: `feat(#7): send /start through the existing session`,
`fix(#12): treat a Contact page as unverified`, `data(#3): drop seven dead channels`,
`docs: fix the typo in the README`.
Types: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`, `build`, `ci`, `style`,
`revert`, `data`. Summary lowercase, imperative, no trailing period, at most 72 characters
including the prefix. `!` before the colon marks a breaking change: `feat(#7)!: …`.

The PR title becomes the squash commit on `main`; branch commits do not land on `main`
individually. The PR body uses the template and contains `Closes #N` for an issue-linked PR
(multiple: `Closes #7, closes #12`; related only: `Refs #N`). `Closes #N` is the GitHub
closing keyword: on merge into the default branch (`main`) it links the PR to the issue and
closes it. The squash commit is `feat(#7): … (#35)` — issue #7, PR #35.

Local check:

```powershell
node scripts/check-pr.mjs --title "feat(#7): send /start through the existing session" --branch "feat/7-bot-start-check" --body "Closes #7"
```

(`npm run lint:pr` works with `PR_TITLE`/`PR_HEAD_REF`/`PR_BODY`; npm 11 treats `--title` as
its own config, so use `node` for the flag form.) The check validates the type, the `#N`
scope, the branch `<type>/<N>-<slug>`, `Closes #N`, and that issue `#N` exists, is open and is
not a pull request.

## Open a pull request

Push the branch and open the PR with the GitHub MCP tools (or the GitHub UI). The title is
the commit title; the body follows `.github/pull_request_template.md` and ends with
`Closes #N`. Add the labels from the issue. If the PR closes a legacy BL item, add the PR
number to its row in `docs/issues.md` with a commit pushed to the same PR.

CI runs two required checks on Node 22:

- `test` — `npm ci`, `npm test`, `npm run verify`, `npm run verify:services`;
- `pr-lint` — the title, branch, `Closes #N` and the issue state.

The workflow runs on `opened`, `edited`, `synchronize` and `reopened`, so editing the title or
body re-runs `pr-lint`. Fix failures by pushing to the branch or editing the PR; do not merge
a red PR.

## Merge and clean up

There are 0 required approvals. The agent squash-merges through the GitHub API/MCP
(`merge_pull_request` with `merge_method: squash`) after both checks are green, and waits for
the user's "merge" comment on `status: needs-human` PRs and destructive `channels.json`
changes. It waits for CI because CI is a clean Ubuntu/Node 22 checkout with `npm ci` (the
local machine runs Node 23, where the test runner is intermittently flaky), because branch
protection rejects a merge until the checks pass, and because `pr-lint` and the green checks
are the public record on the PR.

Cleanup from the main checkout:

```powershell
git switch main
git pull --ff-only
git worktree remove ../auto-job-search-worktrees/<slug>
git branch -D <type>/<N>-<slug>
```

The issue closes automatically through `Closes #N`; delete the remote branch after the merge.

Cleanup is not limited to your own branch: short branch and worktree lists are the only
reliable way to avoid working in the wrong checkout. A branch is stale when its work is
already on `main`. A squash merge creates no shared commit, so `git branch --merged` does
not list a merged branch; compare content instead — an empty `git diff main <branch>` means
the branch is already on `main`. Delete stale local branches (`git branch -D <branch>`),
stale remote branches (`git push origin --delete <branch>`), merged worktrees
(`git worktree remove <path>`) and an empty worktree directory a harness left behind (for
example `~/.local/share/opencode/worktree/`). Do this at session start and after every
merge:

```powershell
git fetch origin --prune
git worktree list          # only the main checkout should be left
git branch -a              # delete branches whose diff against main is empty
git diff main <branch>     # empty output = the branch is already on main
```

## Agent status messages and handoffs

Every assistant message that ends a turn starts with one status line:

- `WAIT — ...` — work is still running in the background; do not close the session, another
  message will follow.
- `YOUR TURN — ...` — the agent needs your answer or decision; name the question and list
  the options with what each means.
- `DONE — ... You can close this session.` — the feature is finished: the PR is
  squash-merged, the linked issue is closed, the worktree is removed, the branch is
  deleted, `git status` is clean on `main`, no background work is still running and no
  question is open. A merge with cleanup or a review still running gets `WAIT`; `DONE`
  comes only after everything is actually finished.

When you ask for a handoff to continue in a new session, the `handoff` skill
(`.opencode/skills/handoff/SKILL.md`) reads the real `git worktree list` state and posts
the eight blocks in order: Worktree, Branch, Issue / PR, Already done, Start, Commands,
Human approval, Finish. It is not run automatically after plan approval.

## Project skills in Hermes Agent

The repository's project skills live in two places with the same content:

| Path | Agent |
| --- | --- |
| `.opencode/skills/` | OpenCode and other tools that read this directory |
| `.hermes/skills/` | Hermes Agent |

Hermes Agent only loads project skills from a repository it trusts. Trust this repository
once, from inside the checkout (in a worktree pass the path as well) and then start Hermes
in that directory:

```powershell
hermes skills trust
# or, from any directory:
hermes skills trust C:/Users/marug/Documents/MY_FILES/AUTO_JOB_SEARCH
```

Trusted paths are stored in `skills.trusted_project_dirs` in `~/.hermes/config.yaml`
(`%LOCALAPPDATA%/hermes/config.yaml` on Windows). Trust is per checkout, so a new
worktree needs its own `hermes skills trust <path>`; `hermes skills untrust` revokes it.
Skill loading is per session: start Hermes inside the checkout (or a directory below it)
to see the skills. The banner lists how many project skills loaded; `hermes skills list`
does not show project skills, use the skills shown to the agent instead.

`.gitignore` ignores everything under `.hermes/` except `.hermes/skills/`, so Hermes
session files and caches never reach git while the skill text does.

When a project skill changes, update the `.opencode/skills/` file and its `.hermes/skills/`
copy in the same commit; they carry the same instructions for the two agents.

## Protected `main`

Ruleset **No push to main** (Settings → Rules → Rulesets), target `main`:

- Bypass list **empty** — the rulesets form of "do not allow bypassing"; even the owner cannot
  push directly.
- Require a pull request before merging, **Required approvals: 0** (GitHub does not let an
  account approve its own PR; a 1-approval rule with an empty bypass list would block every
  merge).
- Allowed merge methods: **Squash only**.
- Require linear history; Restrict deletions; Block force pushes.
- Require status checks to pass: `test` and `pr-lint`. The checks can only be selected after
  the workflow has run on a PR at least once; open the first PR, wait for CI, then add them.
- Leave signed commits, code scanning, code quality, coverage and deployments off.

Repository Settings → General → Pull Requests: allow **squash merging** only; disable merge
commits and rebase merging; enable **Automatically delete head branches**.

## Troubleshooting

| Symptom | What to do |
|---|---|
| `api.github.com` returns 401/403 | Token missing, expired or scoped to another repo. Recreate the PAT, set `GITHUB_PERSONAL_ACCESS_TOKEN`, verify with the `/user` command above. |
| `opencode mcp list` shows no github or disconnected | Check the binary path in `opencode.jsonc`, the `github-mcp.cmd` wrapper, and that the user env variable exists. Restart the OpenCode service if the config uses `{env:GITHUB_PERSONAL_ACCESS_TOKEN}` instead of the wrapper. |
| Push to `main` rejected (`protected branch`, `Changes must be made through a pull request`) | You are on `main`. Create a branch/worktree and open a PR — this is the rule working. |
| Branch is behind `main` | `git fetch origin`, `git rebase origin/main`; `git push --force-with-lease`. |
| `test` is red | Run `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, `npm run verify:services` locally; fix and push. |
| `pr-lint` is red | Read the listed errors: title format, `#N` scope, branch name, missing `Closes #N`, or the issue is closed/missing. Edit the title/body or branch to re-run. |
| Check names cannot be added to the ruleset | No PR has run the workflow yet. Open the first PR, let CI run, then add `test` and `pr-lint`. |
| npm warns `Unknown cli config "--title"` | npm 11 parses the flags as its own config. Call `node scripts/check-pr.mjs --title …` directly or use the `PR_TITLE`/`PR_HEAD_REF`/`PR_BODY` env vars. |

## Quick reference

| Task | Command |
|---|---|
| Start | `git worktree add ../auto-job-search-worktrees/<slug> -b <type>/<N>-<slug> main` |
| Tests (Node 22) | `npx -y node@22 scripts/run-tests.mjs` |
| Verify data | `npm run verify` |
| Verify services | `npm run verify:services` |
| Check PR locally | `node scripts/check-pr.mjs --title "…" --branch "…" --body "Closes #7"` |
| Push | `git push -u origin <type>/<N>-<slug>` |
| Merge | GitHub MCP `merge_pull_request`, `merge_method: squash` |
| Cleanup | `git worktree remove …`, `git branch -D …` |
