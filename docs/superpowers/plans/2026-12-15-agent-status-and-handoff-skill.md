# Agent status messages and handoff skill — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** make every agent turn end with an explicit `WAIT`, `YOUR TURN`, or `DONE`
status line in this repository and globally, and move the requested handoff procedure
into a `handoff` skill.

**Architecture:** plain instruction text in the repository `AGENTS.md` and the global
`~/.config/opencode/AGENTS.md`; the handoff procedure lives in
`.opencode/skills/handoff/SKILL.md` and `~/.config/opencode/skills/handoff/SKILL.md`.
Repository wording is pinned by `tests/workflow.test.mjs`. Existing superpowers skills
are not edited.

**Tech Stack:** Markdown instructions, Node 22 `node:test`, existing repository
workflow. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-15-agent-status-and-handoff-skill-design.md`

**Issue:** `#19` — Show clear agent status and add a handoff skill
**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\19-agent-status-handoff-skill`
**Branch:** `feat/19-agent-status-handoff-skill`

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| Three status lines: `WAIT`, `YOUR TURN`, `DONE`; separate `WAIT` then `DONE` after a merge. | confirmed 2026-12-15 | — |
| Rules are plain text in repo and global `AGENTS.md`, pinned by a repo test (option A). | confirmed 2026-12-15 | — |
| No automatic handoff after plan approval; superpowers skills untouched. | confirmed 2026-12-15 | — |
| Handoff procedure moves to a `handoff` skill in repo and globally; runs only when the user asks. | confirmed 2026-12-15 | — |
| Delete `## Handoffs between sessions` from repo `AGENTS.md`; completion facts move under `DONE`. | confirmed 2026-12-15 | — |
| Global files are edited directly outside git; repo copies go through this PR. | confirmed 2026-12-15 | — |

## Global Constraints

- No direct commits to `main`; work only on `feat/19-agent-status-handoff-skill`. The
  repository PR title is `feat(#19): show agent status and add handoff skill`, branch
  `feat/19-agent-status-handoff-skill`, body contains `Closes #19`.
- Do not edit superpowers skill files (the npm package path under
  `C:\Users\marug\.cache\opencode\npm\...`).
- No changes to the scraper CLI, data files, `start.mjs`, or `usage()`.
- No new dependencies.
- `AGENTS.md`, skills and the English manual are written in English. The Russian
  `docs/manuals/git-workflow.ru.md` is written from the English points, not sentence by
  sentence, with the same sections, commands and facts; keep the labels `WAIT`, `YOUR
  TURN`, `DONE` and the skill name `handoff` as-is.
- Repository checks: `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`,
  `npm run verify:services` must pass.
- Global paths: `C:\Users\marug\.config\opencode\AGENTS.md` (currently empty) and
  `C:\Users\marug\.config\opencode\skills\handoff\SKILL.md` (directory to create). These
  are outside the repository and are not committed.
- The design doc and this plan are already untracked in the worktree; commit them with
  Task 1.

## Review Focus

1. **Every turn ends with a label:** `AGENTS.md` must require a status line on every
   assistant message that ends a turn, not only on completion reports; Task 1 test pins
   the three labels and the `DONE` conditions.
2. **Merge before cleanup/review is finished:** the rule must explicitly say send `WAIT`
   and a separate `DONE` later; Task 1 test pins `if cleanup or a review is still
   running, send \`WAIT\``.
3. **Global setup drift:** global files are outside git and can be forgotten or contain
   repo-specific commands; Task 3 verification checks both global files exist, contain the
   three labels/eight blocks, and the global skill has no `npx -y node@22` command.
4. **Handoff requested for already-merged work or a missing worktree:** the skill must say
   so instead of handing over a nonexistent path; Task 2 test pins `branch is already
   merged`.
5. **A project without GitHub or this repo's scripts:** the global handoff skill must use
   the project's own tracker/commands rather than this repository's names; Task 3 checks
   generic wording and no repo-specific command.

---

### Task 1: Agent status protocol in repository `AGENTS.md`

**Files:**
- Modify: `AGENTS.md` (delete `## Handoffs between sessions` through the end of the file; add `## Agent status messages`; add a pointer in "Where the procedures live")
- Test: `tests/workflow.test.mjs:105-111`
- Commit: `docs/superpowers/specs/2026-12-15-agent-status-and-handoff-skill-design.md`, `docs/superpowers/plans/2026-12-15-agent-status-and-handoff-skill.md`

