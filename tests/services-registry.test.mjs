import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRegistry, validateRegistry, REGISTRY_PATH } from '../scripts/services-registry.mjs';

const seed = await loadRegistry();

test('the seed registry is valid with 9 categories and the known services', () => {
  assert.deepEqual(validateRegistry(seed), []);
  assert.equal(seed.categories.length, 9);
  assert.deepEqual(seed.services.map((s) => s.id), [...seed.services.map((s) => s.id)].sort());
  for (const id of ['sofi', 'youngjunior', 'h-careers', 'bot-h4companies-bot', 'bot-it-jobs-resumes-bot', 'solvery']) {
    assert.ok(seed.services.some((s) => s.id === id), id);
  }
});

test('validateRegistry rejects duplicate ids and unknown categories', () => {
  const dup = structuredClone(seed);
  dup.services.push(structuredClone(dup.services[0]));
  assert.match(validateRegistry(dup).join('\n'), /duplicate id/);
  const bad = structuredClone(seed);
  bad.services[0].category = 'nope';
  assert.match(validateRegistry(bad).join('\n'), /unknown category/);
});

test('validateRegistry requires what, sources and checked on verified entries', () => {
  const bad = structuredClone(seed);
  bad.services[0].what = '';
  assert.match(validateRegistry(bad).join('\n'), /what/);
  const noSource = structuredClone(seed);
  noSource.services[0].sources = [];
  assert.match(validateRegistry(noSource).join('\n'), /source/);
  const noDate = structuredClone(seed);
  noDate.services[0].checked = '';
  assert.match(validateRegistry(noDate).join('\n'), /checked/);
});

test('autoChecked is empty or a date', () => {
  const ok = structuredClone(seed);
  ok.services[0].autoChecked = '';
  assert.deepEqual(validateRegistry(ok), []);
  const bad = structuredClone(seed);
  bad.services[0].autoChecked = 'вчера';
  assert.match(validateRegistry(bad).join('\n'), /autoChecked/);
});

test('a bot needs a t.me handle and no website', () => {
  const bot = seed.services.find((s) => s.kind === 'bot');
  assert.match(bot.url, /^https:\/\/t\.me\/[A-Za-z][A-Za-z0-9_]{3,31}$/);
  const bad = structuredClone(seed);
  bad.services.find((s) => s.kind === 'bot').url = 'https://example.com';
  assert.match(validateRegistry(bad).join('\n'), /bot url/);
});

test('a price carries the date it was checked', () => {
  const bad = structuredClone(seed);
  bad.services.find((s) => s.id === 'sofi').price = 'от 245 ₽/неделю';
  assert.match(validateRegistry(bad).join('\n'), /price date/);
});

test('rejected, stale and dead need a reason', () => {
  const bad = structuredClone(seed);
  bad.services[0].status = 'dead';
  bad.services[0].statusReason = '';
  assert.match(validateRegistry(bad).join('\n'), /statusReason/);
});

test('REGISTRY_PATH points at data/services.json', () => {
  assert.match(REGISTRY_PATH.replaceAll('\\', '/'), /data\/services\.json$/);
});
