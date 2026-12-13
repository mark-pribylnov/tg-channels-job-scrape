# Backlog

Open work only. An item with `Status: done` does not belong here: when its acceptance criteria are
met, move the whole item to `docs/DONE.md` in the same commit and keep its `BL-*` id — the open items
below and the docs refer to finished work by that id. `tests/backlog.test.mjs` fails when a finished
item is left behind, so this is checked, not remembered.

## BL-11 — Automatic freshness for `channels.json` without manual review

**Status:** open
**Added:** 2026-12-13

### Motivation

BL-7 made services check themselves: `scripts/check-services.mjs` rotates over entries every 30
days, records a date, and only two hard failures at least 24 h apart mark a service dead. Channels
have `scripts/check-channels.mjs` and a dated snapshot, but nobody rotates it over stale rows, and
turning a failed check into a drop is still a manual review. The user asked for the same
automatic treatment for `channels.json` (2026-12-13), in a separate item because removing a
channel is destructive and needs its own policy.

### Scope

Rotate `check-channels.mjs` over channels whose check is older than the TTL; record the date and
the reason; after two failed checks at least 24 h apart propose the channel in
`removed-channels.json`; surface the proposal through the same pre-run card, end banner and
`SERVICES-TO-CHECK.md`-style report. Do not remove anything without explicit user approval
(`AGENTS.md`: destructive data changes need it).

### Acceptance criteria

- A channel is checked automatically when its last check is older than the TTL; a fresh channel
  costs no request.
- One failed check never removes a channel; two failures at least 24 h apart produce a proposal
  with the reason and the dates.
- The pre-run card and the end banner show pending channel decisions exactly like services.
- BL-8 false positives are handled: a generic Telegram `Contact` page is not a death sentence.
- `channels.json` is only changed after the user approves; the removal is recorded in
  `removed-channels.json` with the reason.
- README, the channel manual and the usage/README contract tests are updated in the same change.

### Related

- BL-7 — the services check is the reference implementation (`scripts/check-services.mjs`,
  `scripts/service-gate.mjs`).
- BL-8 — false `BROKEN` rows must not become false removals.
- `docs/manuals/channel-review.md` — the current manual procedure.

## BL-12 — Check that a bot actually answers and can be used

**Status:** open
**Added:** 2026-12-13
**Blocks:** BL-15 — the candidate review must not show dead or unusable bots to the human.

### Motivation

The public `t.me/<handle>` card proves that the username exists, not that the bot works. In the
first services review the user found two bots whose card looked fine but which never answered
(`@adtgassetsbot`, `@eth_jobs_bot`), and a third whose first message revealed a different purpose
than the channel bio suggested (`@gamedevjobBot`). A dead or unusable bot must not reach the
catalog, and the user should not be the one who discovers it.

### Decision

**Approved by the user 2026-12-13: use the existing MTProto session to press `/start`.** The
repo already logs in once with `node start.mjs --login` or `--login-qr` and keeps the session
outside the repo (`%LOCALAPPDATA%\auto-job-search\telegram.session`). The user confirmed the
session can be reused and re-created by QR if it expired, so sending `/start` from their account
is allowed. Manual checking and the agent fallback are the last resort, not the default.

Constraints:

- `/start` goes only to bots in the review queue or already approved, never to arbitrary users or
  mass-messaged; respect `FLOOD_WAIT` and the same rate limits the invite reader uses.
- The bot's first message (and what it says about posting a resume/vacancy) is stored on the
  entry with a date; a bot that does not answer after a bounded number of attempts is `stale`.
- The session is the same one the invite reader uses; no new credentials and no second login.
- `--no-service-check` still skips the whole check.
- The agent fallback stays for descriptions that say nothing at all: «в крайнем случае можно и
  с помощью агента запускать, чтобы только в самых крайних случаях он читал описание, понимал,
  стоит ли держать такой канал и какова его тематика» (user, 2026-12-13).

This supersedes the BL-7 spec line «never message the bot» when BL-12 is implemented; the spec
and the manual must be updated in the same change.

### Acceptance criteria

