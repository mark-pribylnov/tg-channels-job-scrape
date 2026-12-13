# POST-CV-HERE resume publishing directory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `POST-CV-HERE.md` into a verified directory of places that accept a resume, with
submit path, price, moderation, audience, roles and a `checked` date per entry, plus a contract
test that keeps every entry complete.

**Architecture:** Docs-only feature: one hand-written Markdown file, one Node test that parses
that file, a one-line README pointer, and the BL-5 move from `BACKLOG.md` to `docs/DONE.md`.
No scraper, no CLI flag, no `channels.json` change.

**Tech Stack:** Node.js 18+, `node:test`, Markdown. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-13-post-cv-here-design.md`

**Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\post-cv-here`
**Branch:** `feature/post-cv-here`

## Status and Decisions

| Decision | Status | Gate / owner |
|---|---|---|
| Scope includes Telegram and platforms/services with a resume flow | confirmed | user answer, 2026-12-13 |
| Markdown with fixed fields plus a structure test | confirmed | user answer, 2026-12-13 |
| `@digitalcv` goes to **Приостановленные** | confirmed 2026-12-13 | default taken; the user may keep it as a warning |
| Sofi and Runello go under **Сервисы** | confirmed | user chose broad scope; default is as written |
| Test checks the text's structure, not the live internet | confirmed | user asked, 2026-12-13 |

## Global Constraints

- User-facing file text is Russian, in the existing `POST-CV-HERE.md` voice. Field labels stay
  exactly: `Ссылка`, `Как попасть`, `Цена`, `Модерация`, `Кому`, `Аудитория`, `Язык и регион`,
  `Проверено`.
- Every verified entry ends with `**Проверено:** YYYY-MM-DD — <what was seen>`.
- Every candidate bullet contains the phrase `не проверено` and a date.
- Every entry under **Приостановленные** has `**Закрыто:** YYYY-MM-DD` and `**Причина:**`.
- The file and the test must say that these places do not go into `channels.json`.
- No changes to `start.mjs`, `usage()`, `channels.json`, `package.json` or any script.
- Dates use the `YYYY-MM-DD` form. The check date for this pass is `2026-12-13`.

## Review Focus

- A checked entry with a guessed price or moderation is worse than no entry. Prices are recorded
  only from the instruction post or platform page; otherwise the value says «не указана».
- A channel that exists but has no recent resumes is not proof of a resume flow. The evidence
  line must name a resume post or the bot/instruction card actually seen.
- A dead channel must not stay in a checked section. `@digitalcv` is the known case.
- A candidate must not read like a recommendation. The word `не проверено` and the attempt date
  keep it honest.
- Adding a section change must not break the existing `POST-CV-HERE.md` test at
  `tests/batch-list.test.mjs:637`; keep `digitalcv`, `it_jobs_resumes_bot`, `Пополнение` there.

---

### Task 1: Write the contract test first

**Files:**
- Create: `tests/post-cv.test.mjs`
- Test: `tests/post-cv.test.mjs`

**Interfaces:**
- Consumes: `POST-CV-HERE.md` and `README.md` as UTF-8 text.
- Produces: the section/field names the file must use; later tasks write the file to this test.

- [ ] **Step 1: Write the failing test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const CHECKED_SECTIONS = ['Каналы', 'Чаты', 'Боты', 'Платформы', 'Сервисы'];
const FIELDS = ['Ссылка', 'Как попасть', 'Цена', 'Модерация', 'Кому', 'Аудитория', 'Язык и регион', 'Проверено'];
const read = (file) => readFile(new URL(file, ROOT), 'utf8');

function sections(text) {
  const parts = text.split(/^## /m);
  const map = new Map();
  for (const part of parts.slice(1)) {
    const [heading, ...rest] = part.split('\n');
    map.set(heading.trim(), rest.join('\n'));
  }
  return map;
}

function entries(sectionText) {
  return sectionText.split(/^### /m).slice(1).map((chunk) => {
    const [heading, ...rest] = chunk.split('\n');
    return { heading: heading.trim(), body: rest.join('\n') };
  });
}

