---
name: explain-plainly
description: Use only when the user explicitly says they did not understand — «не понял», «не понимаю», «что это?», «это что значит», «переведи», "what is …?". Answer plainly and append the term to docs/comprehension-log.md. Do not fire on every mention of a technical term.
---

# Explain plainly

The user asked for a lightweight way to catch jargon and bad translations without
spending context on every turn. This skill runs only on an explicit signal: the user says
they did not understand a word, or asks what it means.

## Steps

1. **Answer plainly first, in the user's language.** Say what the thing is, what it does
   and what it does not do. Do not introduce new jargon; if a word is unavoidable, define
   it in the same sentence.
2. **Redo the work with the clearer wording.** The correction must stick in the actual
   text, not only in the explanation.
3. **Append one line to `docs/comprehension-log.md`.** (Hermes: the project copy of
   this skill lives in `.hermes/skills/explain-plainly/SKILL.md`; `.opencode/skills/`
   is the same text for OpenCode.) One row per event; this is a
   learning signal, not a transcript.

## The log row

Columns, in this order: `date`, `the phrase that failed`, `where it appeared`,
`what it actually meant`, `plain Russian`, `plain English`, `what to say next time`.

- Copy the existing table header and separator; do not invent columns.
- `date` is `YYYY-MM-DD`. The failed phrase goes in backticks.
- Keep the row short: no message transcripts, no invite links with tokens, no phone
  numbers, no secrets.
- Read only the last few rows before appending — never load the whole log.

## Rules

- This is not a glossary and not a translation service for every term. Fire only on the
  explicit signals above.
- If the user corrects a translation, record the wording they prefer and use it in later
  text.
- If the same word keeps coming back, the fix belongs in the docs or in AGENTS.md style,
  not in another log row.