**Interfaces:**
- Consumes: the design in `docs/superpowers/specs/2026-12-15-agent-status-and-handoff-skill-design.md` §Design 1 and 2.
- Produces: `AGENTS.md` headings `## Agent status messages` and the pointer string
  `.opencode/skills/handoff/SKILL.md`; Task 2 tests the pointer, Task 4 docs repeat the
  status labels.

- [ ] **Step 1: Replace the old handoff test with two failing tests**

In `tests/workflow.test.mjs`, replace the test starting at line 105
(`test('AGENTS.md separates the plan-approval handoff from the post-merge completion report', ...)`)
with:

```js
test('AGENTS.md defines the three agent status lines and the DONE conditions', async () => {
  const text = await read('AGENTS.md');
  assert.match(text, /^## Agent status messages$/m);
  assert.match(text, /`WAIT — <what is still running and what happens next>`/);
  assert.match(text, /`YOUR TURN — <the question or decision, with options and consequences if any>`/);
  assert.match(text, /`DONE — <the result>\. You can close this session\.`/);
  assert.match(text, /Name what is still running/);
  assert.match(text, /another message will follow/);
  assert.match(text, /squash-merged/);
  assert.match(text, /linked issue is closed/);
  assert.match(text, /worktree is removed/);
  assert.match(text, /branch is deleted/);
  assert.match(text, /`git status` is clean on `main`/);
  assert.match(text, /no background work is still\s+running/);
  assert.match(text, /no question is open/);
  assert.match(text, /if cleanup or a review is still running, send `WAIT`/);
});

test('AGENTS.md no longer carries the handoff section and points at the handoff skill', async () => {
  const text = await read('AGENTS.md');
  assert.doesNotMatch(text, /^## Handoffs between sessions$/m);
  assert.doesNotMatch(text, /^### Handoff after plan approval$/m);
  assert.doesNotMatch(text, /^### Completion report after squash merge$/m);
  assert.match(text, /\.opencode\/skills\/handoff\/SKILL\.md/);
  assert.match(text, /not run automatically after plan approval/);
});
```

- [ ] **Step 2: Run the workflow test and verify the new tests fail**

Run: `npx -y node@22 --test tests/workflow.test.mjs`
Expected: FAIL on the two new tests (missing `## Agent status messages`, old handoff
headings still present).

- [ ] **Step 3: Replace the handoff section in `AGENTS.md`**

Delete everything from `## Handoffs between sessions` to the end of `AGENTS.md` and put
this section there instead:

```markdown
## Agent status messages

Every assistant message that ends a turn starts with one status line. The user must always
know whether to wait, answer something, or close the session:

- `WAIT — <what is still running and what happens next>` — work continues in the
  background (review, CI, cleanup, another task). The user does not need to do anything;
  another message will follow. Name what is still running. Never send an unlabelled
  "still running" or "almost done" message.
- `YOUR TURN — <the question or decision, with options and consequences if any>` — the
  agent cannot continue without the user's answer or decision. State the question or
  decision concretely and list what each option means. Do not start work that depends on
  the answer.
- `DONE — <the result>. You can close this session.` — the feature is finished. Use only
  when the PR is squash-merged, the linked issue is closed, the worktree is removed, the
  branch is deleted, `git status` is clean on `main`, no background work is still
  running, and no question is open. Include the short completion facts: the squash commit
  hash and title; the issue and PR numbers with the `Closes #` link; the checks that
  passed (`test`, `verify`, `verify:services`, `pr-lint`); the worktree removed and the
  branch deleted; `git status` clean on `main`.

After a merge, if cleanup or a review is still running, send `WAIT`; send `DONE` only
when everything is actually finished.

When the user asks for a handoff for a new session, use the `handoff` skill
(`.opencode/skills/handoff/SKILL.md`). It is not run automatically after plan approval.
```

In the `## Where the procedures live` bullet list, add after the project workflow skill
bullet:

```markdown
- Handoff for a new session: `.opencode/skills/handoff/SKILL.md` (run only when the
  user asks for a handoff).
```