test('every checked resume place states the eight required lines and a date', async () => {
  const doc = sections(await read('POST-CV-HERE.md'));
  let count = 0;
  for (const name of CHECKED_SECTIONS) {
    assert.ok(doc.has(name), `missing section: ${name}`);
    for (const entry of entries(doc.get(name))) {
      count += 1;
      for (const field of FIELDS) {
        assert.match(entry.body, new RegExp(`\\*\\*${field}:\\*\\*`), `${entry.heading}: missing ${field}`);
      }
      assert.match(entry.body, /\*\*Проверено:\*\* \d{4}-\d{2}-\d{2}/, `${entry.heading}: missing check date`);
    }
  }
  assert.ok(count >= 8, `expected at least 8 checked places, found ${count}`);
});

test('paused places state when and why they closed', async () => {
  const doc = sections(await read('POST-CV-HERE.md'));
  assert.ok(doc.has('Приостановленные'), 'missing section: Приостановленные');
  for (const entry of entries(doc.get('Приостановленные'))) {
    assert.match(entry.body, /\*\*Закрыто:\*\* \d{4}-\d{2}-\d{2}/, `${entry.heading}: missing closure date`);
    assert.match(entry.body, /\*\*Причина:\*\*/, `${entry.heading}: missing reason`);
  }
});

test('candidates are visibly unverified', async () => {
  const doc = sections(await read('POST-CV-HERE.md'));
  assert.ok(doc.has('Кандидаты'), 'missing section: Кандидаты');
  const bullets = doc.get('Кандидаты').split('\n').filter((line) => line.startsWith('- '));
  assert.ok(bullets.length > 0, 'Кандидаты must list at least one place');
  for (const bullet of bullets) {
    assert.match(bullet, /не проверено/, `candidate is not labelled unverified: ${bullet}`);
    assert.match(bullet, /\d{4}-\d{2}-\d{2}/, `candidate has no attempt date: ${bullet}`);
  }
});

