import test from 'node:test';
import assert from 'node:assert/strict';
import { checkServices, markService } from '../scripts/check-services.mjs';

const day = (n) => new Date(`2026-12-${String(n).padStart(2, '0')}T12:00:00Z`);

const entry = (overrides = {}) => ({
  id: 'h-careers', name: 'h.careers', kind: 'website', url: 'https://h.careers/',
  category: 'boards', what: 'Доска вакансий', price: '', language: 'ru',
  sources: [{ channel: 'hcareers_jobs', foundIn: 'bio', snippet: 'h.careers' }],
  checked: '2026-12-13', autoChecked: '', status: 'verified', statusReason: null, ...overrides,
});
const registry = (service = entry()) => ({
  version: 1, categories: [{ id: 'boards', label: 'Доски' }], services: [service],
});

test('a fresh autoChecked entry costs no request', async () => {
  let calls = 0;
  const { checked } = await checkServices({
    registry: registry(entry({ autoChecked: '2026-12-10' })),
    now: day(13),
    fetchText: async () => { calls++; return { status: 200, finalUrl: 'x', html: '<title>X</title>' }; },
  });
  assert.equal(calls, 0);
  assert.equal(checked, 0);
});

test('a successful page updates autoChecked and backfills empty text', async () => {
  const { registry: out, needsHuman } = await checkServices({
    registry: registry(entry({ name: '', what: '' })),
    now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://h.careers/', html: '<title>H Careers</title><meta name="description" content="Вакансии для продактов">' }),
  });
  assert.equal(out.services[0].autoChecked, '2026-12-13');
  assert.equal(out.services[0].name, 'H Careers');
  assert.equal(out.services[0].what, 'Вакансии для продактов');
  assert.deepEqual(needsHuman, []);
});

test('a soft-404 page is suspect: date unchanged, human list has a reason', async () => {
  const { registry: out, needsHuman } = await checkServices({
    registry: registry(entry({ autoChecked: '' })),
    now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://h.careers/', html: '<title>Domain for sale</title>' }),
  });
  assert.equal(out.services[0].autoChecked, '');
  assert.equal(out.services[0].status, 'verified');
  assert.match(needsHuman[0].reason, /404|парков|domain/i);
});

test('a generic Telegram Contact page does not confirm a bot', async () => {
  const { needsHuman, registry: out } = await checkServices({
    registry: registry(entry({ kind: 'bot', url: 'https://t.me/x_bot', autoChecked: '' })),
    now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://t.me/x_bot', html: '<title>Telegram: Contact @x_bot</title>' }),
  });
  assert.equal(out.services[0].autoChecked, '');
  assert.match(needsHuman[0].reason, /бот|Contact/);
});

test('one hard failure is recorded, two after 24h mark dead', async () => {
  const first = await checkServices({
    registry: registry(entry({ autoChecked: '' })),
    now: day(10),
    fetchText: async () => ({ status: 404, finalUrl: 'https://h.careers/', html: '' }),
  });
  assert.equal(first.registry.services[0].status, 'verified');
  assert.equal(first.cache['https://h.careers/'].failures.length, 1);
  const second = await checkServices({
    registry: first.registry, cache: first.cache, now: day(12),
    fetchText: async () => ({ status: 404, finalUrl: 'https://h.careers/', html: '' }),
  });
  assert.equal(second.registry.services[0].status, 'dead');
  assert.match(second.registry.services[0].statusReason, /404/);
});

test('an offline run marks nothing dead, even twice', async () => {
  const first = await checkServices({
    registry: registry(entry({ autoChecked: '' })),
    now: day(13),
    fetchText: async () => { throw new Error('getaddrinfo ENOTFOUND'); },
  });
  assert.equal(first.registry.services[0].status, 'verified');
  assert.equal(first.cache['https://h.careers/'].lastError, 'getaddrinfo ENOTFOUND');
  assert.equal(first.needsHuman.length, 1);
  const second = await checkServices({
    registry: first.registry, cache: first.cache, now: day(20), force: true,
    fetchText: async () => { throw new Error('getaddrinfo ENOTFOUND'); },
  });
  assert.equal(second.registry.services[0].status, 'verified');
});

