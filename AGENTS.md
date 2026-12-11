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

### Style

- Write user-facing docs in Russian, in the existing README voice.
- Keep command examples copy-pasteable and show the real syntax.
- Never document behavior that does not exist; never ship a command or option that the
  docs do not mention.
