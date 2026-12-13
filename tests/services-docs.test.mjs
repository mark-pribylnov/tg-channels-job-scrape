import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');

test('README announces the automatic check at the top and links SERVICES.md', async () => {
  const readme = await read('README.md');
  assert.match(readme, /Проверка сервисов/);
  assert.match(readme, /SERVICES-TO-CHECK\.md/);
  assert.match(readme, /--no-service-check/);
  assert.match(readme, /\| `SERVICES\.md`/);
  assert.match(readme, /\| `data\/services\.json`/);
  assert.match(readme, /node scripts\/find-services\.mjs/);
  assert.match(readme, /docs\/manuals\/services-directory\.md/);
});

test('the services manual documents rules, commands, the gate and the pinned gap', async () => {
  const doc = await read('docs/manuals/services-directory.md');
  for (const needle of [
    'scripts/services-signals.mjs', 'node scripts/find-services.mjs',
    'node scripts/check-services.mjs', 'node scripts/mark-service.mjs',
    'node scripts/build-services.mjs', 'npm run verify:services',
    '--no-service-check', 'verified', 'candidate', 'rejected',
    'pinned (manual)', '30', '180', 'два', 'checked', 'autoChecked',
  ]) assert.ok(doc.includes(needle), needle);
});

test('evidence README explains the services proofs', async () => {
  const doc = await read('evidence/README.md');
  assert.match(doc, /services-sample\.json/);
  assert.match(doc, /services-mining\.md/);
  assert.match(doc, /SERVICES\.md/);
});

test('the labeled services sample exists with 40 useful/not-useful rows', async () => {
  const sample = JSON.parse(await read('evidence/services-sample.json'));
  assert.equal(sample.rows.length, 40);
  for (const row of sample.rows) assert.ok(['useful', 'not-useful'].includes(row.label), row.id);
  assert.equal(sample.rows.filter((row) => row.label === 'useful').length, 6);
});
