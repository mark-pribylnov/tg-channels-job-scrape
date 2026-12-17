import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { usage } from '../start.mjs';

const read = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');
// README.md is the short user guide; README-2.md keeps the full reference.
const readReadme = async () => (await read('README-2.md')) + '\n' + (await read('README.md'));

test('README announces the automatic check at the top and links SERVICES.md', async () => {
  const readme = await readReadme();
  assert.match(readme, /Проверка сервисов/);
  assert.match(readme, /SERVICES-TO-CHECK\.md/);
  assert.match(readme, /--no-service-check/);
  assert.match(readme, /\| `SERVICES\.md`/);
  assert.match(readme, /\| `data\/services\.json`/);
  assert.match(readme, /node scripts\/find-services\.mjs/);
  assert.match(readme, /docs\/manuals\/services-directory\.ru\.md/);
  for (const needle of ['/start', 'FLOOD_WAIT', '--method agent', 'ДЕЙСТВИЕ ТРЕБУЕТСЯ', 'telegram.session']) {
    assert.ok(readme.includes(needle), needle);
  }
});

test('the services manual documents rules, commands, the gate and the pinned gap', async () => {
  const doc = await read('docs/manuals/services-directory.ru.md');
  for (const needle of [
    'scripts/services-signals.mjs', 'node scripts/find-services.mjs',
    'node scripts/check-services.mjs', 'node scripts/mark-service.mjs',
    'node scripts/build-services.mjs', 'npm run verify:services',
    '--no-service-check', 'verified', 'candidate', 'rejected',
    'pinned (manual)', '30', '180', 'два', 'checked', 'autoChecked',
    '/start', 'FLOOD_WAIT', '--method agent', 'ДЕЙСТВИЕ ТРЕБУЕТСЯ', 'botCheck',
    'telegram.session', 'агент',
  ]) assert.ok(doc.includes(needle), needle);
  assert.doesNotMatch(doc, /никогда не пишут|Боту не пишут|а не по ответу/);
});