- The checker sends `/start` through the existing session and records the reply, its date and
  whether the bot allows posting a resume/vacancy.
- A bot entry records whether the bot answered, when, and by which method (session, agent, hand).
- A bot that does not answer is `stale`/`dead` with a reason and appears in the report, never
  silently in `SERVICES.md`.
- Rate limits are respected; a `FLOOD_WAIT` is waited out like the invite reader does.
- Tests cover: card exists but bot silent; an answered `/start` recorded; the agent fallback for
  an empty description; a session that is missing or expired (documented reason, no crash).
- The manual explains the session requirement, the reply check and the side effects.

### Related

- BL-7 — bots are first-class services; `scripts/check-services.mjs` owns the card check.
- `docs/superpowers/specs/2026-12-13-services-directory-design.md` — the BL-7 line «never
  message the bot», superseded by this item.

## BL-13 — Follow the channel a service links to, judge its rhythm and derive the role

**Status:** open
**Added:** 2026-12-13
**Blocks:** BL-15 — a silent or off-topic service must be filtered before the human sample.

### Motivation

A bot or site often links to its channel, and that channel tells more than the card: whether it
posts at all, how often, and what it is about. Two review findings: `@FastCodeIM_Bot` lives next
to a channel that posts once every two weeks and does not let a candidate post a vacancy;
`@find_dream_offer_bot` points to a channel with no posts for a year, which means the service is
dead. The user also asked to mark a role (gamedev, embedded, design, 1C) automatically:
`@gamedevHR_bot` is clearly gamedev from its name, its description and `@gamedevjob`.

### Scope

One hop from a service to the channel named in its description or card. Record `linkedChannel`,
`lastPostAt`, `postsPerMonth`, and a `role`/tags guess. A silent channel (no posts for 30 days)
is suspect; 180 days is stale. Show the role in `SERVICES.md`. For ambiguous cases the agent
fallback from BL-12 may read the description and decide.

### Acceptance criteria

- `check-services.mjs` follows one linked channel per service, caches the result, and records the
  last post date and the cadence.
- A service whose channel is silent for 30 days goes to the human list; 180 days marks it stale.
- A role is derived from name, description and the linked channel, stored in the registry and
  shown in `SERVICES.md`; the human can override it.
- No crawling beyond the channel preview; failures are recorded, never fatal.
- Tests cover a live channel, a silent channel, a missing link and a role guess.

### Related

- BL-7 — services registry and check loop.
- BL-12 — the agent fallback for ambiguous descriptions.
- `scripts/fetch-channel-previews.mjs` — the preview fetch already exists.

## BL-14 — Language and education filter before the human gate

**Status:** open
**Added:** 2026-12-13
**Blocks:** BL-15 — courses and Ukrainian-only services must never reach the human sample.

### Motivation

The review showed two systematic misses that a human should never see in a sample:

- **Language:** an on-topic English bot was accepted (`@CryptoJobsListBot`), a Ukrainian-only bot
  was rejected («на украинском тоже не надо»). The catalog is for a Russian-speaking user who
  reads English; Ukrainian-only services are out.
- **Education:** language-learning and course platforms (`BBC Learning English`,
  `@GezelligNederlandsleren_bot`, Stanford AI courses, OpenAI Academy) are not job-search
  services and should be excluded before the sample is built. The user said: «такое надо заранее
  знать и не добавлять в список для проверки».

### Scope

Detect the language from the card/description and store it; never propose a service that is only
in Ukrainian; keep English when the service is on-topic. Exclude language-learning and general
education by keywords and category before the human gate; keep interview prep and career
education. The rules live in `scripts/services-signals.mjs` and are repeated in the manual.

### Acceptance criteria

- `language` is filled from the page/card when possible, and `uk` entries are not proposed.
- Education/language-learning candidates are filtered before the sample; a test covers a course,
  a language app and an interview-prep service.
- English on-topic services still pass.
- The rules and the exclusion list are documented; the sample never shows an education row
  again.
- `npm run verify:services` still passes; no new dependency.

### Related

