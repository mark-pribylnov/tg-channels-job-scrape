# GitHub Issues, PR-only flow and protected `main` — implementation plan

> **For agentic workers:** execute the tasks in order. Steps use checkbox (`- [ ]`) syntax.
> Every repo change happens on the worktree branch; never commit on `main`.

**Goal:** make GitHub Issues the only source of open work, route every change through a
branch and a pull request, land one squash commit per task on a protected `main`, and make
the GitHub API reachable from Belarus through the local `github-mcp-server` without a VPN.

**Architecture:** the local GitHub MCP server (v2.3.0, stdio, fine-grained PAT) talks to
`api.github.com`. Issues use templates and labels; branches carry the GitHub issue number;
PR titles follow `<type>(#<issue>): <summary>`; `Closes #N` in the PR body closes the linked
issue. A `pr-lint` CI job checks the title, branch and linked issue; `test` runs the suite on
Node 22. The migration PR creates the GitHub side (labels, issues BL-11…BL-17 and the
migration issue), replaces `BACKLOG.md` with a stub, freezes `docs/DONE.md`, adds
`docs/issues.md`, the workflow manual, `AGENTS.md`/`README.md` updates and tests.

**Tech Stack:** Node 22 LTS, `node:test`, GitHub Actions, PowerShell on Windows, GitHub REST
API via `fetch`, official `github-mcp-server` v2.3.0. No new npm dependencies.

**Spec:** `docs/superpowers/specs/2026-12-14-github-workflow-design.md`

**Issue:** `#1` — Move task tracking to GitHub Issues and require a PR for every change.
Legacy issues: BL-11 `#2`, BL-12 `#3`, BL-13 `#4`, BL-14 `#5`, BL-15 `#6`, BL-16 `#8`,
BL-17 `#9` (`docs/issues.md`; BL-16 and BL-17 were added on `main` in `0f3a9fb` before the
migration). PR `#7` is the migration PR.
**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\github-workflow`
**Branch:** `chore/1-github-workflow` (renamed in Task 1; `N` in the steps below is `1`)

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| GitHub only; no GitLab/Gitea copy; no VPN | confirmed | — |
| Local `github-mcp-server` + fine-grained PAT, no Administration | confirmed | user creates the PAT and sets `GITHUB_PERSONAL_ACCESS_TOKEN` in Task 1 |
| One ID: GitHub issue number `#N`; no new `BL-*`/`CS-*`; legacy BL only in migrated issue titles and `docs/issues.md` | confirmed 2026-12-14 (Q1) | — |
| Issues required for `feat`/`fix`/`data`/`refactor`/`perf`; optional for `docs`/`chore`/`test`/`build`/`ci`/`style`/`revert` | confirmed 2026-12-14 (Q2) | — |
| Every change through branch + PR; no direct commits to `main` | confirmed; ruleset active | ruleset "No push to main" |
| PR title/commit: `<type>(#N): <summary>` or `<type>: <summary>`; `Closes #N` in PR body | confirmed | — |
| Squash merge only; 0 approvals; agent merges via GitHub API after CI; waits on `status: needs-human` and destructive channel data | confirmed | — |
| `docs/DONE.md` frozen; `BACKLOG.md` stub; `docs/issues.md` only for legacy BL-11…BL-17 | confirmed | — |
| Milestones omitted; blocking via `status: blocked` + `Blocked by:` line, no merge gate | confirmed | — |
| Ruleset: user adds `test` and `pr-lint` as required checks after the first CI run | open | user, Task 4 |
| The review file `2026-12-14-github-workflow-review.md` is a review aid, not committed | confirmed | — |

## Global Constraints

- No direct commits to `main`; work only on `chore/<N>-github-workflow`. The ruleset is
  active and the bypass list is empty.
- Commit/PR titles: `<type>(#N): <summary>` for issue-linked work; `<type>: <summary>` for
  optional-issue types without an issue. Types: `feat`, `fix`, `docs`, `test`, `chore`,
  `refactor`, `perf`, `build`, `ci`, `style`, `revert`, `data`. Summary lowercase, imperative,
  no trailing period, max 72 chars including the prefix.