test('the BL-7 spec no longer forbids messaging a bot', async () => {
  const spec = await read('docs/superpowers/specs/2026-12-13-services-directory-design.md');
  assert.doesNotMatch(spec, /Never message the bot|no bot messaging|messaging a bot to discover/);
  assert.match(spec, /issue #3|BL-12/);
});

test('docs describe linked channels, cadence and the role override', async () => {
  const readme = await readReadme();
  assert.match(readme, /linkedChannel|связанного канала/);
  assert.match(readme, /node scripts\/mark-service\.mjs <id> --role <slug>/);
  const manual = await read('docs/manuals/services-directory.ru.md');
  for (const needle of [
    'linkedChannel', 'lastPostAt', 'postsPerMonth', '--role', 'Роль',
    'канал молчит', 'роль не определена', '30', '180',
    'node scripts/mark-service.mjs <id> --role <slug>',
  ]) assert.ok(manual.includes(needle), needle);
  const en = await read('docs/manuals/en/services-directory.en.md');
  for (const needle of [
    'Linked channel and role', 'linkedChannel', 'lastPostAt', 'postsPerMonth', '--role', 'Роль',
    'node scripts/mark-service.mjs <id> --role <slug>',
  ]) assert.ok(en.includes(needle), needle);
});

test('README, usage and manuals state that contacts are not channels and --ok holds until a newer preview', async () => {
  const readme = await readReadme();
  const manual = await read('docs/manuals/services-directory.ru.md');
  const en = await read('docs/manuals/en/services-directory.en.md');
  const help = usage();
  assert.match(readme, /каналом не считаются/);
  assert.match(readme, /позже даты подтверждения/);
  assert.match(help, /Контакты админа и рекламы каналом/);
  assert.match(help, /позже даты подтверждения/);
  assert.match(manual, /Подтверждение держит вопросы/);
  assert.match(manual, /каналом не считается/);
  assert.match(en, /Confirmation holds the reasons/);
  assert.match(en, /is skipped unless the/);
});

test('README and usage mention the linked channel, cadence and the role override', async () => {
  const readme = await readReadme();
  const help = usage();
  for (const text of [readme, help]) {
    assert.match(text, /связанный канал|связанного канала/);
    assert.match(text, /linkedChannel/);
    assert.match(text, /lastPostAt/);
    assert.match(text, /postsPerMonth/);
    assert.match(text, /--role/);
    assert.match(text, /node scripts\/mark-service\.mjs <id> --role <slug>/);
  }
  assert.match(
    readme,
    /\|\s*задать роль сервису\s*\|\s*`node scripts\/mark-service\.mjs <id> --role <slug>`\s*\|/,
    'README §4 command table must list the role override',
  );
});

test('evidence README explains the services proofs', async () => {
  const doc = await read('evidence/README.md');
  assert.match(doc, /services-sample\.json/);
  assert.match(doc, /services-mining\.md/);
  assert.match(doc, /SERVICES\.md/);
});

test('the services manual documents the language and education filters', async () => {
  const doc = await read('docs/manuals/services-directory.ru.md');
  for (const needle of [
    'detectServiceLanguage', 'isEducationalExcluded', 'isProposableService',
    'isProposableEntry', 'language', '`uk`', 'перепроверяется', 'собеседован',
  ]) assert.ok(doc.includes(needle), needle);
});

test('README states the language and education filters', async () => {
  const readme = await readReadme();
  assert.match(readme, /Украинские сервисы, курсы/);
  assert.match(readme, /подготовка к собеседованиям/);
  assert.match(readme, /сервисы для изучения английского и других языков/);
  assert.match(readme, /удаляются из\s+`data\/services\.json`/);
  const manual = await read('docs/manuals/services-directory.ru.md');
  assert.match(manual, /сервисы для\s+изучения английского и любых других языков/);
  assert.match(manual, /удаляются из `data\/services\.json`/);
  const en = await read('docs/manuals/en/services-directory.en.md');
  assert.match(en, /learning English or any other\s+language/);
  assert.match(en, /deleted\s+from `data\/services\.json`/);
});

test('README, usage and manuals explain why the pre-run check and human confirmation are needed', async () => {
  const readme = await readReadme();
  const help = usage();
  const manual = await read('docs/manuals/services-directory.ru.md');
  const en = await read('docs/manuals/en/services-directory.en.md');
  for (const text of [readme, help, manual]) {
    assert.match(text, /зачем:/);
    assert.match(text, /почему подтверждает человек:/);
    assert.match(text, /мёртв/);
    assert.match(text, /автоматика видит только\s+ответ страницы/);
  }
  assert.match(en, /why a human confirms it every 180 days/);
  assert.match(en, /automation only sees that a page responds/);
});

test('the labeled services sample exists with 40 useful/not-useful rows', async () => {
  const sample = JSON.parse(await read('evidence/services-sample.json'));
  assert.equal(sample.rows.length, 40);
  for (const row of sample.rows) assert.ok(['useful', 'not-useful'].includes(row.label), row.id);
  assert.equal(sample.rows.filter((row) => row.label === 'useful').length, 6);
});

test('the second services sample has 40 labeled rows and links to the source posts', async () => {
  const sample = JSON.parse(await read('evidence/services-sample-2.json'));
  assert.equal(sample.rows.length, 40);
  for (const row of sample.rows) assert.ok(['useful', 'not-useful'].includes(row.label), row.id);
  assert.equal(sample.rows.filter((row) => row.label === 'useful').length, 2);
  const doc = await read('evidence/services-sample-2.md');
  assert.match(doc, /пост: https:\/\/t\.me\//);
  assert.match(doc, /Канал\/место:/);
});

test('the third services sample has 40 labeled rows and links to the source posts', async () => {
  const sample = JSON.parse(await read('evidence/services-sample-3.json'));
  assert.equal(sample.rows.length, 40);
  for (const row of sample.rows) assert.ok(['useful', 'not-useful'].includes(row.label), row.id);
  assert.equal(sample.rows.filter((row) => row.label === 'useful').length, 3);
  const doc = await read('evidence/services-sample-3.md');
  assert.match(doc, /пост: https:\/\/t\.me\//);
  assert.match(doc, /Канал\/место:/);
});

test('the fourth services sample has all 119 remaining rows and one useful site', async () => {
  const sample = JSON.parse(await read('evidence/services-sample-4.json'));
  assert.equal(sample.rows.length, 119);
  for (const row of sample.rows) assert.ok(['useful', 'not-useful'].includes(row.label), row.id);
  assert.equal(sample.rows.filter((row) => row.label === 'useful').length, 1);
  const doc = await read('evidence/services-sample-4.md');
  assert.match(doc, /пост: https:\/\/t\.me\//);
  assert.match(doc, /Канал\/место:/);
  assert.match(doc, /500 ₽/);
});

test('the fifth services batch has six rejected new candidates', async () => {
  const sample = JSON.parse(await read('evidence/services-sample-5.json'));
  assert.equal(sample.rows.length, 6);
  for (const row of sample.rows) assert.ok(['useful', 'not-useful'].includes(row.label), row.id);
  assert.equal(sample.rows.filter((row) => row.label === 'useful').length, 0);
  const doc = await read('evidence/services-sample-5.md');
  assert.match(doc, /пост: https:\/\/t\.me\//);
  assert.match(doc, /bio: https:\/\/t\.me\//);
});