- BL-7 — the review that produced the rules.
- `docs/manuals/services-directory.md` — where the language rule is stated.

## BL-15 — Review the remaining service candidates in batches

**Status:** open (blocked by BL-12, BL-13, BL-14)
**Added:** 2026-12-13
**Blocked by:** BL-12, BL-13, BL-14. They **must** be done first, not optionally: each removes
candidates the human should never see (dead bots, silent or off-topic channels, courses and
Ukrainian-only services). Reviewing the queue before them would spend the human's attention on
rows the miner itself should have dropped.

### Motivation

BL-7 shipped with the registry, `SERVICES.md`, the automatic check, the gate and the denylist,
but only the first 40-row sample was reviewed. `data/services.json` still holds **246
`candidate` entries** (213 websites, 33 bots; 134 found only in channel bios, 108 only in posts,
4 in both). None of them is published, and a candidate is not a promise: 122 have the guessed
category `other`, and none has a `what` or an `autoChecked` date after the last rebuild. They are
a queue, and the queue needs the same one-time human yes the first 40 got.

The precision measured so far — 6 of 40, 15% — belongs to the rules **before** the vacancy veto.
The current rules have not been measured at all. Leaving 246 entries unlabelled means the next
person cannot tell whether the miner improved or just moved the noise.

### Scope

Start only after BL-12, BL-13 and BL-14 have landed and the queue has been re-mined with their
filters. Then drain the queue in batches of 40, one batch per review session:

1. `node scripts/check-services.mjs --limit 40` — fill names and page descriptions.
2. `node scripts/find-services.mjs --sample 40 --out evidence/services-sample-2.md` — the next
   batch. The sample is the first 40 `candidate` entries in `id` order, so reviewed and rejected
   rows leave the front of the queue.
3. For every non-bot link, fetch the page and write what it actually is next to the row (the
   agent does this; the human does not open 40 links blind). For bots, read the `t.me` card, and
   use BL-12 when it is empty.
4. The human answers «полезно / нет» per row, in the file, with a comment.
5. Useful rows become `verified` with a one-line `what`, `checked` and `autoChecked`; rejected
   rows get `status: "rejected"` with the reason from the comment, and a host/bot entry in
   `evidence/removed-services.json`.
6. Rebuild `SERVICES.md` and update the precision numbers in `evidence/services-mining.md`.

Repeat until the queue is empty or explicitly deferred. A batch that cannot be reviewed now
stays `candidate`; nothing is published without the human yes.

### Acceptance criteria

- BL-12, BL-13 and BL-14 are done, and their filters are applied to the queue before the first
  sample is taken.
- Every batch has a committed sample file with the human verdicts, and the corresponding
  `evidence/services-sample*.json` with `useful` / `not-useful` labels.
- Precision is measured on the current rule set and written to `evidence/services-mining.md`
  together with the batch date and the in-sample limitation.
- Approved rows are `verified` with `what`, `checked`, `autoChecked` and a source; `SERVICES.md`
  is rebuilt and `npm run verify:services` is green.
- Rejected rows never come back: `status: "rejected"` plus the host/bot in
  `evidence/removed-services.json`.
- The queue count in `README.md`/`evidence/` is updated; no stale "246" once the queue changes.
- No network or human action is required for a candidate that has already been decided.

### Related

- BL-7 — the implementation this queue came from (`docs/DONE.md`).
- BL-12 — the `/start` check for bots with an empty card.
- BL-13 — the linked-channel check that may remove some candidates before the human sees them.
- BL-14 — the language/education filter that should shrink the queue first.
- `evidence/services-sample.md`, `evidence/services-mining.md` — the first batch and its numbers.

## BL-16 — Pick a local AI-usage analytics tool that reads native OpenCode sessions

**Status:** open
**Added:** 2026-12-14

### Motivation

