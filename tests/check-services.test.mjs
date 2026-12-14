import test from 'node:test';
import assert from 'node:assert/strict';
import { checkServices, markService, agentActionFor, renderCheckReport, main } from '../scripts/check-services.mjs';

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

const botEntry = (overrides = {}) => entry({
  id: 'jobs-bot', name: 'Jobs Bot', kind: 'bot', url: 'https://t.me/jobs_bot',
  what: 'Бот с вакансиями', checked: '2026-12-13', autoChecked: '', status: 'verified', statusReason: null,
  ...overrides,
});
const okCard = async () => ({ status: 200, finalUrl: 'https://t.me/jobs_bot', html: '<title>Jobs Bot</title>' });
const silent = async () => ({ answered: false, method: 'session', reason: 'бот не ответил на /start после 2 попыток' });

test('a verified bot whose card is fine but which stays silent becomes stale with a reason', async () => {
  const { registry: out, needsHuman } = await checkServices({
    registry: registry(botEntry()), now: day(13), fetchText: okCard, botProbe: silent,
  });
  assert.equal(out.services[0].status, 'stale');
  assert.match(out.services[0].statusReason, /не ответил/);
  assert.equal(out.services[0].botCheck.answered, false);
  assert.equal(out.services[0].botCheck.method, 'session');
  assert.match(out.services[0].botCheck.reason, /не ответил/);
  assert.match(needsHuman[0].reason, /не ответил/);
  assert.deepEqual(validateRegistry(out), []);
});

test('a long session reason is trimmed to the botCheck 200-char limit', async () => {
  const probe = async () => ({ answered: false, method: 'session', reason: 'x'.repeat(300) });
  const { registry: out } = await checkServices({
    registry: registry(botEntry()), now: day(13), fetchText: okCard, botProbe: probe,
  });
  assert.equal(out.services[0].botCheck.reason.length, 200);
  assert.deepEqual(validateRegistry(out), []);
});

test('a missing session does not stamp botCheck.at, so the next run asks again', async () => {
  const probe = async () => ({ answered: null, method: 'session', reason: 'нет сессии — node start.mjs --login' });
  const first = await checkServices({ registry: registry(botEntry()), now: day(13), fetchText: okCard, botProbe: probe });
  assert.match(first.needsHuman[0].reason, /--login/);
  assert.equal(first.registry.services[0].botCheck, undefined);
  const second = await checkServices({ registry: first.registry, now: day(14), fetchText: okCard, botProbe: probe });
  assert.match(second.needsHuman[0].reason, /--login/);
  assert.equal(second.registry.services[0].botCheck, undefined);
});

test('a bot confirmed dead by the card check is not re-probed or downgraded to stale', async () => {
  const first = await checkServices({
    registry: registry(botEntry()), now: new Date('2026-11-01T12:00:00Z'),
    fetchText: async () => ({ status: 404, finalUrl: 'https://t.me/jobs_bot', html: '' }),
    botProbe: async () => ({ answered: true, method: 'session', reply: 'ok', replyAt: '2026-11-01' }),
  });
  let probed = 0;
  const second = await checkServices({
    registry: first.registry, cache: first.cache, now: day(12),
    fetchText: async () => ({ status: 404, finalUrl: 'https://t.me/jobs_bot', html: '' }),
    botProbe: async () => { probed++; return silent(); },
  });
  assert.equal(second.registry.services[0].status, 'dead');
  assert.match(second.registry.services[0].statusReason, /404/);
  assert.equal(probed, 0);
});

test('the bot probe is capped by --limit', async () => {
  const data = registry(botEntry());
  data.services.push(botEntry({ id: 'two-bot', url: 'https://t.me/two_bot' }));
  const probed = [];
  await checkServices({
    registry: data, now: day(13), limit: 1,
    fetchText: async (url) => ({ status: 200, finalUrl: url, html: '<title>X</title>' }),
    botProbe: async (handle) => { probed.push(handle); return { answered: true, method: 'session' }; },
  });
  assert.equal(probed.length, 1);
});