Keep the `Specs and decisions` sentence about the plan template's handoff section as it
is.

- [ ] **Step 4: Run the workflow test and verify it passes**

Run: `npx -y node@22 --test tests/workflow.test.mjs`
Expected: PASS (all workflow tests pass).

- [ ] **Step 5: Commit**

```powershell
git add AGENTS.md tests/workflow.test.mjs docs/superpowers/specs/2026-12-15-agent-status-and-handoff-skill-design.md docs/superpowers/plans/2026-12-15-agent-status-and-handoff-skill.md
git commit -m "docs(#19): add agent status protocol to AGENTS.md"
```

---

### Task 2: Repository handoff skill

**Files:**
- Create: `.opencode/skills/handoff/SKILL.md`
- Test: `tests/workflow.test.mjs`

**Interfaces:**
- Consumes: the pointer in `AGENTS.md` from Task 1
  (`.opencode/skills/handoff/SKILL.md`) and the block names fixed in the design.
- Produces: the `handoff` skill with a `name: handoff` frontmatter and the eight block
  labels; Task 4's workflow skill points to the same file.

- [ ] **Step 1: Add the failing handoff-skill test**

Append to `tests/workflow.test.mjs`:

```js
test('the handoff skill reads real git state and posts the eight blocks', async () => {
  const text = await read('.opencode/skills/handoff/SKILL.md');
  assert.match(text, /^name: handoff$/m);
  assert.match(text, /when the user asks for a handoff/i);
  assert.match(text, /not run automatically after\s+plan approval/i);
  assert.match(text, /git worktree list/);
  assert.match(text, /git -C <worktree> status --short/);
  assert.match(text, /git -C <worktree> log --oneline -3/);
  for (const block of ['Worktree', 'Branch', 'Issue / PR', 'Already done', 'Start', 'Commands', 'Human approval', 'Finish']) {
    assert.match(text, new RegExp(`\\*\\*${block}:\\*\\*`), `missing ${block} block`);
  }
  assert.match(text, /npx -y node@22 scripts\/run-tests\.mjs/);
  assert.match(text, /npm run verify/);
  assert.match(text, /npm run verify:services/);
  assert.match(text, /branch is already merged/);
});
```

- [ ] **Step 2: Run the workflow test and verify it fails**

Run: `npx -y node@22 --test tests/workflow.test.mjs`
Expected: FAIL because `.opencode/skills/handoff/SKILL.md` does not exist.

- [ ] **Step 3: Create `.opencode/skills/handoff/SKILL.md`**

```markdown
---
name: handoff
description: Use only when the user asks for a handoff to continue the work in a new session (for example "make a handoff", "write a handoff", "handoff for the next session"). Reads real git state and posts the Worktree, Branch, Issue / PR, Already done, Start, Commands, Human approval and Finish blocks in the chat.
---

# Handoff for a new session

Use this skill only when the user asks for a handoff. It is not run automatically after
plan approval, and it does not post a handoff for work that is already merged. The
planning session may continue under superpowers when no handoff is requested.

## Start from real output, never from memory

Worktrees are the hardest thing to keep track of: several exist at once, the harness may
show a different one, and an agent that guesses the path works in the wrong checkout or
in `main`. Run:

```powershell
git worktree list
git -C <worktree> status --short
git -C <worktree> log --oneline -3
```

If the worktree is gone or the branch is already merged, say so instead of handing over
a path that does not exist.

## Post these blocks, in this order

A plan written for another session must be self-contained: the worktree path and branch,
the issue number and PR, the exact commands, the expected counts or output, the open
decisions and who must approve them, and the files the next agent will touch. Never
assume the next session has this conversation, the other agent's context, or an
uncommitted working tree.

- **Worktree:** the absolute path, copied from `git worktree list`. Say explicitly whether
  it exists and is clean, or must be created.
- **Branch:** the branch checked out in that worktree and the commit it is based on.
- **Issue / PR:** the GitHub issue number the branch belongs to and the PR number if one
  is open.
- **Already done:** commits already in the worktree, so the next session does not redo
  them.
- **Start:** the first task number, and `git rebase origin/main` if `main` moved.
- **Commands:** `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`,
  `npm run verify:services` (and the data-refresh command when the task needs one) with
  the expected counts or output.
- **Human approval:** every open decision, who must answer it, and which task it blocks.
- **Finish:** what "done" looks like — the acceptance line that closes the item. Also
  name the files the next agent will touch.
```