The user asked (2026-12-14) for a way to see stats on their own AI usage, like the walkthrough in
`rolling-scopes-school/ai-native`: `test-task/codemie-analytics.md`. That article is built on
`codemie-ai/codemie-code` and its `codemie analytics --report` command, which writes a static
`.html` dashboard plus a `.json` with sessions, turns, tool calls, files changed, tokens and an
estimated cost. The idea is right for this user, the tool is not: CodeMie's analytics reads the
local logs of Claude Code, Codex, Gemini/Antigravity CLI, Copilot CLI and Pi. OpenCode is in
CodeMie's list of agents it can *launch*, but `codemie analytics` only sees OpenCode sessions that
went through `codemie-opencode` (the `codemie opencode-metrics` path). All work in this repository
runs in plain `opencode`, so none of it appears in a CodeMie report, and the user explicitly wants
stats on the sessions they actually run. The ask is also broader than CodeMie: find the tools that
do this, compare them with CodeMie, and choose.

### What already exists on this machine

Measured 2026-12-14, read-only:

- OpenCode keeps everything in one SQLite file,
  `%USERPROFILE%\.local\share\opencode\opencode.db` (~102 MB). Table `session_v2` already holds
  `cost`, `tokens_input`, `tokens_output`, `tokens_reasoning`, `tokens_cache_read`,
  `tokens_cache_write`, `model`, `directory`, `time_created` — the full set a stats tool needs,
  no instrumentation.
- The pre-v2 layout `storage/message/<session>/*.json` does **not** exist here. A tool that only
  reads the legacy JSON tree reports zero sessions on this machine, which is exactly the failure
  the comparison must catch.
- Baseline every candidate must reproduce, from `session_v2` on 2026-12-14:
  **167 sessions, $9.9978 recorded cost, 10,545,986 input, 2,431,844 output, 3,770,890 reasoning,
  987,046,655 cache-read tokens**, first session 2026-11-25, last 2026-12-14. Top model
  `deepseek-flash` (~$6.17 across its variants); top directory this repo (125 sessions, $7.61).
  `model` is stored as a JSON string, so a tool that shows a raw `{"id":...}` blob has not
  normalised it.
- Other agents' traces are present but small: `~/.gemini`, `~/.copilot`, `~/.cursor` exist;
  `~/.claude`, `~/.codex`, `~/.pi` do not. OpenCode is the case that must work.
- OpenCode here is **v2.4.6**, and it already ships `opencode stats` — `--json`, `--models`,
  `--tools`, `--cost`, `--days N`, `--all` (verified with `opencode stats --help`, 2026-12-14).
  That is a zero-install baseline with shareable numbers, but no dashboard, no trend chart and no
  HTML report; it is the floor a candidate must beat, not a competitor on its own.

### Candidates (surveyed 2026-12-14)

About 45 tools turned up. They are grouped by what they can actually do with native OpenCode, and
each row says how far the claim was checked:

- **code** — the adapter or README file was opened and it names this DB/table.
- **readme** — the project's own docs claim it; not run here yet.
- **claim** — only a third-party write-up says so.

Star counts and last-push dates are from the GitHub API on 2026-12-14 and will age.

#### A. OpenCode-native: they exist because of `opencode.db`

| Tool | Surface | OpenCode source | Export | Size, licence |
| --- | --- | --- | --- | --- |
| `opencode stats` (built in, v2.4.6) | CLI text | the DB it writes | `--json` | 0 install; no dashboard |
| `Baylar55/opencode-tokens` | CLI table, day/week/month, `--by model/provider/agent/project/session`, `--compare` | **code**: `session_message` table, read-only | `--json`, `--csv` | 0★, 5 commits, MIT, Node 22.13+ (`node:sqlite`) |
| `Cateds/opencode-stats` (`oc-stats`) | Rust/ratatui TUI, 365-day heatmap, model/provider views | **readme**: SQLite, or `--json` import | share card to clipboard; JSON in | 81★, MIT |
| `Akeuuh/oc-tokens` | TUI + web `:3000`, session/subagent tree | **readme**: SQLite | none | 1★, **no licence file**, Node 24+ |
| `martinctc/opencode-dashboard` | Python → self-contained HTML | **readme**: SQLite → CSV | HTML + CSV | 1★, MIT, 48 commits |
| `GCS-ZHN/opencode-dashboard` | FastAPI backend + npm frontend, multi-host tabs, MCP | **readme**: uses `opencode db` CLI — v2 has no `opencode db`, so likely stale | JSON + SSE | 1★, MIT |
| `heimoshuiyu/opencode-token-dashboard` | Rust + React local page, cache-miss drill-down | **readme**: SQLite | none | 36★, **no licence field** |
| `DDwsgood/opencode-usage-stat` | OpenCode plugin: `/usage` menu + live TUI sidebar | **code**: V2 client API (`session.list`/`message.list`) | HTML + JSON + text into `~/.opencode/reports/` | 7★, MIT |
| `TTWK/opencode-tokenwatch` | OpenCode plugin: sidebar + `/usage` | **readme**: server plugin, v1 and v2 | HTML + JSON + Markdown | 27★, MIT |