test('a t.me handle that does not end in bot is never sent /start', async () => {
  const data = registry(botEntry({ id: 'not-a-bot', url: 'https://t.me/real_user' }));
  const probed = [];
  const { needsHuman } = await checkServices({
    registry: data, now: day(13), fetchText: okCard,
    botProbe: async (handle) => { probed.push(handle); return { answered: true, method: 'session' }; },
  });
  assert.deepEqual(probed, []);
  assert.match(needsHuman[0].reason, /бот/);
});

test('a silent candidate stays a candidate and only goes to the human list', async () => {
  const candidate = botEntry({ status: 'candidate', checked: '', what: 'Бот с вакансиями' });
  const { registry: out, needsHuman } = await checkServices({
    registry: registry(candidate), now: day(13), fetchText: okCard, botProbe: silent,
  });
  assert.equal(out.services[0].status, 'candidate');
  assert.match(needsHuman[0].reason, /не ответил/);
  assert.deepEqual(validateRegistry(out), []);
});

test('an answered /start is stored with its date, capability and description', async () => {
  const candidate = botEntry({ status: 'candidate', checked: '', what: '' });
  const probe = async () => ({ answered: true, method: 'session', reply: 'Пришлите резюме', replyAt: '2026-12-13' });
  const { registry: out, needsHuman } = await checkServices({
    registry: registry(candidate), now: day(13), fetchText: okCard, botProbe: probe,
  });
  assert.equal(out.services[0].botCheck.answered, true);
  assert.equal(out.services[0].botCheck.reply, 'Пришлите резюме');
  assert.equal(out.services[0].botCheck.replyAt, '2026-12-13');
  assert.equal(out.services[0].botCheck.canPost, 'resume');
  assert.equal(out.services[0].what, 'Пришлите резюме');
  assert.deepEqual(needsHuman, []);
});

test('an empty description with no reply is routed to the agent in the report', async () => {
  const candidate = botEntry({ status: 'candidate', checked: '', what: '' });
  const { registry: out, needsHuman } = await checkServices({
    registry: registry(candidate), now: day(13),
    fetchText: async () => ({ status: 200, finalUrl: 'https://t.me/jobs_bot', html: '<title>Jobs Bot</title>' }),
    botProbe: silent,
  });
  assert.equal(out.services[0].botCheck.method, 'agent');
  assert.match(needsHuman[0].reason, /агент/);
  assert.equal(needsHuman[0].botCheck.method, 'agent');
});

test('a missing session is a documented reason, not a crash or a status change', async () => {
  const probe = async () => ({ answered: null, method: 'session', reason: 'нет сессии — node start.mjs --login' });
  const { registry: out, needsHuman } = await checkServices({
    registry: registry(botEntry()), now: day(13), fetchText: okCard, botProbe: probe,
  });
  assert.equal(out.services[0].status, 'verified');
  assert.match(needsHuman[0].reason, /--login/);
  assert.deepEqual(validateRegistry(out), []);
});

test('dead, rejected and website entries are never probed, even with force', async () => {
  const data = registry(botEntry());
  data.services.push(botEntry({ id: 'dead-bot', status: 'dead', statusReason: 'x' }));
  data.services.push(botEntry({ id: 'rejected-bot', status: 'rejected', statusReason: 'x' }));
  data.services.push(entry({ id: 'site' }));
  const probed = [];
  await checkServices({
    registry: data, now: day(13), force: true,
    fetchText: async (url) => ({ status: 200, finalUrl: url, html: '<title>X</title>' }),
    botProbe: async (handle) => { probed.push(handle); return { answered: true, method: 'session' }; },
  });
  assert.deepEqual(probed, ['jobs_bot']);
});

