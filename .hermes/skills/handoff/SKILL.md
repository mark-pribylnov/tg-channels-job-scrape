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