- [ ] **Step 4: Run the workflow test and verify it passes**

Run: `npx -y node@22 --test tests/workflow.test.mjs`
Expected: PASS (all workflow tests pass, including the handoff-skill test).

- [ ] **Step 5: Commit**

```powershell
git add .opencode/skills/handoff/SKILL.md tests/workflow.test.mjs
git commit -m "feat(#19): add handoff skill for new sessions"
```

---

### Task 3: Global OpenCode setup

**Files:**
- Modify (outside git): `C:\Users\marug\.config\opencode\AGENTS.md`
- Create (outside git): `C:\Users\marug\.config\opencode\skills\handoff\SKILL.md`

**Interfaces:**
- Consumes: the status wording from Task 1 and the eight-block procedure from Task 2.
- Produces: the same status labels and generic handoff procedure for every project.

- [ ] **Step 1: Write the global `AGENTS.md`**

Put this content in `C:\Users\marug\.config\opencode\AGENTS.md`:

```markdown
## Agent status messages

Every assistant message that ends a turn starts with one status line. The user must always
know whether to wait, answer something, or close the session:

- `WAIT — <what is still running and what happens next>` — work continues in the
  background (review, CI, cleanup, another task). The user does not need to do anything;
  another message will follow. Name what is still running. Never send an unlabelled
  "still running" or "almost done" message.
- `YOUR TURN — <the question or decision, with options and consequences if any>` — the
  agent cannot continue without the user's answer or decision. State the question or
  decision concretely and list what each option means. Do not start work that depends on
  the answer.
- `DONE — <the result>. You can close this session.` — the feature is finished. Use only
  when the work is complete according to the project's definition of done: changes are
  merged, tracked work is closed, cleanup is done, `git status` is clean when the project
  uses git, no background work is still running, and no question is open. Include the
  completion facts that apply: the merged commit hash and title; the issue and PR numbers
  with the closing link; the checks that passed; the cleanup done; `git status` clean.

After a merge, if cleanup or a review is still running, send `WAIT`; send `DONE` only
when everything is actually finished.

When the user asks for a handoff for a new session, use the `handoff` skill.
```

- [ ] **Step 2: Create the global handoff skill**

Create `C:\Users\marug\.config\opencode\skills\handoff\SKILL.md`:

```markdown
---
name: handoff
description: Use only when the user asks for a handoff to continue the work in a new session (for example "make a handoff", "write a handoff", "handoff for the next session"). Reads real git state and posts the Worktree, Branch, Issue / PR, Already done, Start, Commands, Human approval and Finish blocks in the chat.
---

# Handoff for a new session

Use this skill only when the user asks for a handoff. It is not run automatically after
plan approval, and it does not post a handoff for work that is already merged. The
planning session may continue under superpowers when no handoff is requested.

## Start from real output, never from memory

Worktrees are the hardest thing to keep track of: several exist at once, the harness may
show a different one, and an agent that guesses the path works in the wrong checkout or
in the main branch. Run:

```powershell
git worktree list
git -C <worktree> status --short
git -C <worktree> log --oneline -3
```

If the worktree is gone or the branch is already merged, say so instead of handing over
a path that does not exist.

## Post these blocks, in this order

A plan written for another session must be self-contained: the worktree path and branch,
the issue or tracker number and PR, the exact commands, the expected counts or output,
the open decisions and who must approve them, and the files the next agent will touch.
Never assume the next session has this conversation, the other agent's context, or an
uncommitted working tree.

- **Worktree:** the absolute path, copied from `git worktree list`. Say explicitly whether
  it exists and is clean, or must be created.
- **Branch:** the branch checked out in that worktree and the commit it is based on.
- **Issue / PR:** the tracker issue number the branch belongs to and the PR number if one
  is open; write `not tracked` when the project has no issue tracker.
- **Already done:** commits already in the worktree, so the next session does not redo
  them.
- **Start:** the first task number, and `git rebase origin/main` if the main branch moved.
- **Commands:** the project's documented test, verify and data-refresh commands with the
  expected counts or output; read them from the project's docs or plan and do not invent
  them.
- **Human approval:** every open decision, who must answer it, and which task it blocks.
- **Finish:** what "done" looks like — the acceptance line that closes the item. Also
  name the files the next agent will touch.
```