- Issues required for `feat`, `fix`, `data`, `refactor`, `perf`. Optional types with a scope
  use the same rules. `Closes #N` in the PR body for every issue-linked PR.
- No new npm dependencies. `check-pr.mjs` uses Node built-ins only.
- `npm test`, `npm run verify`, `npm run verify:services` must pass on Node 22 in CI.
- Do not change `start.mjs`, `usage()` or the scraper CLI contract tests.
- Do not commit the PAT, `.env` or the review file. The PAT lives in the Windows user
  environment; `.gitignore` gains `.env`, `.env.*`, `*.token`, `github.token`.
- User-facing docs: Russian in the existing voice; `docs/manuals/en/git-workflow.en.md` is the
  English original, `docs/manuals/git-workflow.ru.md` is written from its points. Both keep the
  same sections, commands and facts.
- The seven legacy BL issue bodies are copied from `BACKLOG.md` verbatim, minus the
  `**Status:** open` line; add a `Blocked by: BL-12, BL-13, BL-14` line to BL-15. BL-16 and
  BL-17 arrived on `main` in `0f3a9fb` before the migration and are migrated too. Do not
  rewrite their scope or acceptance criteria.
- Do not commit the design/review docs until their content is final; the design doc is
  committed in Task 4 with the rest of the branch (it is already in the worktree).

## Review Focus

1. **PR title parser edge cases:** `docs(#18): …` (optional type with issue) vs `docs: …`
   (no issue); `!` breaking marker; `#N` inside the summary must not be mistaken for the
   scope; summary length counts the whole prefix; `BL-12` must be rejected as a scope.
2. **Branch/body consistency:** branch type equals title type; issue number in the branch
   equals the scope; `Closes` inside HTML comments must not satisfy the check; a different
   issue number in `Closes` must fail; multiple closing keywords (`Closes #7, closes #12`)
   must satisfy issue #7 and not accidentally match #8.
3. **Issue lookup in `pr-lint`:** the number exists, is an issue not a PR, and is open; the
   API call must send `Authorization` and `User-Agent`; a 404/401 must fail with a clear
   message; local runs without `GITHUB_TOKEN` must skip the API with a warning, not crash.
4. **CI environment:** Node 22 on Ubuntu, `npm ci` from the lockfile, the quoted test glob,
   `npm run verify` and `npm run verify:services`. `pr-lint` must run on `opened`, `edited`,
   `synchronize`, `reopened` so a title/body edit re-runs it.
5. **Migration state:** `BACKLOG.md` stub has no `## BL-` headings; `docs/DONE.md` has the
   frozen note and no BL-11…BL-17; `docs/issues.md` maps all seven legacy ids to existing
   issue URLs and never claims open/closed; `tests/workflow.test.mjs` fails if an open item
   is added back to `BACKLOG.md`.

## Tasks

### Task 0: Prepare the worktree

**Files:** no repo changes.

- [ ] **Step 1: Install dependencies in the worktree**

  Run: `npm ci` in
  `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\github-workflow`
  Expected: `node_modules` exists; no lockfile changes.

- [ ] **Step 2: Baseline tests on Node 22**

  Run: `npx -y node@22 scripts/run-tests.mjs`
  Expected: 307 tests, 0 failures (current baseline; the number grows after Task 2/3).
  Also run `npm run verify` and `npm run verify:services`: both OK.

### Task 1: Access, labels, issues, branch rename

**Files (outside the repository):** `%LOCALAPPDATA%\auto-job-search\bin\github-mcp-server.exe`,
Windows user environment `GITHUB_PERSONAL_ACCESS_TOKEN`, global
`C:\Users\marug\.config\opencode\opencode.jsonc`.

- [ ] **Step 1 (human): create the fine-grained PAT and set the environment variable**

  Open the prefilled token page:
  `https://github.com/settings/personal-access-tokens/new?name=auto-job-search-mcp&description=Local+MCP+for+tg-channels-job-scrape&target_name=mark-pribylnov&expires_in=90&contents=write&issues=write&pull_requests=write&actions=read`
  Set Repository access → Only select repositories → `mark-pribylnov/tg-channels-job-scrape`,
  confirm the four permissions, generate, and paste the token into:

  ```powershell
  $secure = Read-Host "Paste GitHub token" -AsSecureString
  $token = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
  [Environment]::SetEnvironmentVariable('GITHUB_PERSONAL_ACCESS_TOKEN', $token, 'User')
  Remove-Variable token, secure
  ```

  Do not send the token in chat. It is stored in the Windows user environment, not in the
  repo.