test('the directory stays separate from channels.json and is linked from README', async () => {
  const doc = await read('POST-CV-HERE.md');
  assert.match(doc, /channels\.json/);
  assert.match(doc, /Пополнение/);
  const readme = await read('README.md');
  assert.match(readme, /POST-CV-HERE\.md/);
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `node --test tests/post-cv.test.mjs`
Expected: FAIL — the current file has no `Каналы`/`Чаты`/`Боты`/`Платформы`/`Сервисы` headings
and no `Приостановленные` section.

- [ ] **Step 3: Commit the test alone**

```powershell
git add tests/post-cv.test.mjs
git commit -m "test: pin the POST-CV-HERE entry structure"
```

---

### Task 2: Rewrite POST-CV-HERE.md from the live checks

**Files:**
- Modify: `POST-CV-HERE.md` (replace the whole file)
- Test: `tests/post-cv.test.mjs`

**Interfaces:**
- Consumes: the section names and field labels from Task 1.
- Produces: the content later tasks link from README and cite in DONE.

Write these entries with the facts below. Do not invent a price or an audience. If a fact is
not in this table and not visible on the linked page, write «не указана» and say what to check.

**Каналы** (each `###` entry):

| Entry | How to submit | Price | Moderation | Audience | Roles | Region | Evidence |
|---|---|---|---|---|---|---|---|
| `@DevJobs_Resume` — Game Development Resume | write `@stetsofa` | not stated; ask the admin | manual, via the admin | 8.59K (2026-12-13) | gamedev: art, code, sound, production | Russian; remote + RU | last resume 2026-12-01, `t.me/DevJobs_Resume/1189` |
| `@GameDev_and_Tech_resume` — Resume in GameDev & IT | write `@mr_Tony0`; resumes also go to the main channel's weekly digest | free (stated in the channel) | manual, via the admin | 183 (2026-12-13) | gamedev and IT | Russian; remote + RU | last resume 2026-12-04, `t.me/GameDev_and_Tech_resume/288` |
| `@youritjob` — IT Работа: Сербия и удаленка | Google form from the bio: `https://forms.gle/emngr5JQz1ovx8fZ7` | not stated; the form is free to submit | not stated; the form says the team reviews resumes and replies when a matching vacancy appears | 39.4K (2026-12-13) | IT, Serbia + remote | Russian; Serbia/remote | form opens as «База резюме Lenkep (IT)» and asks for a resume, checked 2026-12-13 |

**Чаты** — no chat is checked yet: a group's posts are not visible in the public preview, so
there is no proof that a resume actually appears. The known chats are in **Кандидаты** with the
exact reason. Keep the `## Чаты` section with this sentence so the reader knows the gap is
deliberate, not forgotten.

**Боты** (each `###` entry):

| Entry | How to submit | Price | Moderation | Audience | Roles | Region | Evidence |
|---|---|---|---|---|---|---|---|
| `@it_jobs_resumes_bot` — IT Jobs and Resumes (GeekLink) | start the bot, fill the resume form, choose channels, pay in Telegram Stars | 100 ⭐ general/level channels; 300 ⭐ niche; 50% discount post of 2026-02-24 | up to 24 h; stars refunded if rejected | 42 channels in the GeekLink map; channel 4.19K | IT: analysts, Java, DevOps, design, QA, etc. | Russian; remote + RU | flow `t.me/geeklink_ru/583`; map `t.me/geeklink_ru/582`; checked 2026-12-13. Note the channel's last post is 2026-03-10 |
| `@gamedevHR_bot` — Бот Работы в Геймдеве | start the bot, publish a resume into `@gamedevjob` | payment available in the bot; exact tariff not shown | manual | publishes to `@gamedevjob`, 46.6K | gamedev, commercial vacancies only | Russian | bot card and `@gamedevjob` bio checked 2026-12-13; resume seen in the channel 2026-11-27, `t.me/gamedevjob/5131` |
| `@MPdesigns_bot` — Размещение \| Фриланс | start the bot; the bio of `@Designs_job` says «Разместить резюме — @MPdesigns_bot» | not stated in the card | manual; contacts inside | publishes to `@Designs_job`, 35.7K | design | Russian | `@Designs_job` bio and bot card checked 2026-12-13 |

**Платформы** (each `###` entry; price is free for candidates unless stated):

| Entry | How to submit | Price | Moderation | Audience | Roles | Region | Evidence |
|---|---|---|---|---|---|---|---|
| hh.ru | create a resume in the candidate account; recruiters search the database and respond | free for candidates; employers pay | automatic checks plus employer-side moderation | largest Russian job board; exact number not measured | all | Russian; RU + remote | `https://hh.ru` opened 2026-12-13 |
| Хабр Карьера | create a profile/resume, apply to vacancies, let employers find the profile | free for candidates; employers pay | automatic | IT audience; exact number not measured | IT: code, design, management, analytics, marketing | Russian; RU + remote | `https://career.habr.com` opened 2026-12-13 |
| getmatch | upload a resume/profile and go through matching | free for candidates; employers pay | matching by the platform | IT audience; exact number not measured | IT: development, QA, design, analytics, management | Russian; RU + remote | `https://getmatch.ru` opened 2026-12-13 |

**Сервисы** (each `###` entry):

| Entry | How to submit | Price | Moderation | Audience | Roles | Region | Evidence |
|---|---|---|---|---|---|---|---|
| Софи (Sofi) | upload a resume on the landing page; the service finds vacancies, writes cover letters and applies | 3 days free, then paid; BL-7 recorded from 245 ₽/week, exact plans in the Telegram channel | none for the candidate; the service acts for them | not measured | broad IT/digital | Russian; RU + remote | `https://sofi-assistant.com/landing/` checked 2026-12-13; source is the user's chat, chat not recorded |
| Runello | upload a resume to `@RunelloBot`; the service sends matching vacancies daily | there is a free mode without a subscription; the paid plan is not confirmed | none for the candidate | channel network ~10K per direction | IT | Russian; remote | bio of `@runello_rus_*` channels and `https://runello.ru` checked 2026-12-13 |

**Кандидаты** (bullets, each contains «не проверено» and the date):

- `@refer_me_it` — бот-предложка; не проверено, принимает ли он резюме (2026-12-13).
- `@uiux_jobs` — в текущем описании только «вакансии и аналитика»; не проверено, принимают ли резюме (2026-12-13).
- `@mobile_jobs` — в описании «вакансии и резюме», размещение бесплатное, но правила по ссылке не открылись; не проверено (2026-12-13).
- `@itarchitect_jobs` — группа для резюме и вакансий ИТ-архитекторов, вход по заявке; не проверено, потому что посты не видны без входа (2026-12-13).
- `@gamedevjobtinder` — чат, в описании разрешены «ваши резюме»; не проверено, потому что публичного превью нет (2026-12-13).
- `@job_java` — в описании бесплатная очередь через `@rinaka` или 10 ⭐ без очереди; не проверено, потому что публичного превью нет (2026-12-13).
- `@rabota_v_ii` — в описании размещение резюме через `@Work_in_ai`; не проверено, потому что свежих резюме в превью не видно (2026-12-13).
- `@kopirayter_kopirayting` — в описании размещение резюме через `@call_sauls`; не проверено, потому что свежих резюме в превью не видно (2026-12-13).
- `@devjobs` — в описании «Размещение резюме», контактов несколько; не проверено, выделенный `@DevJobs_Resume` проверен выше (2026-12-13).

**Приостановленные:**

```markdown
### @digitalcv — Digital CV
- **Закрыто:** 2026-02-10
- **Причина:** канал стоял на паузе много лет; последний пост 2026-02-10 говорит «в этом году
  я его точно перезапущу», новых резюме после этого нет. Правила `t.me/digitalcv/11` от 2022 года
  всё ещё открываются, но проверить приём резюме не на чем. Вернуть в проверенные, когда появятся
  свежие резюме.
```

Write the intro and `Пополнение` in Russian, using the existing file's voice:

- what is listed (places where a resume is published or sent to vacancies);
- what is not (vacancy feeds, resume writers, courses, services without resume intake);
- how to read `Проверено` (date + what was seen, not a guarantee);
- that these places are not added to `channels.json`, which stays a vacancy-source list;
- how to add a place: open the link, confirm a resume actually appears (or the bot/form works),
  copy the fields, write the date, and move a dead place to **Приостановленные**.

- [ ] **Step 1: Replace `POST-CV-HERE.md` with the new structure and the entries above**

- [ ] **Step 2: Run the contract test**

Run: `node --test tests/post-cv.test.mjs`
Expected: PASS.

- [ ] **Step 3: Run the existing doc test that pins the old names**

Run: `node --test tests/batch-list.test.mjs`
Expected: PASS; `digitalcv`, `it_jobs_resumes_bot` and `Пополнение` must still be present. The
current assertion in the `resume-posting doc` test (line 666 after the BL-4 merge) is
`/проверено 2026-12-12/`; replace it with `/Проверено:\*\* 2026-12-13/` because the checked date
moved. Do not weaken the rest of that test.

- [ ] **Step 4: Commit**

```powershell
git add POST-CV-HERE.md tests/batch-list.test.mjs
git commit -m "docs: build the verified resume publishing directory"
```

---

### Task 3: Add the README pointer and close BL-5

**Files:**
- Modify: `README.md` (after the §10 files table)
- Modify: `BACKLOG.md` (remove BL-5)
- Modify: `docs/DONE.md` (add BL-5 with `Status: done`)

**Interfaces:**
- Consumes: `POST-CV-HERE.md` sections and the evidence from Task 2.
- Produces: the user-facing pointer and the closed backlog item.

- [ ] **Step 1: Add one plain sentence after the §10 table**

```markdown
`POST-CV-HERE.md` — отдельный список: где опубликовать резюме, с ценой, модерацией и датой
проверки. В `channels.json` эти места не добавляются: там источники вакансий, а не площадки
для публикации.
```

- [ ] **Step 2: Move BL-5 to `docs/DONE.md`**

Cut the whole `## BL-5 — ...` item from `BACKLOG.md` and append it to `docs/DONE.md` with:

```markdown
**Status:** done 2026-12-13. `POST-CV-HERE.md` now holds <N> checked places in five sections,
<N> candidates and one paused place (`@digitalcv`); `tests/post-cv.test.mjs` pins the fields.
```

Fill `<N>` from the final file. Keep the original motivation, scope, plan, acceptance criteria and
related links. Add a short **Result** paragraph naming the checks that changed the list:
`@digitalcv` paused, `@uiux_jobs` no longer offers resumes, `@DevJobs_Resume` and
`@GameDev_and_Tech_resume` added, GeekLink pricing and moderation recorded from `t.me/geeklink_ru/583`.

- [ ] **Step 3: Run the backlog test**

Run: `node --test tests/backlog.test.mjs`
Expected: PASS; BL-5 is only in `docs/DONE.md`, and every open item still has `Status: open`.

- [ ] **Step 4: Run the full suite and verify**

Run: `npm test`
Expected: all tests pass.

Run: `npm run verify`
Expected: `verify: OK`.

- [ ] **Step 5: Commit**

```powershell
git add README.md BACKLOG.md docs/DONE.md docs/superpowers/specs/2026-12-13-post-cv-here-design.md docs/superpowers/plans/2026-12-13-post-cv-here.md
git commit -m "docs: link the resume directory and close BL-5"
```

---

## Handoff

- **Worktree:** `C:\Users\marug\.local\share\opencode\worktree\9ed0e2\post-cv-here`
- **Branch:** `feature/post-cv-here`
- **Start with:** Task 1; `git merge main` first if `main` moved.
- **Commands:** `node --test tests/post-cv.test.mjs`, `node --test tests/backlog.test.mjs`,
  `npm test`, `npm run verify`.
- **Expected output:** new test PASS, full suite PASS, `verify: OK`.
- **Open gates:** none blocking; `@digitalcv` handling and the services section are approved by
  default, and the user may overrule either after reading the file.
- **Files touched:** `POST-CV-HERE.md`, `tests/post-cv.test.mjs`, `tests/batch-list.test.mjs`,
  `README.md`, `BACKLOG.md`, `docs/DONE.md`, `docs/superpowers/specs/2026-12-13-post-cv-here-design.md`,
  `docs/superpowers/plans/2026-12-13-post-cv-here.md`, `docs/comprehension-log.md` (merge with
  main kept all rows).

## Completion (2026-12-13)

All three tasks are done on `feature/post-cv-here`:

- Task 1 — `5742ab5` `test: pin the POST-CV-HERE entry structure`.
- Task 2 — `1b5c4ec` `docs: build the verified resume publishing directory`.
- Task 3 — `3943903` `docs: link the resume directory and close BL-5`.
- Merge with `main` — `8760449`; the only conflict was `docs/comprehension-log.md`, resolved by
  keeping the BL-5 row and both BL-7 rows.

The review pass tightened the contract test to assert the actual `channels.json` sentences in the
intro and `Пополнение` and the README pointer, changed the candidate guide from «начинается со
слов» to «содержит слова» (matching the handle-first bullets and the spec example), and recorded
verifiable evidence for Sofi's tariff, the `@RunelloBot` card and the platform resume pages.