#### B. Multi-agent trackers with an OpenCode adapter

| Tool | Surface | OpenCode | Export | Size, licence |
| --- | --- | --- | --- | --- |
| `ccusage/ccusage` | CLI tables, 20 sources | **code**: `rust/adapters/opencode/src/loader/schema.rs` maps `Table::SessionV2` | `--json` on every report | 19.9k★, MIT, `npx` |
| `better-ccusage` | ccusage fork: live `blocks --live`, MCP server | **claim**: adds OpenCode (notchstack guide) | JSON | MIT, `npx` |
| `junhoyeo/tokscale` | TUI, 10 views, 41–68 clients, subscription quotas | **code**: `opencode.db` 1.2+ incl. `opencode-stable.db` | `--json`, `sessions --json`, `graph --output` | 6.0k★, MIT; **opt-in public leaderboard** |
| `getagentseal/codeburn` | CLI + desktop (mac/win/linux) + menu bar + local web | **code**: `docs/providers/opencode.md` | documented per README | 12.1k★, MIT, 37 tools |
| `Piebald-AI/splitrail` | single binary: TUI + `splitrail web` on `:8765` + VS Code ext + MCP + OTel | **readme**: lists the OpenCode analyzer | CSV from the dashboard | 236★, MIT; optional cloud upload, off by default |
| `splunk/token-meter` | web `:8722` + tray/menu bar | **code**: `token_meter/runtimes/opencode.py`, `session_v2` + legacy | local JSON API v1 + MCP | 167★, MIT, Python stdlib; Windows companion beta |
| `VasiHemanth/tokentelemetry` | web `:13000`, traces, budgets, plan limits | **code**: `opencode.db`, dedicated path test | REST API | 392★, MIT; **anonymous telemetry on by default** |
| `janekbaraniewski/openusage` | TUI + tmux/statusline + Prometheus | **readme**: OpenCode provider mostly through `OPENCODE_API_KEY` credits | reports, JSON/CSV | 254★, MIT, 37 providers |
| `marcelpetrick/tokenUsage2` | btop-style TUI, accounts/backends | **readme**: OpenCode records | none | 1★, GPL-3.0, AI-generated project |
| `onlyoneaman/code-usage` | `npx` → self-contained HTML | **readme**: supported | the HTML is the export | 3★, MIT |
| `dspv/caprock` | desktop app or headless daemon, live, keeps history past the CLI's cleanup | **claim**: reads OpenCode sessions (caprock.dev table) | not documented | 65★, Apache-2.0 |
| `SRX9/UsageAtlas` | tray app for Windows/macOS/Linux, plan limits, alerts | **claim**: OpenCode among activity sources | not documented | 19★, MIT |
| `whoburnedmore` | `npx`, `--local` HTML, 49 sources, leaderboards | **claim**: OpenCode | HTML; cloud sync **on by default after sign-in** | MIT |
| `phuryn/claude-usage` | local browser dashboard | Claude only | none | 2.4k★, MIT |
| `Maciek-roboblog/Claude-Code-Usage-Monitor` | Python TUI, live 5-hour window, forecast | Claude only | opt-in local warehouse | 8.8k★, MIT |
| `ccburn` | terminal burn-rate charts | Claude only | none | MIT |
| `steipete/CodexBar` | macOS menu bar, 114 providers | plan limits only, no sessions | none | 23.7k★, MIT |
| `ClaudeBar` | macOS 15 menu bar, 28 providers | plan limits only | none | Apache-2.0 |
| `Agent Island` | desktop app incl. Windows, quota windows | plan limits only | none | MIT |
| `Straude` | social dashboard, public leaderboard | no | public profile | — |

