# Agent status messages and the handoff skill — design

**Date:** 2026-12-15
**Status:** approved by the user 2026-12-15
**Issue:** `#19` — Show clear agent status and add a handoff skill
**Worktree:** `C:\Users\marug\Documents\MY_FILES\auto-job-search-worktrees\19-agent-status-handoff-skill`
**Branch:** `feat/19-agent-status-handoff-skill`
**Plan:** `docs/superpowers/plans/2026-12-15-agent-status-and-handoff-skill.md`

## Decisions and human approval

| Decision | Status | Human approval / owner |
|---|---|---|
| Every assistant message that ends a turn starts with one of three status lines: `WAIT`, `YOUR TURN`, `DONE`. | confirmed by the user 2026-12-15 | — |
| When work is still running after a merge, the agent sends an explicit `WAIT` message and a separate `DONE` message later (option B). | confirmed by the user 2026-12-15 | — |
| The rules are plain text in the repository `AGENTS.md` and the global `~/.config/opencode/AGENTS.md`, pinned by a repository test (option A). | confirmed by the user 2026-12-15 | — |
| No automatic handoff after plan approval; superpowers skills are not edited and sessions may continue in the same session. | confirmed by the user 2026-12-15 | — |
| The handoff procedure moves out of `AGENTS.md` into a `handoff` skill, available in this repository and globally; it runs only when the user asks for a handoff. | confirmed by the user 2026-12-15 | — |
| Exact status wording and the placement of the completion facts under the `DONE` rule. | confirmed by the user 2026-12-15 (design approved) | — |
| Global files under `~/.config/opencode/` are edited directly (outside git); repository copies are committed through a PR. | confirmed by the user 2026-12-15 (design approved) | — |

## Intent and why

Two failures in the agentic workflow:

1. The agent sent "the whole-branch review is still running ... once it returns I'll do
   cleanup" and "two things remain" after the PR was already merged. The user had no
   spinner in the UI, saw the merged PR, and reasonably thought the feature was finished.
   The agent must always make the next state unmistakable: wait for the agent, answer or
   decide something, or the feature is done and the session can be closed.
2. `AGENTS.md` had a long "Handoffs between sessions" section, but the handoff format had
   to be followed every time a handoff was requested. The user wants the procedure in a
   skill that fires only on "make a handoff", so the planning session can continue under
   superpowers when no handoff is requested and the user does not have to repeat the
   handoff requirements.

## Goals

- Every final message of an agent turn carries one of `WAIT`, `YOUR TURN`, `DONE`, with a
  concrete next step.
- `DONE` is reserved for a finished feature with nothing running in the background.
- The same status rules apply in this repository and in every project under the user's
  OpenCode setup.
- A user asking for a handoff gets the full, real-state handoff in chat from a skill, in
  this repository and in every project.
- Superpowers skills (brainstorming, writing-plans, executing-plans,
  subagent-driven-development, etc.) stay untouched.

## Non-goals and anti-goals

- No change to the scraper CLI, data files, or the GitHub PR workflow itself.
- No enforcement of a new session after plan approval; the agent may implement in the
  same session when superpowers takes it there.
- No plugin, hook, or script that parses chat messages.
- No automatic handoff message after plan approval.

## Constraints

- `AGENTS.md` must stay the repository's user/agent instruction file; the existing tests
  `tests/workflow.test.mjs` pin its wording and must be updated in the same change.
- Global files (`~/.config/opencode/AGENTS.md`, `~/.config/opencode/skills/handoff/SKILL.md`)
  are outside the repository and cannot be covered by CI; they are kept in step with the
  repository copies.
- The handoff skill must derive state from real git output, never from memory.
- User-facing docs stay in English (`AGENTS.md`, skills) and the workflow manuals keep the
  existing English/Russian pair.

## Approaches considered

1. **Text rules in both `AGENTS.md` files, plus a repository test (chosen).**
   Always loaded, no new machinery, works in every project; the trade-off is reliance on
   the agent following instructions.
2. **Separate skills for the status protocol and the handoff, with an `AGENTS.md` pointer.**
   Skills load only when their description matches the current task; the status rule must
   apply to every turn, so it may not fire. Rejected.
3. **An OpenCode plugin or a message-format checker.** Could enforce messages mechanically,
   but chat output is not a file and this needs harness-specific code. Rejected as too
   heavy.

## Design

### 1. Status protocol (both `AGENTS.md` files)

Every assistant message that ends a turn starts with exactly one status line, using one
of these forms:

