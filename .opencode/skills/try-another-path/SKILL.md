---
name: try-another-path
description: Use when the same approach has failed repeatedly with the same result, when the user says to just mark it as a bug and move on, or when the only remaining fix would make the user do something materially different. Symptoms: "Telegram/API/network bug", "cannot be fixed in code", "known limitation", "blocked", a login/auth/device flow that never completes, repeated identical failures.
---

# Try another path

## Overview

**A repeated failure is evidence about the approach, not a diagnosis.** When the same
attempt fails the same way, more repetition cannot succeed; only a different approach can.
Declaring a bug and moving on without naming alternatives is a guess dressed as a fact.

Two rules:

1. **Before you write a bug / "known limitation" / "blocked" entry, enumerate at least two
   concrete alternative approaches.** A cost or a report is not a root cause.
2. **If an alternative changes what the user must do, offer it as a choice.** Do not
   silently pick the big change for them, and do not silently stop.

**REQUIRED BACKGROUND:** use `systematic-debugging` to find the root cause first. This
skill governs what you do when the cause is "this approach cannot work as designed", or
when the alternative is a big design change.

## When to use

Symptoms that this skill applies:

- The same command / API / flow has failed 2+ times with an identical result and no new
  information.
- "It's a Telegram / API / network / platform bug", "cannot be fixed in code", "known
  limitation", "log it and move on".
- A login, auth, payment, OAuth, or device flow never completes, and the only apparent
  outcome is "blocked".
- The user is frustrated, out of patience, or says "just mark it as a bug".
- The fix you are considering would change what the user has to do (new app, new account,
  manual step, different login method, more money).

Do **not** use this to justify blind retries: the point is a *different* approach, not the
same attempt again.

## Steps

1. **Name the dead end precisely.** What failed, how many times, and was the result
   *identical*? "It doesn't work" is not a dead end; "the same API call returns the same
   error 5 times" is.

2. **Generate alternatives across layers** — not variants of the failing call:
   - **Protocol / API:** a different endpoint, or an alternative auth flow (e.g. QR code
     instead of a phone/SMS code), a different permission scope.
   - **Tool / library:** a different client, the maintained fork, a lower-level call.
   - **Flow / UX:** a manual step, an import/export path, a documented fallback mode.
   - **Account / config:** another credential, a different sender/number, a sandbox.
   - **Data source:** read the same thing a different way.

3. **Classify each alternative:**
   - **Small / contained** (same user actions, you can do it now) → try it.
   - **Big / user-facing** (changes what the user does, costs money, needs their device,
     their account, or their approval) → it is a **choice for the user**, not a decision
     for you.

4. **For a big change, present a short menu with trade-offs** and let the user pick. One
   line each: what it is, what the user would have to do, what it avoids. Offer it even
   when the user just told you to stop — "I'll stop spending on this" and "here is the one
   alternative that would unblock it, if you want it" are compatible. If the user declines,
   stop cleanly.

5. **Only then record the limitation.** Say what you tried, what the alternatives were, and
   which one the user chose or declined. "Blocked / unresolved" is honest; "known bug" is
   not, unless you can point to the defect.

## Rationalization table

| Excuse | Reality |
|---|---|
| "I'll stop as you asked." | Honoring "don't spend more money" ≠ skipping alternatives. Offer the one-line option; the user can decline. |
| "Mark it as a known bug and move on." | Unless you enumerated alternatives, it is a guess. "Blocked" is not a diagnosis. |
| "The user said to move on." | They want the outcome, not necessarily to abandon the goal. Present the alternative, then let them decide. |
| "The implementation is correct, so it's a platform bug." | A correct implementation of a failing approach is still the wrong approach. |
| "There is no more budget." | A cheaper different path (QR login, import, another account) can cost less than repeating the dead end. |
| "I already tried two things." | Two variants of the *same* approach are one approach. Change the layer. |
| "We'll do it later." | A deferred "blocked" entry is the same give-up with a delay; offer the choice now. |

## Red flags — STOP

- Writing "known bug" or "known limitation" without listing alternatives.
- "Try again later", "wait and retry", "increase the timeout" when the failure is identical.
- Deciding a big user-facing change silently.
- Ending with only "blocked / unresolved" and no option for the user.
- Treating the user's resignation as permission to stop thinking.

## Example — the login that never completes

A CLI logs in with a phone number + SMS/app code. Five attempts: no code arrives, `resend`
is refused. The implementation is correct.

- **Wrong:** "Telegram bug, log it as blocked, move on."
- **Right:** the dead end is "phone-code delivery for this account". Alternatives:
  - QR login — the user scans an already-signed-in app; no code is delivered. *(big, user
    action changes → offer it)*
  - Session import — the user pastes a session string from another client. *(big, manual
    step → offer it)*
  - Another account / number. *(big, user action → offer it)*
  - Force SMS / check another device. *(smaller, may still be refused → try or mention)*

Then let the user choose. One of those can close the task; "known bug" cannot.