test('180 days since the human check puts a verified entry on the human list', async () => {
  const { needsHuman } = await checkServices({
    registry: registry(entry({ checked: '2026-06-01', autoChecked: '2026-12-10' })),
    now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://h.careers/', html: '<title>H</title>' }),
  });
  assert.match(needsHuman[0].reason, /180|полгода/);
});

test('dead and rejected entries are not checked again', async () => {
  let calls = 0;
  const data = registry(entry());
  data.services.push({ ...structuredClone(entry({ id: 'dead-one' })), status: 'dead', statusReason: 'x' });
  data.services.push({ ...structuredClone(entry({ id: 'rejected-one' })), status: 'rejected', statusReason: 'x' });
  await checkServices({
    registry: data, now: day(13),
    fetchText: async () => { calls++; return { status: 200, finalUrl: 'x', html: '<title>X</title>' }; },
  });
  assert.equal(calls, 1);
});

test('markService --ok sets both dates; --dead requires a reason', () => {
  const ok = markService(registry(entry({ autoChecked: '' })), 'h-careers', { verdict: 'ok', today: day(20) });
  assert.equal(ok.entry.checked, '2026-12-20');
  assert.equal(ok.entry.autoChecked, '2026-12-20');
  const dead = markService(registry(), 'h-careers', { verdict: 'dead', reason: 'домен продан', today: day(20) });
  assert.equal(dead.entry.status, 'dead');
  assert.equal(dead.entry.statusReason, 'домен продан');
  assert.throws(() => markService(registry(), 'h-careers', { verdict: 'dead' }), /reason/);
});

test('a long page description is trimmed to the 200-char what limit', async () => {
  const long = 'Вакансии и стажировки для продактов, '.repeat(10);
  const { registry: out } = await checkServices({
    registry: registry(entry({ name: '', what: '' })),
    now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://h.careers/', html: `<title>H</title><meta name="description" content="${long}">` }),
  });
  assert.ok(out.services[0].what.length <= 200, String(out.services[0].what.length));
});

import { validateRegistry } from '../scripts/services-registry.mjs';

test('two hard failures never turn an unapproved candidate into an invalid dead entry', async () => {
  const candidate = entry({ id: 'cand', what: '', checked: '', status: 'candidate', autoChecked: '' });
  const first = await checkServices({
    registry: registry(candidate), now: day(10),
    fetchText: async () => ({ status: 404, finalUrl: 'https://h.careers/', html: '' }),
  });
  const second = await checkServices({
    registry: first.registry, cache: first.cache, now: day(12),
    fetchText: async () => ({ status: 404, finalUrl: 'https://h.careers/', html: '' }),
  });
  assert.equal(second.registry.services[0].status, 'candidate');
  assert.deepEqual(validateRegistry(second.registry), []);
});

test('markService --ok publishes a candidate that already has what', () => {
  const data = registry(entry({ status: 'candidate', checked: '', autoChecked: '' }));
  const ok = markService(data, 'h-careers', { verdict: 'ok', today: day(20) });
  assert.equal(ok.entry.status, 'verified');
  assert.equal(ok.entry.checked, '2026-12-20');
  assert.throws(
    () => markService(registry(entry({ status: 'candidate', what: '', checked: '', autoChecked: '' })), 'h-careers', { verdict: 'ok' }),
    /what/,
  );
});

test('saveCheckState rebuilds SERVICES.md when it is given a path', async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { readFile } = await import('node:fs/promises');
  const { renderServices } = await import('../scripts/services-registry.mjs');
  const { saveCheckState } = await import('../scripts/check-services.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'save-state-'));
  const data = registry(entry({ autoChecked: '2026-12-20' }));
  await saveCheckState(
    { registry: data, cache: {}, needsHuman: [] },
    { registryPath: join(dir, 'services.json'), cachePath: join(dir, 'cache.json'), reportPath: join(dir, 'report.md'), servicesPath: join(dir, 'SERVICES.md') },
  );
  assert.equal(await readFile(join(dir, 'SERVICES.md'), 'utf8'), renderServices(data));
});