```
WAIT — <what is still running and what happens next>
YOUR TURN — <the question or decision, with options and consequences if any>
DONE — <the result>. You can close this session.
```

Rules:

- **WAIT** — work is still running in the background (review, CI, cleanup, another task)
  and the user should not close the session. Name what is still running and that another
  message will follow. Never send an unlabelled "still running" or "almost done" message.
- **YOUR TURN** — the agent cannot continue without the user's answer or decision. State
  the question or decision concretely; if there are options, list what each means. Do not
  start work that depends on the answer.
- **DONE** — the feature is finished and the user may close the session. Allowed only
  when the PR is squash-merged, the linked issue is closed, the worktree is removed, the
  branch is deleted, `git status` is clean on `main`, no background work is still running,
  and no question is open. Include the short completion facts: squash commit hash and
  title; issue and PR numbers with the `Closes #` link; passed checks (`test`, `verify`,
  `verify:services`, `pr-lint`); worktree removed and branch deleted; `git status` clean
  on `main`.
- After a merge, if cleanup or a review is still running, send `WAIT`; send `DONE` only
  when everything is actually finished.
- The repository copy lives in `AGENTS.md`; the global copy lives in
  `~/.config/opencode/AGENTS.md` with the same three labels and rules (skills and
  commands are referred to generically there).

### 2. Remove the handoff section from `AGENTS.md`

Delete the whole `## Handoffs between sessions` section, including `### Handoff after plan
approval` and `### Completion report after squash merge`. The completion facts move under
the `DONE` rule above. The plan template's `## Handoff` section and the "fill in its
handoff section" line in `Specs and decisions` stay: they describe the written plan
document, not a chat handoff.

### 3. New `handoff` skill (repository and global)

Add `.opencode/skills/handoff/SKILL.md` and
`~/.config/opencode/skills/handoff/SKILL.md`. Both have frontmatter `name: handoff` and a
description that triggers when the user asks for a handoff to continue in a new session.
The skill is not invoked automatically after plan approval.

The skill carries the procedure previously in `AGENTS.md`:

- Start from real output, never from memory: `git worktree list`,
  `git -C <worktree> status --short`, `git -C <worktree> log --oneline -3`.
- Post the blocks in this order in the chat:
  **Worktree**, **Branch**, **Issue / PR**, **Already done**, **Start**, **Commands**,
  **Human approval**, **Finish** — with the same meaning and requirements as the removed
  `AGENTS.md` section (absolute worktree path from `git worktree list`; branch and base
  commit; issue and open PR if any; commits already in the worktree; first task and rebase
  if `main` moved; exact test/verify/data commands with expected output; every open
  decision and who must answer it; the acceptance line that closes the item).
- If the worktree is gone or the branch is already merged, say so instead of handing over
  a path that does not exist; do not post a handoff for merged work.
- The repository skill names this repository's commands (`npx -y node@22 scripts/run-tests.mjs`,
  `npm run verify`, `npm run verify:services`) and GitHub Issue/PR references; the global
  skill says "the project's issue/PR tracker if it has one" and "the project's documented
  test, verify and refresh commands" so it works in any project.
- `AGENTS.md` "Where the procedures live" gains a pointer to
  `.opencode/skills/handoff/SKILL.md`; the global `AGENTS.md` does not need a handoff
  section beyond the skill being discoverable.

### 4. Docs and tests

- `tests/workflow.test.mjs`: replace the test that expects the old handoff/completion
  headings with tests that pin:
  - `AGENTS.md` contains the three status labels and the `DONE` conditions;
  - `AGENTS.md` no longer contains `## Handoffs between sessions`;
  - `.opencode/skills/handoff/SKILL.md` exists and contains the trigger, the real-state
    commands, and the eight handoff blocks.
- `docs/manuals/en/git-workflow.en.md` gets a short section on the agent status lines and
  the handoff skill; `docs/manuals/git-workflow.ru.md` is written from those points in
  Russian (same sections and facts). `.opencode/skills/github-production-workflow/SKILL.md`
  notes the status protocol and the handoff skill.

## Acceptance criteria

- In this repository and globally, every final agent message starts with `WAIT`,
  `YOUR TURN`, or `DONE`; `DONE` is not sent while any background task, cleanup, or
  question remains.
- `AGENTS.md` has no handoff section; the procedure lives in the `handoff` skill in the
  repository and globally.
- Asking "make a handoff" in this repository or another project produces the full
  eight-block handoff from real git output, without the user restating the fields.
- Superpowers skill files are unchanged.
- `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, and `npm run verify:services`
  pass, and the repository change lands through an issue, branch, and PR with `Closes #`.