#### C. Session readers (useful next to a cost tool, not instead of one)

`claude-code-log` (JSONL → HTML/Markdown/JSON), `claude-code-viewer` (local web app that browses and
resumes sessions), `Agent Sessions` (macOS app, 16 formats). They answer "what happened in this
session", not "what did the month cost", and none of them reads OpenCode.

#### D. Team, OpenTelemetry and gateway stacks

These need either an OTel export from the agent, a hook, or routing traffic through a gateway — a
different trade from reading a local database.

- `Langfuse` — OTel backend, cloud or self-hosted; documents Claude Code, Codex, Copilot, Cursor,
  Kiro and OpenCode integrations; cost per developer/project/model. The strongest team story.
- `LangSmith` — coding-agent cost linked to pull requests (beta).
- `LangWatch` — `langwatch opencode` wraps the agent and sends OTel to `/coding-agents`; CLI and API
  queries; cloud or `npx @langwatch/server`.
- `Arize Phoenix` — `phoenix serve` gives a local UI on `:6006`, no account, if the agent emits OTel.
- `AWS CloudWatch Coding Agent Insights` — ready-made dashboards for Codex/Claude/Copilot OTel, per
  team/department.
- `LiteLLM` (gateway) — central budgets and spend logs, but every request must be routed through it.
- `OpenLLMetry` / `OpenLIT` — instrumentation libraries that feed any OTel backend.

#### E. Provider consoles, paid apps and adjacent

- Provider-side: Anthropic Console analytics (Team/Enterprise), OpenAI usage, DeepSeek platform,
  OpenRouter activity. Authoritative for billing, useless for per-session and per-project detail.
- Paid or closed UI: `Opaline`, `Swarmia`, `LobsterOne` (team dashboards), `NotchStack`,
  `Tokens 4 Breakfast`, `SessionWatcher` (menu bar/notch), `CCAssist` (VS Code, Pro tier).
- Optimizers with a dashboard: `Tokenade` (hooks for 18 agents, reports savings, MIT/Apache-2.0),
  `context-mode` (Claude Code plugin, hosted insight dashboard — caution: data leaves the machine).
- Adjacent: `WakaTime` (editor time, not tokens), `Cursor Stats` (Cursor only),
  `codemie-ai/codemie-code` — the article's tool, which only sees OpenCode sessions launched through
  `codemie-opencode` and so cannot answer for this machine.

### Field after the 2026-12-14 survey

The user's answer to "what do you want out of it" is **all of it — dashboard plus export**
(2026-12-14). That leaves a field of seven that are worth a real trial, in this order:

1. **`Piebald-AI/splitrail`** — one binary, web dashboard, CSV export, MCP and OTel; the only
   single-install tool with dashboard, export and a credible OpenCode analyzer. Closest to the ask.
2. **`splunk/token-meter`** — the richest agent-level dashboard (sessions, branches, subagents,
   efficiency, tools) and the most careful about honesty; its gap is that the README offers a local
   API instead of a one-file report.
3. **`getagentseal/codeburn`** — biggest community (12.1k★), desktop/tray/web/CLI, OpenCode provider
   documented; needs a check that its export is a file, not a screen.
4. **`VasiHemanth/tokentelemetry`** — best-looking dashboard, traces and budgets; loses points for a
   Next.js/Python install and telemetry on by default.
5. **`DDwsgood/opencode-usage-stat`** or `TTWK/opencode-tokenwatch` — the only candidates whose HTML
   report is written by the agent itself, into `~/.opencode/reports/`; a plugin inside OpenCode is
   also the least surprising place for this to live.
6. **`ccusage/ccusage`** — not a dashboard, but the referee and the archival exporter: `--json`,
   `session_v2`, 20 sources, near-universal adoption.
