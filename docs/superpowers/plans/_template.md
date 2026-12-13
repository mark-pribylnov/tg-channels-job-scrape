# <Feature> Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** <one sentence describing what this builds>

**Architecture:** <2–3 sentences about the approach>

**Tech Stack:** <languages, libraries, test runner; no new dependency unless the spec says so>

**Spec:** `docs/superpowers/specs/<YYYY-MM-DD>-<feature>-design.md`

**Worktree:** `<absolute path created for this feature>`
**Branch:** `<feature/<slug>>`

## Status and Decisions

| Decision | Status | Human approval / owner |
|---|---|---|
| <decision taken in the design> | confirmed | — |
| <decision still waiting on the human partner> | open | explicit user approval before Task <N> |

Status values: `confirmed`, `proposed`, `open`. An `open` decision is a stop sign: do not
implement past it; ask the human partner and record the answer here.

## Global Constraints

- <project-wide requirement with the exact value: version floor, naming rule, copy rule>
- <what must not change: runtime format, public CLI, data file shape>

## Review Focus

<The five input classes or failure modes the spec implies but no task's tests exercise,
most likely first. Each line names the input/condition and the behaviour a reasonable
person expects; the owning task gets the test that pins it.>

## Tasks

### Task 1: <component name>

**Files:**
- Create: `<exact/path>`
- Modify: `<exact/path>:<lines>`
- Test: `<exact/path>`

**Interfaces:**
- Consumes: <exact signatures from earlier tasks>
- Produces: <names, parameters, return types that later tasks rely on>

- [ ] **Step 1: Write the failing test**

```js
// test name and assertions, with the spec's exact values
```

- [ ] **Step 2: Run it and verify it fails**

Run: `<command>`
Expected: `<failure>`

- [ ] **Step 3: Implement <exact signature> in <file>**

<one line on the approach when the signature and tests leave a choice>

- [ ] **Step 4: Run it and verify it passes**

Run: `<command>`
Expected: `PASS`

- [ ] **Step 5: Commit**

```bash
git add <files>
git commit -m "<type>: <imperative summary>"
```

---

## Handoff

- **Worktree:** `<absolute path>`
- **Branch:** `<branch>`
- **Start with:** Task 1; merge current `main` first if it moved.
- **Commands:** `<the exact test/verify/refresh commands>`
- **Expected output:** `<counts or strings that mean success>`
- **Human approval:** `<decisions that still need the human partner>`
- **Files touched:** `<files the next agent will change>`