- [ ] **Step 3: Verify the global files**

Run:

```powershell
Select-String -Path "$env:USERPROFILE\.config\opencode\AGENTS.md" -Pattern 'WAIT —','YOUR TURN —','DONE —'
Test-Path "$env:USERPROFILE\.config\opencode\skills\handoff\SKILL.md"
Select-String -Path "$env:USERPROFILE\.config\opencode\skills\handoff\SKILL.md" -Pattern '^\s*-\s+\*\*(Worktree|Branch|Issue / PR|Already done|Start|Commands|Human approval|Finish):\*\*'
Select-String -Path "$env:USERPROFILE\.config\opencode\skills\handoff\SKILL.md" -Pattern 'npx -y node@22'
```

Expected: the three labels are printed; `True` for the skill path; all eight block lines
match; the last command prints nothing (the global skill has no repo-specific command).

No repository commit for this task (the global files are outside git).

---

### Task 4: Workflow docs and project skill

**Files:**
- Modify: `docs/manuals/en/git-workflow.en.md`
- Modify: `docs/manuals/git-workflow.ru.md`
- Modify: `.opencode/skills/github-production-workflow/SKILL.md`
- Test: `tests/workflow.test.mjs`

**Interfaces:**
- Consumes: the status labels and handoff skill from Tasks 1 and 2.
- Produces: both workflow manuals and the project skill describe the same labels, the
  `DONE` conditions, and `.opencode/skills/handoff/SKILL.md`.

- [ ] **Step 1: Add failing doc tests**

In `tests/workflow.test.mjs`, append:

```js
test('both workflow manuals describe the agent status lines and the handoff skill', async () => {
  for (const file of ['docs/manuals/en/git-workflow.en.md', 'docs/manuals/git-workflow.ru.md']) {
    const text = await read(file);
    for (const needle of ['WAIT —', 'YOUR TURN —', 'DONE —', 'handoff']) {
      assert.ok(text.includes(needle), `${file}: missing ${needle}`);
    }
  }
});
```

In the existing `the project skill records the workflow conventions` test, add:

```js
  assert.match(text, /WAIT —/);
  assert.match(text, /handoff/);
```

- [ ] **Step 2: Run the workflow test and verify it fails**

Run: `npx -y node@22 --test tests/workflow.test.mjs`
Expected: FAIL on the new manual test and the project-skill assertions.

- [ ] **Step 3: Update the English manual first**

In `docs/manuals/en/git-workflow.en.md`, add a section before `## Protected \`main\``:

```markdown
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
```

- [ ] **Step 4: Write the Russian manual section from those points**

In `docs/manuals/git-workflow.ru.md`, add the matching section in Russian before the
protected-`main` section. Cover the same facts: the three labels `WAIT — ...`,
`YOUR TURN — ...`, `DONE — ...`; `WAIT` while work is still running and a separate
`DONE` after cleanup/review; `DONE` only when the PR is squash-merged, the issue is
closed, the worktree is removed, the branch is deleted, `git status` is clean on `main`,
nothing is running in the background and no question is open; asking for a handoff uses
the `handoff` skill (`.opencode/skills/handoff/SKILL.md`), which reads real
`git worktree list` state and posts the eight blocks (`Worktree`, `Branch`, `Issue / PR`,
`Already done`, `Start`, `Commands`, `Human approval`, `Finish`); the skill is not run
automatically after plan approval. Keep the heading structure parallel to the English
file.

- [ ] **Step 5: Update the project workflow skill**

In `.opencode/skills/github-production-workflow/SKILL.md`, add before `## Rules`:

```markdown
## Session status and handoffs

Every assistant message that ends a turn starts with `WAIT — ...` (work continues),
`YOUR TURN — ...` (the user must answer or decide), or `DONE — ... You can close this
session.` (`DONE` only after the merge, cleanup, clean `git status` on `main`, and no
background work or open question). When the user asks for a handoff, use the `handoff`
skill (`.opencode/skills/handoff/SKILL.md`); it is not run automatically after plan
approval.
```

