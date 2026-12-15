# Local setup: MTProto keys and the session (Windows)

Read this before walking a partner through `node start.mjs --login`. Every pitfall below
already cost a real session on 2026-12-13.

## Where the values live

- `TG_API_ID` / `TG_API_HASH` are **environment variables**. The CLI only reads them; it
  never writes them anywhere. Store them once per Windows user (below) instead of retyping
  them in every session.
- The session file is `%LOCALAPPDATA%\auto-job-search\telegram.session`
  (override with `TG_SESSION_PATH`). It stays outside the repository.
- The resolved-invite cache is `invites.json` next to the session.

## Public groups

Public groups with a username (for example `@front_end_jobs`) have no web preview.
With these keys and a saved session, `start.mjs` reads their history over MTProto
without joining the group. Without the keys or the session, such groups are skipped
with a reason and every other channel is still downloaded. There is no extra setup:
the same keys and the `TG_SESSION_PATH` override apply.

## Set up once (recommended)

```powershell
[Environment]::SetEnvironmentVariable("TG_API_ID", "1234567", "User")
[Environment]::SetEnvironmentVariable("TG_API_HASH", "0123456789abcdef0123456789abcdef", "User")
```

This writes the pair to your Windows user profile (`HKCU\Environment`). It survives
reboots and is inherited by **new** terminals, so one command is enough for good. Open a
new PowerShell window afterwards. If you do not want them stored permanently, use the
per-session `$env:` form instead (see the pitfalls).

## Pitfalls

1. **`$env:X = '...'` in the shell does not write any file.** It sets the variable in the
   current PowerShell process and nothing else. If you then open a helper file, you see
   whatever was saved earlier — for this repo that was the documentation's **sample**
   pair (`1234567` / `0123…cdef`), not the real one. Write the file explicitly
   (`Set-Content`/`Add-Content`) or edit it in Notepad.
2. **The sample values look valid, so the CLI cannot detect them.** `1234567` and
   `0123456789abcdef0123456789abcdef` pass every shape check; Telegram answers
   `API ID invalid. (caused by auth.SendCode)`, which reads like a user mistake. Before
   blaming the user, check shapes only (never print the values): api_id 7–8 digits,
   api_hash exactly 32 hex characters, **both from the same app** on my.telegram.org.
3. **Here-strings pasted into a terminal are unreliable.** `@'` … `'@` requires the closing
   marker alone at the start of a line; terminals paste it with `>>` prompts or join lines,
   and the command "succeeds" while the file keeps its old content. Prefer
   `notepad "$env:TEMP\opencode\tg-env.ps1"` — no quoting, nothing to mangle.
4. **WSL is the wrong shell here.** The session path, the worktree and these docs are
   Windows paths; WSL would run another Node with another home directory, and the CLI would
   never see that session.
5. **Login input is masked on purpose.** Since 2026-12-13 the prompt prints one `*` per
   character (`renderHiddenInput`), with an explicit hint line. Before that it echoed
   nothing at all, and a partner reasonably reported "I cannot type anything". If someone
   says that again, ask whether stars appear before debugging stdin.
6. **The login code usually arrives inside Telegram**, in the service chat «Telegram», not
   by SMS — and SMS from Telegram to some numbers (e.g. `+375`) is simply blocked. The
   prompt names the delivery type and accepts `resend` to ask for another channel.
7. **The service chat also holds *web* login codes for my.telegram.org**, with the wording
   «Web login code … log in on my.telegram.org». Seeing one there proves the account and
   the chat work, but it is **not** the code for `node start.mjs --login`: the client code
   is a separate message, arrives at the moment of the request, and can land in the service
   chat of a *different* signed-in device (e.g. Telegram Desktop). A refused `resend`
   («The login code cannot be resent») means Telegram offered no alternative channel for
   that request; wait a minute and start `--login` again instead of asking for a resend.
   When the code simply never shows up, skip it: `node start.mjs --login-qr` shows a QR to
   scan in an already signed-in Telegram app (Settings → Devices → Link Device), and no
   phone code is involved at all.

## Commands

After the one-time setup above (or with the per-session `$env:` variant):

```powershell
node start.mjs --login
node start.mjs --login-qr                 # if the phone code never arrives
```

Expected output of `--login`: the prompts and one line `Сессия сохранена: <path>`.
Anything else on stdout is a bug — the package's own log is silenced at ERROR level.

## Remove the stored values

```powershell
[Environment]::SetEnvironmentVariable("TG_API_ID", $null, "User")
[Environment]::SetEnvironmentVariable("TG_API_HASH", $null, "User")
```

For a full logout also remove the session and the invite cache (both outside the repo):

```powershell
Remove-Item "$env:LOCALAPPDATA\auto-job-search\telegram.session" -ErrorAction SilentlyContinue
Remove-Item "$env:LOCALAPPDATA\auto-job-search\invites.json" -ErrorAction SilentlyContinue
```

Open a new terminal after changing environment variables.