7. **`opencode stats --json`** — the zero-install control. If a tool cannot match it, the tool is
   wrong about this machine's data, whatever its UI looks like.

Everything else lost for a stated reason: no dashboard (CLI/TUI only), no export, Claude-only,
paid or cloud-only, or an install heavier than the question needs. That reasoning goes in
`evidence/ai-usage-tools.md` next to the trial numbers, so the next session does not repeat the
survey.

### Scope

1. Run each shortlisted tool against the real `opencode.db`, read-only (SQLite `mode=ro` URI or the
   tool's documented equivalent). Never let a tool write to, migrate or vacuum that file.
2. Record each tool's own totals for sessions, cost, tokens and models, and compare them with the
   baseline above. A tool that misses by more than 5%, or reports the legacy-tree "no sessions"
   error, is disqualified — write down the number it produced instead of deleting it.
3. Compare on: reads native `session_v2`; dashboard quality (the reason the article was sent);
   export (one-file HTML/JSON or a documented API dump); cost accuracy against the recorded `cost`;
   multi-agent coverage of the traces present; read-only behaviour and telemetry defaults; **cloud,
   leaderboard and telemetry upload defaults** (tokscale, whoburnedmore, Splitrail Cloud and Straude
   all have an upload path — it must be off or absent); install footprint and Windows support;
   uninstall story.
4. Read the source of anything below roughly 100 stars before running it: a five-commit project
   that opens a 102 MB personal database gets the same scrutiny as a script in this repo, not the
   trust given to ccusage or Splitrail. Record `npm audit`/`pip` output and the entry point file
   that touches the DB.
5. Choose one daily driver, plus an exporter if no single tool covers dashboard and export. Record
   the exact copy-paste command that opens the dashboard and the exact one that writes the export.
6. Write the result to `evidence/ai-usage-tools.md` (table + the totals each tool produced) and the
   chosen commands to a manual under `docs/manuals/`; link it from `README.md` only if it becomes
   the documented way. Update the usage/README contract tests in the same change if a section is
   added.
7. A losing tool is kept in the table with its date and reason, so the next session does not
   re-run the same comparison.

### Acceptance criteria

- `evidence/ai-usage-tools.md` lists every candidate with its OpenCode data source (file and table
  or file path), dashboard yes/no, export format, telemetry default, install footprint, and the
  totals it produced on this machine.
- Every tool named in groups A–E has a one-line verdict in that file, or the reason it was not
  trialled. A survey row disappearing without a reason is a hole the next session will fall into.
- Any tool under ~100 stars was read before it ran; the entry point that opens `opencode.db` is
  named in the evidence file, and the readme-vs-code gap is noted where the two disagree.
- Every candidate's session count and cost is compared with 167 / $9.9978; the gap is written down.
- The chosen path is reproducible by copy-paste: one command opens the dashboard, one command
  writes the export, both documented, both worked from outside this repository.
- The tool opens the DB read-only; a SHA-256 of `opencode.db` before and after the trial is equal.
- No telemetry by default, or the opt-out is inside the documented command.
- If no candidate passes, the fallback is a small repo script that reads `session_v2` read-only and
  writes HTML + JSON equal to the baseline by construction — and it is added as its own backlog
  item, not smuggled into this one.
- Tool versions and the trial date are recorded, so the comparison can be repeated.

### Decision

- **Which tool becomes the daily driver — open; only the user can answer it** after the trial. The
  numbers narrow the field; the user picks the dashboard they will actually open.
- **May a third-party tool be installed machine-wide, outside this repo — open; only the user can
  answer it.** A global install is a separate permission from a command that runs via `npx`, and
  the repo's worktree rule keeps tool state out of shared trees.

### Related

- `docs/manuals/local-setup.md` — local tool install pitfalls already collected there.
- `docs/manuals/services-directory.md` — how this repo writes a manual for a new tool.
- `evidence/README.md` — where evidence files and their dates are indexed.
- `AGENTS.md` — docs-in-the-same-change and destructive-change rules that apply to the trial.

## BL-17 — Learn the shape of a real engineering day from 2026-12-13

**Status:** open
**Added:** 2026-12-14

### Motivation

2026-12-13 closed ten backlog epics (BL-1 … BL-10) in one day: 136 commits (123 real, 13 merges)
across nine feature branches, 57,708 lines added and 29,887 removed, 8 design specs and 9 plans,
24 test files. The raw output looks like a factory running well, but the same numbers show the day
is not a template: 43% of commits (59/136) are docs, only ~8.8k of the 57.7k added lines are
implementation and tests (the rest is `data/`, `evidence/` and manuals), the median gap between
commits is 1.4 minutes, and one stream of work merged nine branches one after another. The user
asked (2026-12-14) to learn how a real developer works — what should and should not be done — and
to use that day's numbers as the starting point, so future sessions optimise for quality and
reviewability instead of volume.

### Scope

1. Write the day's baseline to `evidence/dev-day-baseline.md`: the numbers above with the exact
   `git log`/`git diff` commands that reproduce them, the date, and what the numbers cannot show
   (generated data inflation, tiny commit granularity, one author, no parallel streams).
2. Write `docs/manuals/development-practice.md` in Russian, in the existing manual voice: two
   explicit lists, «что делать» and «что не делать», each rule one line with a reason and the
   2026-12-13 (or earlier BL) observation it comes from. Cover at least: the right size of a
   change, commit and branch shape, tests with the code, docs with the code, when to stop and
   ask, when not to write code at all (research, spike, bug reproduction), reviewing your own
   diff before committing, and the difference between throughput and maintainability.
3. State a target «shape of a day»: a handful of reviewable units, each with its tests and docs,
   instead of 136 checkpoints. Say what is allowed to be large (generated data, one-time
   migrations) and what is not (logic mixed with docs and data in one commit).
4. Reconcile the manual with `AGENTS.md` (worktree per feature, docs in the same commit, backlog
   open-only). Where a rule contradicts the current text, update `AGENTS.md` in the same change
   and name the line that changed.
5. Link the manual from `AGENTS.md` «Where the procedures live»; link it from `README.md` only if
   it becomes the documented workflow, and then update `usage()` and the usage/README contract
   tests in the same change.
6. Provide a cheap way to measure the next day: a documented command set (or a small
   `scripts/dev-day-stats.mjs`) that prints the same numbers as the baseline, so the comparison is
   repeatable without a dashboard.

### Acceptance criteria

- `evidence/dev-day-baseline.md` records every number with its command, date and limitation; a
  reader can reproduce it in one copy-paste block.
- `docs/manuals/development-practice.md` exists in Russian, has both lists, and every rule names
  the file, command or commit it affects; at least five «should not» rules point to a real event
  from 2026-12-13 (for example docs rewritten twice, a manual translated after the code, nine
  merges in one hour) or to an earlier BL.
- The manual answers the starting question in plain terms: is a 136-commit, 57.7k-line day good,
  and which part of it is worth repeating. The answer separates delivered scope (10 epics — good)
  from the commit/LOC shape (not a goal).
- `AGENTS.md` links the manual, and no rule in it contradicts `AGENTS.md`; a changed line is named
  in the change.
- `npm test` is green, including `tests/backlog.test.mjs` and `tests/doc-paths.test.mjs`; if the
  README or `usage()` changed, the contract tests are updated in the same commit.
- The measurement command reproduces the baseline's commit count, added/deleted lines and docs
  share on 2026-12-13, and the manual shows its output.

### Decision

- **Which rules become mandatory — open; only the user can answer it.** The manual can describe
  practice without being enforced; moving a rule into `AGENTS.md` as a hard gate needs the user's
  yes, and this item does not add gates on its own.

### Related

- `AGENTS.md` — the workflow rules the manual must agree with.
- `docs/manuals/` — voice and structure of the existing manuals.
- `evidence/README.md` — indexes evidence files and their dates.
- BL-16 — a separate usage-stats tool; this item is about practice, not cost or token metrics.
- The 2026-12-14 day comparison report in the chat — the starting point for this item.