- [ ] **Step 2: Verify the token reaches `api.github.com`**

  In a fresh shell (or after reloading the environment):

  ```powershell
  $h = @{ Authorization = "Bearer $env:GITHUB_PERSONAL_ACCESS_TOKEN"; 'User-Agent' = 'opencode' }
  (Invoke-RestMethod -Headers $h https://api.github.com/user).login
  ```

  Expected: `mark-pribylnov`. A 401/403 means the token is wrong or the env var is not set;
  stop and fix that before touching MCP.

- [ ] **Step 3: Download the local MCP binary**

  ```powershell
  $dir = "$env:LOCALAPPDATA\auto-job-search\bin"
  New-Item -ItemType Directory -Force $dir | Out-Null
  $zip = Join-Path $env:TEMP 'github-mcp-server_Windows_x86_64.zip'
  Invoke-WebRequest -Uri 'https://github.com/github/github-mcp-server/releases/download/v2.3.0/github-mcp-server_Windows_x86_64.zip' -OutFile $zip
  Expand-Archive -Path $zip -DestinationPath $dir -Force
  & "$dir\github-mcp-server.exe" --help | Select-Object -First 20
  ```

  Expected: the binary exists and `--help` lists `stdio`, `--toolsets`, `--read-only`.
  If the release publishes a checksum file, compare the SHA256 before first use; record the
  version `v2.3.0` in the manual.

- [ ] **Step 4: Replace the remote GitHub MCP entry with the local server**

  Edit the global `opencode.jsonc` carefully, preserving everything else. Replace the
  disabled remote `github` entry with:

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

  Environment variables set after OpenCode started are not visible to the running service;
  restart it with `opencode service restart` (or restart the app). Then run
  `opencode mcp list` and check `github` is connected.

- [ ] **Step 5: Verify the MCP tools and read the repository**

  Use the MCP tools to call `get_me` (or `context_get_me`) and list issues for
  `mark-pribylnov/tg-channels-job-scrape`. Expected: login `mark-pribylnov`, zero issues.
  If the server is not exposed under the expected names, list the tools available for the
  server and use those names.

- [ ] **Step 6: Create labels (idempotent)**

  Create (or verify) these repository labels: `type: feat`, `type: fix`, `type: docs`,
  `type: chore`, `type: data`, `area: channels`, `area: services`, `area: scraping`,
  `area: workflow`, `status: blocked`, `status: needs-human`, `priority: high`. Use the MCP
  `labels` toolset or the REST API `POST /repos/{owner}/{repo}/labels`. Expected:
  `list_labels` returns all twelve with distinct colors and descriptions.

