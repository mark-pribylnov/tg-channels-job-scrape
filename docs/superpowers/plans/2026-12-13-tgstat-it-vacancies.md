# tgstat IT-vacancies Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import the channels listed on `https://tgstat.ru/tag/it-vacancies` into `channels.json` through the existing harvest pipeline, with provenance, role assignment and refreshed evidence.

**Architecture:** Extend `normalizeTelegramHref` so tgstat channel-card anchors map to `https://t.me/<handle>` (canonical `tgstat.ru` and `tgstat.com/<locale>` only), broaden the extractor's anchor selector, then run the existing extract → preview → live-check → classify → audit pipeline. The two non-job channels are denylisted first (only after the user approves); the remaining 14 are moved from `unclassified` into their role groups with a one-off command.

**Tech Stack:** Node.js ESM, `node:test`, Playwright Chromium (`playwright-core`), JSON data files. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-13-tgstat-it-vacancies-design.md`

**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\tgstat-it-vacancies`
**Branch:** `feature/tgstat-it-vacancies` (already contains the docs commits)

## Global Constraints

- `start.mjs` and the runtime `channels.json` format do not change.
- Only channels with a public `@username` are imported; chats and username-less cards are out of scope (BL-2).
- The denylist `evidence/removed-channels.json` is append-only and must stay duplicate-free.
- New channels are **appended** to their role group; do not re-sort existing links.
- The extractor's headed browser is the default; tgstat may serve a Cloudflare challenge. Retry; never hand-edit `channels.json` to compensate for a failed run.
- Docs are updated in the same commits as the behavior (AGENTS.md).
- Another agent may commit to `main` while this runs. Work only on the feature branch; before Task 3 merge current `main` into it if needed.

## Review Focus

- A `tgstat.com/<locale>/channel/@handle` card must import exactly like a `tgstat.ru` card — the mirror holds 11 of the 99 cards and is easy to skip.
- A card without a username (`/channel/K_…`) and the tag page itself must produce no `t.me` entry; a fabricated `t.me/K_…` would break the runtime.
- Mixed-case handles (`@JobBoardOtus`, `@ADina_1C`) must dedupe against existing `t.me` links instead of creating duplicates.
- A scanned page that yields zero links must not remove channels whose other sources are intact (last-source rule; already pinned by `role-grouped rerun drops a scanned source and prunes only orphan channels`).
- Denylisted drops must not reappear in `unclassified` on a re-run, and must not be counted in the import totals (already pinned by `harvested links on the denylist are skipped, not added`).

---

### Task 1: Normalize tgstat channel cards to `t.me` links

**Files:**
- Modify: `scripts/telegram-links.mjs`
- Modify: `scripts/extract-telegram-links.mjs:117-125`
- Test: `tests/telegram-links.test.mjs`

**Interfaces:**
- Consumes: nothing new.
- Produces: `normalizeTelegramHref` accepts canonical tgstat channel-card URLs and returns `https://t.me/<handle>`; `collectTelegramLinks` therefore dedupes cards with direct `t.me` links. No new exports.

- [ ] **Step 1: Write the failing tests**

Append to `tests/telegram-links.test.mjs`:

```js
test('maps tgstat channel cards to t.me links', () => {
  const links = collectTelegramLinks([
    'https://tgstat.ru/channel/@vakansii_it',
    'https://tgstat.com/ru/channel/@JobBoardOtus',
    'https://tgstat.ru/channel/@php_jobs/stat',
  ]);
  assert.deepEqual(links, [
    'https://t.me/vakansii_it',
    'https://t.me/JobBoardOtus',
    'https://t.me/php_jobs',
  ]);
});

test('skips tgstat cards without a username and non-canonical tgstat pages', () => {
  const links = collectTelegramLinks([
    'https://tgstat.ru/channel/K_KVBCc3-KAxN2Ni',
    'https://tgstat.ru/tag/it-vacancies',
    'https://by.tgstat.com/channel/%40jobsdevby',
  ]);
  assert.deepEqual(links, []);
});

test('dedupes a tgstat card with the same direct t.me link regardless of case', () => {
  const links = collectTelegramLinks([
    'https://tgstat.ru/channel/@JobBoardOtus',
    'https://t.me/jobboardotus',
  ]);
  assert.deepEqual(links, ['https://t.me/JobBoardOtus']);
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `node --test tests/telegram-links.test.mjs`
Expected: the mapping test and the dedupe test fail because the tgstat URLs are returned unchanged or dropped; the skip test may already pass.

- [ ] **Step 3: Implement the tgstat pattern**

In `scripts/telegram-links.mjs`, next to `TME_*`, add:

```js
const TGSTAT_CHANNEL =
  /^https?:\/\/(?:www\.)?tgstat\.(?:ru|com)\/(?:[a-z]{2}\/)?channel\/@([A-Za-z0-9_]+)(?:[/?#].*)?$/i;
```

In `normalizeTelegramHref`, after the `decoded` variable is computed and before the `TME_ANY` match, add:

```js
const tgstat = decoded.match(TGSTAT_CHANNEL);
if (tgstat) return `https://t.me/${tgstat[1]}`;
```

Do **not** match subdomains such as `by.tgstat.com`: a tgstat channel page renders "similar channels", and scanning it would import that sidebar.

- [ ] **Step 4: Broaden the extractor's anchor selector**

In `scripts/extract-telegram-links.mjs`, replace the anchored selector

```js
'a[href*="t.me"], a[href*="telegram.me"], a[href*="telegram.dog"]'
```

with the source-aware `anchorSelector(source)` from `scripts/telegram-links.mjs`: canonical
tgstat hosts read `a[href*="/channel/"]`, other sources keep the three `t.me` selectors.
Do not use a bare `'a[href]'`: on tgstat it also imports the site's own footer bots
(`@TGStat`, `@SearcheeBot`, …), which are not vacancy sources.

- [ ] **Step 5: Run the tests and verify they pass**

Run: `node --test tests/telegram-links.test.mjs`
Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add scripts/telegram-links.mjs scripts/extract-telegram-links.mjs tests/telegram-links.test.mjs
git commit -m "feat: map tgstat channel cards to t.me links"
```

---

### Task 2: Denylist the two non-job channels (human gate)

**Files:**
- Modify: `evidence/removed-channels.json`

**Interfaces:**
- Consumes: the user's explicit decision from the review (design §"The 16 new channels").
- Produces: two denylist entries that Task 3's extractor run skips.

- [ ] **Step 1: Get explicit approval**

Ask the user to confirm dropping `@frontendInterview` and `@it_sobes` (both education / interview-prep, no vacancy posts). Record the answer. Do not continue this task without an explicit yes for each channel.

**If a channel is vetoed:** skip its entry here. In Task 3 add it to `other` and record `keep` in `evidence/kept-channels.json` with reason `user veto: <what they said>` and `reviewedAt: 2026-12-13`.

- [ ] **Step 2: Add the approved entries**

Insert at the start of the `removed` array in `evidence/removed-channels.json`, and set top-level `updatedAt` to `2026-12-13`:

```json
{
  "url": "https://t.me/frontendInterview",
  "kind": "education",
  "reason": "Обучение/подготовка к собеседованиям: вакансий нет (BL-1 review).",
  "removedAt": "2026-12-13"
},
{
  "url": "https://t.me/it_sobes",
  "kind": "education",
  "reason": "Обучение/подготовка к собеседованиям: квизы и материалы, вакансий нет (BL-1 review).",
  "removedAt": "2026-12-13"
}
```

- [ ] **Step 3: Validate the denylist**

Run: `node --test tests/telegram-links.test.mjs`
Expected: the "removed-channels.json is a valid, duplicate-free denylist" test passes.

- [ ] **Step 4: Commit**

```bash
git add evidence/removed-channels.json
git commit -m "chore: denylist non-job channels from the tgstat review"
```

---

### Task 3: Run the import, assign roles, refresh evidence

**Files:**
- Modify: `channels.json`
- Modify: `evidence/channels_check.json` (regenerated)
- Modify: `evidence/channels-by-role.json` (regenerated)
- Modify: `evidence/channels-audit.md` (regenerated)
- Modify: `evidence/kept-channels.json` (only if a new channel's preview type is not `vacancies`/`mixed`)
- Ignored: `.cache/channels-raw.json`

**Interfaces:**
- Consumes: Task 1's normalizer; Task 2's denylist; the role table in the design doc.
- Produces: `channels.json` with 372 links (358 + 14), no `unclassified` group; refreshed evidence.

- [ ] **Step 1: Confirm the branch base**

Run: `git status --short --branch` and `git log --oneline -3`.
If `main` has advanced since the branch was cut, run `git merge main` and resolve conflicts. Do not work on `main`.

- [ ] **Step 2: Run the extractor against the tag page only**

Run: `node scripts/extract-telegram-links.mjs https://tgstat.ru/tag/it-vacancies`

Expected console summary: **98 found, 2 skipped by the denylist, 14 added, 82 updated** (if Task 2 was skipped, 16 added and 0 skipped). If the browser shows a Cloudflare challenge or 0 links are found, retry; stop and report rather than editing JSON.

- [ ] **Step 3: Verify the unclassified set**

Run:

```bash
node -e "const d=require('./channels.json'); const u=d.find(g=>g.role==='unclassified'); console.log((u?u.channels:[]).join('\n'))"
```

Expected: exactly the 14 keep URLs from the design table, with the original case (`@JobBoardOtus`, `@ADina_1C`). Any extra URL is a stop-and-report condition.

- [ ] **Step 4: Move the new channels into their roles**

Run this one-off command from the repo root (do not commit it):

```js
node -e "
const fs=require('fs');
const data=JSON.parse(fs.readFileSync('channels.json','utf8'));
const mapping=new Map([
  ['https://t.me/dev_connectablejobs','general-it'],
  ['https://t.me/vacancy_it_ulbitv','general-it'],
  ['https://t.me/pythonpythonjobs','backend'],
  ['https://t.me/runello_jobs_java','backend'],
  ['https://t.me/runello_jobs_devops','devops'],
  ['https://t.me/runello_jobs_qa','qa'],
  ['https://t.me/runello_jobs_analyst','business-analysis'],
  ['https://t.me/runello_jobs_product','product'],
  ['https://t.me/runello_jobs_erp_crm','onec-bitrix'],
  ['https://t.me/runello_jobs_sales','other'],
  ['https://t.me/JobBoardOtus','general-it'],
  ['https://t.me/product_work','product'],
  ['https://t.me/ADina_1C','onec-bitrix'],
  ['https://t.me/puniapple_findjob','other'],
].map(([u,r])=>[u.toLowerCase(),r]));
const un=data.find(g=>g.role==='unclassified');
if(!un) throw new Error('no unclassified group');
for(const url of [...un.channels]){
  const role=mapping.get(url.toLowerCase());
  if(!role) throw new Error('unmapped: '+url);
  const group=data.find(g=>g.role===role);
  if(!group) throw new Error('unknown role: '+role);
  if(!group.channels.includes(url)) group.channels.push(url);
  group.sources[url]=un.sources[url];
}
data.splice(data.indexOf(un),1);
fs.writeFileSync('channels.json',JSON.stringify(data,null,2)+'\n');
"
```

If a channel was vetoed, add its URL to the mapping with role `other` before running; the script fails loudly on an unmapped URL.

- [ ] **Step 5: Verify the list counts and provenance**

```bash
node -e "const d=require('./channels.json'); const n=d.reduce((s,g)=>s+g.channels.length,0); const src='https://tgstat.ru/tag/it-vacancies'; const withSrc=d.flatMap(g=>g.channels).filter(u=>d.some(x=>(x.sources[u]||[]).includes(src))).length; console.log({groups:d.length,links:n,unclassified:d.filter(g=>g.role==='unclassified').length,tgstatSources:withSrc})"
```

Expected: `{ groups: 24, links: 372, unclassified: 0, tgstatSources: 96 }` (or 374/98 if both vetoes were kept).

- [ ] **Step 6: Refresh previews**

Run: `node scripts/fetch-channel-previews.mjs`
Expected: only the 14 new handles are pending; the cache already covers the rest. Any failed fetch is retried three times by the script; report a persistent failure.

- [ ] **Step 7: Refresh the live link check**

Run: `node scripts/check-channels.mjs`
Expected: one request per link with an 800 ms pause (~5–6 minutes for 372 links), all `OK` for the new channels.

If a **new** channel is `BROKEN`: remove it from its role group, add `{url, kind:"dead", reason, removedAt:"2026-12-13"}` to the denylist, and note the changed total. If a **pre-existing** channel is `BROKEN`: do not remove it silently — present it to the user first (BL-1 gate).

- [ ] **Step 8: Rebuild classification and audit**

```bash
node scripts/classify-channels.mjs
node scripts/audit-channels.mjs
```

- [ ] **Step 9: Record keep verdicts for non-job preview types**

Check the 14 new URLs in `evidence/channels-by-role.json`:

```bash
node -e "const d=require('./evidence/channels-by-role.json'); const urls=new Set(['https://t.me/dev_connectablejobs','https://t.me/vacancy_it_ulbitv','https://t.me/pythonpythonjobs','https://t.me/runello_jobs_java','https://t.me/runello_jobs_devops','https://t.me/runello_jobs_qa','https://t.me/runello_jobs_analyst','https://t.me/runello_jobs_product','https://t.me/runello_jobs_erp_crm','https://t.me/runello_jobs_sales','https://t.me/JobBoardOtus','https://t.me/product_work','https://t.me/ADina_1C','https://t.me/puniapple_findjob']); for(const g of d.roles) for(const c of g.channels) if(urls.has(c.url)) console.log(c.url, c.type, c.role)"
```

For every type outside `{vacancies, mixed}`, append to `evidence/kept-channels.json` under `kept`:

```json
{ "url": "https://t.me/<handle>", "type": "<observed type>", "verdict": "keep", "reason": "Публикует вакансии (tgstat import, BL-1 review).", "reviewedAt": "2026-12-13" }
```

- [ ] **Step 10: Cross-check against the drop list**

Run: `node scripts/generate-drop-list.mjs`. Confirm none of the 14 URLs shows verdict `?` (they may appear as `keep` if their type is non-job). Delete the two generated git-ignored files when done: `evidence/channels-drop-candidates.md` and `.json`.

- [ ] **Step 11: Commit**

```bash
git add channels.json evidence/channels_check.json evidence/channels-by-role.json evidence/channels-audit.md evidence/kept-channels.json
git commit -m "feat: import tgstat IT-vacancies channels"
```

---

### Task 4: Document the source and refresh counts

**Files:**
- Modify: `docs/manuals/channel-classification.ru.md`
- Modify: `docs/manuals/channel-review.ru.md`
- Modify: `README.md`
- Modify: `evidence/README.md`
- Modify: `docs/DONE.md`
- Modify: `BACKLOG.md`
- Test: `tests/batch-list.test.mjs`

**Interfaces:**
- Consumes: the actual counts printed by Task 3's audit and check.
- Produces: docs that let a reader reproduce the import without asking.

- [ ] **Step 1: Pin the docs in tests first**

In `tests/batch-list.test.mjs`, extend the classification test:

```js
assert.match(doc, /tgstat/);
assert.match(doc, /tgstat\.com\/ru/);
```

Extend the review-manual test:

```js
assert.match(doc, /tgstat/);
```

Extend the README test:

```js
assert.match(readme, /tgstat/);
```

Run `node --test "tests/*.test.mjs"`; expect the three new assertions to fail.

- [ ] **Step 2: Update the classification manual**

In `docs/manuals/channel-classification.ru.md`, under "Sources and the extractor", add:

```
Catalogue pages such as `https://tgstat.ru/tag/it-vacancies` are supported: a card that
links to `tgstat.ru/channel/@handle` or the `tgstat.com/ru/channel/@handle` mirror is
normalized to `https://t.me/handle`. Cards without a public username (`/channel/K_…`),
tag/channel pages themselves, and regional subdomains such as `by.tgstat.com` are
ignored. A tgstat tag counter counts channels and chats together; only channel cards
with a username become entries in `channels.json`.
```

- [ ] **Step 3: Update the review manual**

In `docs/manuals/channel-review.ru.md`, in "Adding a new source" step 5, add:

```
On 2026-12-13 `https://tgstat.ru/tag/it-vacancies` showed 111 «каналов и чатов»:
99 channel cards (98 with a username, 1 without) and 12 chats. The extractor imported
the 98 usernames; the chat tab and the username-less card were ignored. Those counts are
an example, not a promise.
```

- [ ] **Step 4: Update README §4**

After the `node scripts/extract-telegram-links.mjs --file scripts/sources.txt --headless` block, add one sentence in Russian:

```
Карточки каналов tgstat (`tgstat.ru/channel/@handle` и зеркало `tgstat.com/ru/channel/@handle`)
превращаются в `t.me/handle`; чаты и каналы без публичного username не импортируются.
```

- [ ] **Step 5: Update the evidence counts and date**

Get the actual values:

```bash
node -e "const c=require('./evidence/channels_check.json'); console.log(c.length, c.filter(x=>x.status==='OK').length, c.filter(x=>x.status==='BROKEN').length)"
```

In `evidence/README.md`:
- update the snapshot date to `2026-12-13`;
- change the `channels_check.json` description from 484 links and the old OK/BROKEN counts to the values above;
- update the "Ожидаемо для этого снимка" line to the same three numbers.

Leave `channel-sources.json` described as the historical 484-link snapshot; it is not regenerated.

- [ ] **Step 6: Update `docs/DONE.md` and `BACKLOG.md`**

In the BL-1 section of `docs/DONE.md`, leave the closure numbers as history but add below the
final-state line:

```
**Post-closure tgstat import (2026-12-13):** 14 channels from
`https://tgstat.ru/tag/it-vacancies` added to their roles; 82 existing channels gained the
source; the 2 education channels (`@frontendInterview`, `@it_sobes`) were already denylisted.
Current totals: 372 links, 171 removed URLs.
```

The denylist stays at **171** here: the import added none, because both education channels were
already listed. The plan first expected 173; the live run showed 171, and the later Junior Level
drop on the same day brought the file to 172. In the BL-3 section of `docs/DONE.md`, state the
count that the file actually held at that point and call it a dated snapshot, not a promise:
every later removal appends one entry, so the number changes by design.

- [ ] **Step 7: Run the tests and commit**

Run: `node --test "tests/*.test.mjs"`
Expected: all tests pass.

```bash
git add README.md docs/manuals/channel-classification.ru.md docs/manuals/channel-review.ru.md evidence/README.md docs/DONE.md BACKLOG.md tests/batch-list.test.mjs
git commit -m "docs: explain the tgstat source and refresh evidence counts"
```

---

### Task 5: Whole-branch verification

**Files:** none (verification only).

- [ ] **Step 1: Run the full suite**

Run: `node --test "tests/*.test.mjs"`
Expected: all tests pass, 0 failures.

- [ ] **Step 2: Verify the invariant set**

```bash
node -e "const d=require('./channels.json'); const src='https://tgstat.ru/tag/it-vacancies'; const links=d.reduce((s,g)=>s+g.channels.length,0); const withSrc=d.flatMap(g=>g.channels).filter(u=>d.some(x=>(x.sources[u]||[]).includes(src))).length; console.log({groups:d.length,links,withSrc,unclassified:d.filter(g=>g.role==='unclassified').length})"
```

Expected: 24 groups, 372 links, 96 tgstat sources, 0 unclassified.

- [ ] **Step 3: Check the audit hash**

Run: `Get-FileHash evidence/channels-by-role.json -Algorithm SHA256`
Compare with the SHA-256 printed in `evidence/channels-audit.md`.

- [ ] **Step 4: Confirm a clean tree and report**

Run: `git status --short` (expected empty) and `git log --oneline -6`.
Report: links before/after, channels added per role, drops, evidence counts, tests, and the branch/commit list.