- [ ] **Step 6: Run the workflow test and verify it passes**

Run: `npx -y node@22 --test tests/workflow.test.mjs`
Expected: PASS (all workflow tests pass).

- [ ] **Step 7: Commit**

```powershell
git add docs/manuals/en/git-workflow.en.md docs/manuals/git-workflow.ru.md .opencode/skills/github-production-workflow/SKILL.md tests/workflow.test.mjs
git commit -m "docs(#19): document agent status lines and handoff skill"
```

---

### Task 5: Full checks, PR, merge and cleanup

**Files:** no new source files.

**Interfaces:**
- Consumes: all tasks 1–4 committed on `feat/19-agent-status-handoff-skill`.
- Produces: merged PR with `Closes #19`, issue #19 closed, worktree removed, branch
  deleted, clean `main`.

- [ ] **Step 1: Run the full local checks on Node 22**

Run:

```powershell
npx -y node@22 scripts/run-tests.mjs
npm run verify
npm run verify:services
```

Expected: the test suite passes with 0 failures and includes the new workflow tests;
`npm run verify` and `npm run verify:services` pass.

- [ ] **Step 2: Check the PR locally**

Run:

```powershell
node scripts/check-pr.mjs --title "feat(#19): show agent status and add handoff skill" --branch "feat/19-agent-status-handoff-skill" --body "Closes #19"
```

Expected: the check accepts title, branch, body and open issue #19.

- [ ] **Step 3: Rebase, push and open the PR**

Run:

```powershell
git fetch origin
git rebase origin/main
git push -u origin feat/19-agent-status-handoff-skill
```

Open the PR with the GitHub MCP tools (or the GitHub API fallback): title
`feat(#19): show agent status and add handoff skill`; body with Summary / Why / Changes /
Tests and a final `Closes #19` line; labels `type: feat` and `area: workflow`.

- [ ] **Step 4: Wait for CI and squash merge**

Wait for `test` and `pr-lint` to be green; fix failures by pushing to the branch or
editing the PR, not by merging a red PR. Squash-merge via the GitHub MCP/API
(`merge_method: squash`). Confirm issue #19 is closed by the `Closes #19` link.

- [ ] **Step 5: Clean up from `main`**

Run from `C:\Users\marug\Documents\MY_FILES\AUTO_JOB_SEARCH`:

```powershell
git switch main
git pull --ff-only
git worktree remove C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\19-agent-status-handoff-skill
git branch -D feat/19-agent-status-handoff-skill
git status --short
```

Expected: no output from `git status --short` (clean `main`), worktree gone from
`git worktree list`, branch deleted, squash commit on `main`.

- [ ] **Step 6: Report DONE**

Post the completion report starting with `DONE — ... You can close this session.` and
include the squash commit hash and title, issue and PR numbers with `Closes #19`, the
checks that passed, worktree removed/branch deleted, and clean `git status` on `main`.

---

## Handoff

- **Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\19-agent-status-handoff-skill` (exists, clean except the untracked design and plan files)
- **Branch:** `feat/19-agent-status-handoff-skill`, based on `main` at `5db9f36`
- **Issue / PR:** issue `#19`; no PR yet
- **Start with:** Task 1; run `git fetch origin` and `git rebase origin/main` first if `main` moved.
- **Commands:** `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, `npm run verify:services`
- **Expected output:** all tests pass with 0 failures; both verify commands pass; Task 3 global checks print the three labels, `True`, eight block matches, and nothing for `npx -y node@22`.
- **Human approval:** none open; all design decisions confirmed 2026-12-15.
- **Files touched:** `AGENTS.md`, `tests/workflow.test.mjs`, `.opencode/skills/handoff/SKILL.md`, `.opencode/skills/github-production-workflow/SKILL.md`, `docs/manuals/en/git-workflow.en.md`, `docs/manuals/git-workflow.ru.md`, `docs/superpowers/specs/2026-12-15-agent-status-and-handoff-skill-design.md`, `docs/superpowers/plans/2026-12-15-agent-status-and-handoff-skill.md`; outside git: `C:\Users\marug\.config\opencode\AGENTS.md`, `C:\Users\marug\.config\opencode\skills\handoff\SKILL.md`.