test('markService records --method agent and keeps the bot check date', () => {
  const data = registry(botEntry({
    status: 'candidate', checked: '',
    botCheck: { at: '2026-12-13', answered: false, method: 'session', reason: 'не ответил' },
  }));
  const ok = markService(data, 'jobs-bot', { verdict: 'ok', method: 'agent', today: day(20) });
  assert.equal(ok.entry.botCheck.method, 'agent');
  assert.equal(ok.entry.botCheck.at, '2026-12-13');
  assert.throws(() => markService(registry(botEntry()), 'jobs-bot', { verdict: 'ok', method: 'bot' }), /session, agent/);
});

test('agentActionFor returns an explicit action line with a copy-paste prompt', () => {
  const item = {
    id: 'jobs-bot', url: 'https://t.me/jobs_bot', kind: 'bot', reason: 'пустое описание',
    what: '', botCheck: { at: '2026-12-14', answered: false, method: 'agent', reply: '' },
  };
  const action = agentActionFor(item);
  assert.match(action, /ДЕЙСТВИЕ ТРЕБУЕТСЯ/);
  assert.match(action, /jobs-bot/);
  assert.match(action, /https:\/\/t\.me\/jobs_bot/);
  assert.match(action, /mark-service\.mjs jobs-bot --ok --method agent/);
  assert.match(action, /--dead --reason "…" --method agent/);
  assert.match(action, /агентом/i);
  assert.equal(agentActionFor({ ...item, botCheck: null }), null);
  assert.equal(agentActionFor({ ...item, botCheck: { at: '2026-12-14', method: 'session' } }), null);
});

test('the report shows the bot reply, its method and the agent prompt for agent rows', () => {
  const report = renderCheckReport([
    {
      id: 'jobs-bot', url: 'https://t.me/jobs_bot', kind: 'bot', status: 'verified',
      checked: '2026-12-13', autoChecked: '2026-12-14', reason: 'бот не ответил',
      what: 'Бот вакансий',
      botCheck: { at: '2026-12-14', answered: true, method: 'session', reply: 'Пришлите резюме', replyAt: '2026-12-14', canPost: 'resume' },
    },
    {
      id: 'agent-bot', url: 'https://t.me/agent_bot', kind: 'bot', status: 'candidate',
      checked: '', autoChecked: '2026-12-14', reason: 'пустое описание — нужна оценка агентом',
      what: '', botCheck: { at: '2026-12-14', answered: false, method: 'agent', reply: '', canPost: 'unknown' },
    },
  ]);
  assert.match(report, /Пришлите резюме/);
  assert.match(report, /session/);
  assert.match(report, /ДЕЙСТВИЕ ТРЕБУЕТСЯ/);
  assert.match(report, /mark-service\.mjs agent-bot --ok --method agent/);
});

test('main prints the agent action line for an agent-required row', async () => {
  const { mkdtemp, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'main-bot-'));
  const registryPath = join(dir, 'services.json');
  await writeFile(registryPath, JSON.stringify(registry(botEntry({ status: 'candidate', checked: '', what: '' }))));
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  try {
    await main(
      ['--registry', registryPath, '--cache', join(dir, 'cache.json'), '--report', join(dir, 'report.md')],
      { botProbe: silent, now: day(13) },
    );
  } finally {
    console.log = original;
  }
  const output = logs.join('\n');
  assert.match(output, /ДЕЙСТВИЕ ТРЕБУЕТСЯ/);
  assert.match(output, /mark-service\.mjs jobs-bot --ok --method agent/);
});

test('main creates and closes the session probe when none is injected', async () => {
  const { mkdtemp, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'main-probe-'));
  const registryPath = join(dir, 'services.json');
  await writeFile(registryPath, JSON.stringify(registry(entry())));
  let created = 0;
  let closed = 0;
  const createProbe = async () => {
    created++;
    return {
      probe: async () => ({ answered: true, method: 'session' }),
      close: async () => { closed++; },
    };
  };
  const original = console.log;
  console.log = () => {};
  try {
    await main(
      ['--registry', registryPath, '--cache', join(dir, 'cache.json'), '--report', join(dir, 'report.md')],
      { createProbe, now: day(13) },
    );
  } finally {
    console.log = original;
  }
  assert.equal(created, 1);
  assert.equal(closed, 1);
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
