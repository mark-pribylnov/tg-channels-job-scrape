# Channel classification methodology

This document explains **how `channels.json` was produced**, how to re-run the
classification, and why the evidence files exist. It is written for maintainers
and future agents; `start.mjs` does not need any of it.

## Pipeline

```text
channels.json
  -> scripts/fetch-channel-previews.mjs   (cache public previews)
  -> scripts/check-channels.mjs           (live link health -> evidence/channels_check.json)
  -> scripts/classify-channels.mjs        (roles -> evidence/channels-by-role.json)
  -> scripts/audit-channels.mjs           (verification -> evidence/channels-audit.md)
```

Commands:

```powershell
node scripts/fetch-channel-previews.mjs
node scripts/check-channels.mjs
node scripts/classify-channels.mjs
node scripts/audit-channels.mjs
```

The preview cache lives in `.cache/channels-raw.json` and is git-ignored. The
evidence outputs are committed under `evidence/`.

Useful options:

- `check-channels.mjs`: `--limit N`, `--url URL`, `--out FILE`, `--concurrency N`, `--delay MS`.
  Defaults are one request at a time with an 800 ms pause, because Telegram
  serves an anti-scrape `Telegram: Contact @…` page under parallel load.
- `classify-channels.mjs`: `--raw FILE`, `--check FILE`, `--out FILE`.
- `fetch-channel-previews.mjs`: refreshes only missing entries in `.cache/channels-raw.json`.

## Runtime vs evidence

- `channels.json` is the only runtime input for `start.mjs`.
- `start.mjs` reads each group's `channels` array. The `role` field is read
  only when `--role` is passed; `label` and `sources` are always ignored.
- `evidence/` stores proof and raw check data; it is not a runtime input.
- `scripts/` contains maintenance tooling; it is not needed to scrape.

## Role taxonomy

| Role | Meaning |
|---|---|
| `gamedev` | Game development, Unity/Unreal, game art/design, gamedev QA |
| `qa` | Manual/automated testing, QA engineering, test management |
| `business-analysis` | Business/system analysts, requirements, BPMN |
| `data-ai` | Data science, ML, AI, analytics, data engineering, SQL/BI |
| `frontend` | Frontend, JS/TS, React/Angular/Vue, HTML/CSS, web |
| `backend` | Backend and language-specific channels: Java, Python, PHP, Go, C/C++, C#, Ruby, Rust, Scala, Node |
| `mobile` | iOS, Android, Flutter/Dart, React Native, Xamarin |
| `devops` | DevOps, SRE, sysadmin, Linux, cloud, infrastructure |
| `security` | InfoSec, AppSec, pentesting, SOC, cyber security |
| `design` | UI/UX, product/graphic/motion design, 3D/CG |
| `product` | Product managers/owners, CPO, product jobs |
| `project` | Project/delivery managers, Agile/Scrum, PMO |
| `leadership` | Architects, CTO/CIO, team leads, heads of engineering |
| `hr` | HR, recruiting, talent acquisition, HR tech |
| `marketing` | Marketing, SEO, SMM, PR, ads, traffic arbitrage |
| `content` | Copywriting, editing, writing, translation, content |
| `web3` | Crypto, blockchain, Ethereum, Solidity, DeFi, Web3 |
| `onec-bitrix` | 1C, Bitrix, ERP implementation/support |
| `embedded` | Embedded, C/C++ low-level, hardware/electronics |
| `junior` | Cross-role junior/intern/trainee channels |
| `relocation` | Relocation, emigration, expat life, jobs abroad |
| `career-services` | Career support, resumes, referrals, job platforms |
| `general-it` | Broad IT/digital or company-wide tech jobs |
| `other` | Sales, general jobs, engineering/science, non-IT |
| `unknown` | Private invites/folder lists with no usable metadata |
| `dead` | Verified dead usernames or invalid/expired invites |

Channels are grouped by **primary role**. Secondary signals are kept in `tags`
in `evidence/channels-by-role.json`; they are not used for grouping.

## Matching rules

The classifier looks at the channel handle, title and description (URLs and
`@mentions` are stripped first). The handle is normalized before matching:

- `_` and `-` become spaces: `php_jobs` -> `php jobs`.
- letter-to-digit boundaries get a space: `jobs1c` -> `jobs 1c`.
- This is why `php_jobs` matches `php` and `jobs1c` matches `1c`.
- The digit-to-letter boundary is **not** split, because that would turn
  `jobs1c` into `jobs 1 c` and break the `1c` token.

Checks run in priority order, from more specific to more general: gamedev,
web3, 1C/Bitrix, QA, business analysis, data/AI, frontend, mobile, DevOps,
security, design, product, project, leadership, HR, marketing, content,
backend, embedded, junior, relocation, career services, general IT.

Explicit overrides exist for mixed or misleading channels. Examples:

- `gogetajob` -> `backend` (Go jobs, not career services)
- `supapro` -> `backend` (C++ chat)
- `time2find` -> `other` (St. Petersburg city news, not relocation)
- `logic` -> `web3` (crypto channel, not a job board)
- `DEJobs`, `vmv31` -> `unknown`
- `startupkitchen`, `codeforbeginners`, `freelance_vacancy` -> inactive/low
- `pravkiforyou` -> `content` + `redirect`
- `jobforukrainians` -> `other` (broad jobs, not only relocation)

## Confidence

- `high` — the role is supported by the title/description, or by an explicit
  handle token such as `php` in `php_jobs`.
- `medium` — little public data: handle/title only, or a short/ambiguous
  description.
- `low` — no usable public metadata, empty placeholder, or a personal account.
- `verified` — dead links confirmed by the live link check.

Current review queue (from the audit): 5 medium and 8 low-confidence entries.
They are listed in `evidence/channels-audit.md`.

## Dead links

A public username is dead when `t.me/<handle>` shows the generic
`Telegram: Contact @<handle>` page with no subscriber/member count.

An invite link is dead when it exposes no channel name and no member count and
is listed as invalid/expired in `channels.json`.

Dead links are moved to `role: dead` and excluded from active role groups.
A re-scan leaves the `dead` group untouched; the dead list is maintained
manually.

## Sources and the extractor

Each role group has a `sources` map:

```json
"sources": {
  "https://t.me/php_jobs": ["https://example.com/list"]
}
```

`sources` records where every channel was found. This lets
`scripts/extract-telegram-links.mjs`:

- update only the pages it actually scanned;
- remove a channel only when it loses its **last** source;
- keep channels found in other source lists;
- avoid duplicating a channel that appears in several lists.

New channels that cannot be matched to an existing role go into
`role: unclassified` for later manual classification. The legacy
`{ source, channels }` format is still supported.

## Operational caveat

`channels.json` contains `dead` and `unknown` groups. `node start.mjs --all`
will try those links too: dead links fail, invites are rejected by the list
parser, and folder lists are skipped. For a clean scraping run, select the
active roles by name, e.g. `node start.mjs --role backend,qa,frontend`
(anything except `dead` and `unknown`), or use an active-only list / remove
the `dead`/`unknown` groups first.

## Refreshing the evidence

1. Run `node scripts/fetch-channel-previews.mjs` to refresh `.cache/channels-raw.json`.
2. Run `node scripts/check-channels.mjs` to refresh `evidence/channels_check.json`.
3. Run `node scripts/classify-channels.mjs` to refresh `evidence/channels-by-role.json`.
4. Run `node scripts/audit-channels.mjs` to refresh `evidence/channels-audit.md`.
5. Confirm the SHA-256 in the audit matches `evidence/channels-by-role.json`.
6. Run `node --test tests/*.test.mjs`.

## File map

| File | Purpose |
|---|---|
| `channels.json` | Runtime role-grouped list with per-channel `sources` |
| `channels.example.json` | Minimal role-grouped example |
| `evidence/channels-by-role.json` | Per-channel role, confidence, evidence, sources |
| `evidence/channels-audit.md` | Aggregate verification report |
| `evidence/channels_check.json` | Raw live link-health check |
| `evidence/channel-sources.json` | Previous source-grouped list for provenance |
| `scripts/fetch-channel-previews.mjs` | Builds the preview cache |
| `scripts/check-channels.mjs` | Writes `channels_check.json` |
| `scripts/classify-channels.mjs` | Writes `channels-by-role.json` |
| `scripts/audit-channels.mjs` | Writes `channels-audit.md` |