- [ ] **Step 7: Create the migration issue first**

  Create an issue titled exactly:
  `Move task tracking to GitHub Issues and require a PR for every change`
  Labels: `type: chore`, `area: workflow`. Body: a short task template with Motivation
  (link the design/plan), Scope (GitHub Issues + PR-only flow, templates, CI, docs), and
  Acceptance criteria (reference the design's acceptance criteria). Record its number as
  `N` (expected `#1`). No milestone.

- [ ] **Step 8: Create the legacy issues BL-11…BL-17**

  Create issues in order, titles exactly as in `BACKLOG.md` (keeping the `BL-xx — ` prefix):
  `BL-11 — Automatic freshness for channels.json without manual review`,
  `BL-12 — Check that a bot actually answers and can be used`,
  `BL-13 — Follow the channel a service links to, judge its rhythm and derive the role`,
  `BL-14 — Language and education filter before the human gate`,
  `BL-15 — Review the remaining service candidates in batches`,
  `BL-16 — Pick a local AI-usage analytics tool that reads native OpenCode sessions`,
  `BL-17 — Learn the shape of a real engineering day from 2026-12-13`.
  Body: the corresponding `BACKLOG.md` section verbatim, minus the `**Status:** open` line.
  BL-16 and BL-17 were added on `main` in `0f3a9fb`; read their sections from
  `git show origin/main:BACKLOG.md` (or `0f3a9fb`) if the worktree's `BACKLOG.md` is already
  the stub. Labels: BL-11 `type: feat`, `area: channels`; BL-12/13/14 `type: feat`,
  `area: services`; BL-15 `type: chore`, `area: services`, `status: blocked`, and add the
  line `Blocked by: BL-12, BL-13, BL-14` at the top of the body; BL-16 `type: feat`,
  `area: workflow`; BL-17 `type: docs`, `area: workflow`. Record the seven issue numbers.

- [ ] **Step 9: Rename the branch to carry the migration issue number**

  Run in the worktree: `git branch -m chore/<N>-github-workflow`
  Expected: `git branch --show-current` prints `chore/<N>-github-workflow`.

### Task 2: `check-pr.mjs`, templates and CI

**Files:**
- Create: `scripts/check-pr.mjs`
- Create: `tests/commit-convention.test.mjs`, `tests/pr-lint.test.mjs`
- Create: `.github/pull_request_template.md`
- Create: `.github/ISSUE_TEMPLATE/task.yml`, `.github/ISSUE_TEMPLATE/bug.yml`,
  `.github/ISSUE_TEMPLATE/config.yml`
- Create: `.github/workflows/ci.yml`
- Modify: `package.json` (add `lint:pr` script only; no dependencies)

**Interfaces:**
- `scripts/check-pr.mjs` exports `parseTitle(title)` → `{ ok, type, issue, breaking, summary, errors }`
  and `validatePullRequest({ title, branch, body, issueState })` → `{ ok, errors }`,
  and a CLI entry that reads `--title`, `--branch`, `--body-file` or env
  `PR_TITLE`/`PR_HEAD_REF`/`PR_BODY`; when `GITHUB_TOKEN` and `GITHUB_REPOSITORY` are set,
  it also calls `GET /repos/{repo}/issues/{n}` to check the issue exists, is an issue (no
  `pull_request` field) and is open.
- `package.json` script: `"lint:pr": "node scripts/check-pr.mjs"`.

- [ ] **Step 1: Write the failing tests**

  In `tests/commit-convention.test.mjs` cover the parser: accepts
  `feat(#7): send /start through the existing session`, `fix(#12)!: treat a Contact page as
  unverified` (breaking), `docs: fix the typo in the README`, `chore: update .gitignore`,
  `docs(#18): explain the services directory`; rejects `feat: missing issue`,
  `feature(#7): unknown type`, `feat(#7): Add uppercase`, `feat(#7): ends with period.`,
  `feat(BL-12): legacy scope`, `feat(#7): ` (empty), a summary over 72 chars total.
  In `tests/pr-lint.test.mjs` cover: `feat(#7)` + `feat/7-bot-start-check` + body
  `Closes #7` passes; branch `feat/8-…` fails; branch `fix/7-…` fails; body without
  `Closes` fails; `Closes #8` fails; `Closes #7` inside an HTML comment fails;
  `Closes #7, closes #12` passes; no-scope `docs: …` + `docs/fix-readme-typo` + body
  without `Closes` passes; `docs(#18): …` requires `Closes #18`; issueState variants:
  open issue passes, closed issue fails, a PR number fails, missing issue fails.
  Use dependency injection for the issue lookup so tests never touch the network.

- [ ] **Step 2: Run the tests and verify they fail**

  Run: `npx -y node@22 --test tests/commit-convention.test.mjs tests/pr-lint.test.mjs`
  Expected: FAIL because `scripts/check-pr.mjs` does not exist.

- [ ] **Step 3: Implement `scripts/check-pr.mjs`**

  No dependencies. Rules:
  - Types: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`, `build`, `ci`,
    `style`, `revert`, `data`.
  - Required-issue types: `feat`, `fix`, `data`, `refactor`, `perf`.
  - Title: `<type>(#<n>): <summary>` or `<type>: <summary>`; optional `!` before `:`;
    summary starts with a lowercase letter, no trailing period, total length ≤ 72.
  - If scope `#n`: branch must match `^<type>/<n>-[a-z0-9][a-z0-9-]*$`; body (HTML
    comments stripped) must contain a closing keyword for `#n` (`closes|fixes|resolves`,
    case-insensitive); issue `#n` must be open and not a PR (when the API check is active).
  - If no scope: the type must be one of the optional-issue types; branch must match
    `^<type>/[a-z0-9][a-z0-9-]*$`; no closing keyword is required.
  - CLI prints each error on its own line and exits 1; success prints `pr-lint: OK` and
    exits 0. If `GITHUB_TOKEN` is missing in local mode, print a warning that the issue
    existence check is skipped (tests and local runs stay offline).

- [ ] **Step 4: Run the tests and verify they pass**

  Run: `npx -y node@22 --test tests/commit-convention.test.mjs tests/pr-lint.test.mjs`
  Expected: PASS.

- [ ] **Step 5: Add the PR and issue templates**

  `.github/pull_request_template.md`: Summary, Why, Changes, Tests (`npm test` on Node 22,
  `npm run verify`, `npm run verify:services`), `Closes #` (with a comment to remove the
  line when the PR has no issue), and a checklist (focused diff, docs updated, no secrets).
  `.github/ISSUE_TEMPLATE/task.yml`: fields Summary, Motivation, Scope, Acceptance
  criteria, Related, Decisions. `bug.yml`: What happens, Expected, Steps, Evidence.
  `config.yml`: keep blank issues enabled for quick chores; add a link to the workflow
  manual.

- [ ] **Step 6: Add `.github/workflows/ci.yml`**

  Triggers: `pull_request` with `types: [opened, edited, synchronize, reopened]` and
  `push` to `main`. Permissions: `contents: read`, `issues: read`, `pull-requests: read`.
  Jobs: `test` (Ubuntu, Node 22, npm cache, `npm ci`, `npm test`, `npm run verify`,
  `npm run verify:services`) and `pr-lint` (`if: github.event_name == 'pull_request'`,
  Ubuntu, Node 22, `node scripts/check-pr.mjs` with `PR_TITLE`, `PR_HEAD_REF`, `PR_BODY`,
  `GITHUB_TOKEN`, `GITHUB_REPOSITORY` from the event).

- [ ] **Step 7: Run the full suite locally**

  Run: `npx -y node@22 scripts/run-tests.mjs` and the two verify commands.
  Expected: all tests pass; verify OK. Commit this task on the branch, e.g.
  `test(#<N>): pin PR title and linked-issue rules`, `ci(#<N>): run tests and pr-lint on
  pull requests`, `chore(#<N>): add issue and PR templates`.

### Task 3: Migrate the docs and the backlog state

**Files:**
- Modify: `AGENTS.md`, `README.md`, `docs/DONE.md`
- Replace: `BACKLOG.md` (stub)
- Create: `docs/issues.md`, `docs/manuals/en/git-workflow.en.md`,
  `docs/manuals/git-workflow.ru.md`
- Create: `.opencode/skills/github-production-workflow/SKILL.md` (the project skill —
  this repo's conventions; see Task 3 Step 8)
- Replace: `tests/backlog.test.mjs` with `tests/workflow.test.mjs`
- Modify: `.gitignore` (`.env`, `.env.*`, `*.token`, `github.token`)
- Commit: `docs/superpowers/specs/2026-12-14-github-workflow-design.md`,
  `docs/superpowers/plans/2026-12-14-github-workflow.md` (this plan)

- [ ] **Step 1: Write `tests/workflow.test.mjs` first**

  Tests that pin: `BACKLOG.md` has no `## BL-` headings and contains
  `https://github.com/mark-pribylnov/tg-channels-job-scrape/issues` and a link to
  `docs/issues.md`; `docs/DONE.md` contains the frozen note and does not contain BL-11…BL-17
  headings; `docs/issues.md` has a row for each BL-11…BL-17 with a GitHub issue URL and a
  PR cell that is `—` or a PR URL; `.github/pull_request_template.md` contains `Closes #`;
  `.github/workflows/ci.yml` contains `node-version: 22`, `npm test`, `npm run verify`,
  `npm run verify:services`, `pr-lint`, `check-pr.mjs`; `AGENTS.md` contains the no-direct-
  main rule, the required/optional type lists, the branch patterns and
  `docs/issues.md`; both workflow manuals exist and contain `Closes #`, `pr-lint`,
  `GITHUB_PERSONAL_ACCESS_TOKEN`; `tests/backlog.test.mjs` no longer exists.

- [ ] **Step 2: Run it and see it fail**

  Run: `npx -y node@22 --test tests/workflow.test.mjs`
  Expected: FAIL (stub/manual/AGENTS not updated yet).

- [ ] **Step 3: Write the migration state**

  - `docs/issues.md`: title, a two-line intro (legacy ids only; new work uses the issue
    number), the table with the seven BL-11…BL-17 rows and the actual issue numbers from
    Task 1; PR column `—`.
  - `BACKLOG.md`: the stub text from the design.
  - `docs/DONE.md`: add the frozen note under the intro (2026-12-14, link to
    `docs/issues.md`); leave all existing entries intact.
  - Delete `tests/backlog.test.mjs`.

- [ ] **Step 4: Update `AGENTS.md`**

  Replace “Backlog is open work only” with “Open work is GitHub Issues; `BACKLOG.md` is a
  stub”. Add: no direct commits to `main`; issue policy; branch and commit/PR convention;
  the PR lifecycle (`worktree → branch → commits → push → PR with Closes #N → CI → squash
  merge via API → pull main → remove worktree → delete branch`); 0 approvals and the merge
  wait rule; the “Before you merge” checklist; conflict hotspots (`channels.json`,
  `README.md`, `docs/issues.md`, `docs/DONE.md`, `docs/manuals/channel-classification.ru.md`);
  handoff section includes the issue number, branch, PR and worktree. Remove the “docs-only
  changes may go directly on `main`” exception. Keep the worktree rules and the style rules.

- [ ] **Step 5: Write the workflow manual (English first, then Russian)**

  `docs/manuals/en/git-workflow.en.md`: sections One-time setup (PAT, local MCP, verify),
  Issues (when required, labels, blocking), Branch and worktree, Commit and PR titles, Open
  a PR (`Closes #N`), CI checks, Squash merge via API, Cleanup, Protected `main` ruleset,
  Troubleshooting (401/403, MCP not connected, red CI, protected branch, branch behind,
  checks not selectable before first run), Quick reference. Commands must be
  copy-pasteable in PowerShell. Then write `docs/manuals/git-workflow.ru.md` in Russian from
  those points, same sections/commands/facts (not a sentence-by-sentence translation).

- [ ] **Step 6: Update `README.md`**

  Add `docs/manuals/git-workflow.ru.md` and `docs/issues.md` to the docs table (the table
  around line 770) and a short paragraph that work is tracked in GitHub Issues and lands
  through pull requests. Do not change CLI sections.

- [ ] **Step 7: Update `.gitignore` and run the full suite**

  Add `.env`, `.env.*`, `*.token`, `github.token`. Run
  `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, `npm run verify:services`.
  Expected: all pass, including `tests/secrets-ignore.test.mjs` and the new
  `tests/workflow.test.mjs`. Commit the docs and tests on the branch, e.g.
  `docs(#<N>): migrate the backlog to issues and document the PR flow`,
  `test(#<N>): pin the migrated workflow state`.

- [ ] **Step 8: Add the project skill**

  Create `.opencode/skills/github-production-workflow/SKILL.md` with this repo's
  conventions (single `#N` id, types, issue policy, branch/commit/PR formats, `Closes #N`,
  CI checks, local MCP path, cleanup commands) and a pointer to
  `docs/manuals/git-workflow.ru.md`. Its `description` should fire when the agent makes any
  change in this repository. It is committed as part of this PR; the global
  `github-production-workflow-setup` skill (in `~/.config/opencode/skills`) is the
  generic "offer to set up" version for other, not-yet-configured repositories and is
  not part of this PR.

### Task 4: Open the PR, run CI, enable required checks, merge and clean up

- [ ] **Step 1: Final local checks**

  In the worktree: `git status --short` (only intended files; the review file must not be
  staged), `git diff --check`, the Node 22 test suite and both verify scripts. Expected:
  clean, all pass.

- [ ] **Step 2: Push and open the PR via MCP**

  ```powershell
  git push -u origin chore/<N>-github-workflow
  ```

  Create the PR with the MCP tool: title
  `chore(#<N>): move task tracking to GitHub Issues and require PRs`, body with Summary,
  Why, Changes, Tests and `Closes #<N>`, labels `type: chore`, `area: workflow`. Expected:
  PR number `P`; the issue's Development sidebar shows the PR (via `Closes`).

- [ ] **Step 3: Wait for CI and fix failures**

  Watch the PR checks with the MCP `actions`/`pull_requests` tools. Expected: `test` and
  `pr-lint` both green. If `pr-lint` fails, fix the title/body/branch (title or body edits
  re-run it because `edited` is in the trigger). If `test` fails, fix and push to the same
  branch.

- [ ] **Step 4 (human): add the required checks to the ruleset**

  After the first CI run, the check names exist. In the ruleset **No push to main**:
  enable **Require status checks to pass**, add `test` and `pr-lint`, keep “Require
  branches to be up to date”, and save. Confirm to the agent. (The agent does not have
  `Administration` permission; this is a UI step.)

- [ ] **Step 5: Squash merge via MCP**

  Call `merge_pull_request` with `merge_method: squash` (title = PR title; the default
  squash commit is `chore(#<N>): … (#P)`). Delete the remote branch. Expected: one new
  commit on `main`; issue `#N` is closed automatically.

- [ ] **Step 6: Clean up the local worktree and branch**

  From the main checkout:

  ```powershell
  git switch main
  git pull --ff-only
  git worktree remove ..\auto-job-search-worktrees\github-workflow
  git branch -D chore/<N>-github-workflow
  ```

  Verify `git log --oneline -1` is `chore(#<N>): … (#P)`, `git status` is clean, issue `#N`
  is closed, and BL-11…BL-17 remain open. The review file is not in the repo.

- [ ] **Step 7: Record the result**

  Update the inventory of states if needed (e.g., `docs/issues.md` PR column for BL items is
  still `—` until each gets its PR; that is correct). The migration is done when `main` has
  the squash commit, the issue is closed, CI was green, the ruleset requires `test` and
  `pr-lint`, and the worktree/branch are removed.

## Handoff

- **Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\github-workflow`
- **Branch:** `chore/<N>-github-workflow` (rename from `chore/github-workflow` in Task 1)
- **Start with:** Task 0. The PAT step (Task 1 Step 1) is the only human prerequisite before
  the agent can create issues.
- **Commands:** `npm ci`; `npx -y node@22 scripts/run-tests.mjs`; `npm run verify`;
  `npm run verify:services`.
- **Expected output:** tests pass (≥307, growing with the new tests); both verify scripts
  print `OK`; PR checks `test` and `pr-lint` are green; the squash commit on `main` is
  `chore(#<N>): move task tracking to GitHub Issues and require PRs (#P)`; issue `#N` is
  closed.
- **Human approval:** PAT creation (Task 1), ruleset required checks after the first CI run
  (Task 4). Everything else is confirmed by the user 2026-12-14.
- **Files touched:** `.github/ISSUE_TEMPLATE/*`, `.github/pull_request_template.md`,
  `.github/workflows/ci.yml`, `scripts/check-pr.mjs`, `tests/commit-convention.test.mjs`,
  `tests/pr-lint.test.mjs`, `tests/workflow.test.mjs`, `tests/backlog.test.mjs` (deleted),
  `AGENTS.md`, `README.md`, `BACKLOG.md`, `docs/DONE.md`, `docs/issues.md`,
  `docs/manuals/en/git-workflow.en.md`, `docs/manuals/git-workflow.ru.md`,
  `.opencode/skills/github-production-workflow/SKILL.md`,
  `docs/superpowers/specs/2026-12-14-github-workflow-design.md`,
  `docs/superpowers/plans/2026-12-14-github-workflow.md`, `.gitignore`, `package.json`.
