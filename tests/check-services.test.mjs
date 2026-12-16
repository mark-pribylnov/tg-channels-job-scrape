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

const SERVICE = {
  id: 's', name: 'Gamedev HR Bot', kind: 'bot', url: 'https://t.me/gamedevHR_bot',
  category: 'other', what: 'Вакансии в геймдеве', sources: [{ channel: null, foundIn: 'chat (manual)', snippet: '@gamedevjob' }],
  checked: '2026-12-01', autoChecked: '2026-12-01', status: 'verified', statusReason: null, role: '',
};
const REG = {
  version: 1,
  categories: [{ id: 'other', label: 'Другое' }],
  roles: [{ id: 'gamedev', label: 'Геймдев' }, { id: 'design', label: 'Дизайн' }],
  services: [structuredClone(SERVICE)],
};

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

test('silent linked channel goes to the human list; 180 days marks stale', async () => {
  const now = new Date('2026-12-14T00:00:00Z');
  const service = { id: 's', kind: 'bot', url: 'https://t.me/gamedevHR_bot', category: 'other',
    what: 'x', sources: [{ channel: null, foundIn: 'chat (manual)', snippet: '@gamedevjob' }],
    checked: '2026-12-01', autoChecked: '2026-12-01', status: 'verified', role: '' };
  const preview = { ok: true, lastPostAt: '2026-11-01', postsPerMonth: 1, title: 'g', description: 'games' };
  const r = await checkServices({ registry: { version: 1, services: [service] }, now,
    previewFetch: async () => preview });
  assert.match(r.needsHuman[0].reason, /канал молчит/);
  assert.equal(r.registry.services[0].linkedChannel, 'gamedevjob');
  assert.equal(r.registry.services[0].lastPostAt, '2026-11-01');
  assert.equal(r.registry.services[0].postsPerMonth, 1);
  assert.equal(r.registry.services[0].status, 'verified');
  const old = await checkServices({ registry: { version: 1, services: [{ ...service,
    lastPostAt: '2026-05-01' }] }, now, previewFetch: async () => ({ ...preview, lastPostAt: '2026-05-01' }) });
  assert.equal(old.registry.services[0].status, 'stale');
  assert.match(old.registry.services[0].statusReason, /канал сервиса молчит/);
});

test('mark-service --ok reverses silence stale until a newer preview is fetched', async () => {
  const now = new Date('2026-12-14T00:00:00Z');
  const service = { ...SERVICE, role: 'design' };
  const silent = { ok: true, title: 'g', description: '', lastPostAt: '2026-05-01', postsPerMonth: 0 };
  const first = await checkServices({
    registry: { version: 1, services: [service] }, now,
    previewFetch: async () => silent,
  });
  assert.equal(first.registry.services[0].status, 'stale');
  assert.equal(first.linkedCache.gamedevjob.fetchedAt, '2026-12-14');
  assert.equal(first.linkedChecked, 1);

  const confirmed = markService(first.registry, 's', { verdict: 'ok', today: new Date('2026-12-14T12:00:00Z') });
  assert.equal(confirmed.entry.status, 'verified');
  assert.equal(confirmed.entry.checked, '2026-12-14');

  let previewCalls = 0;
  const samePreview = await checkServices({
    registry: confirmed.registry, linkedCache: first.linkedCache, now: day(15),
    previewFetch: async () => { previewCalls++; throw new Error('fresh cache must be reused'); },
  });
  assert.equal(previewCalls, 0);
  assert.equal(samePreview.linkedChecked, 0);
  assert.equal(samePreview.registry.services[0].status, 'verified');
  assert.equal(samePreview.registry.services[0].statusReason, null);

  const newer = await checkServices({
    registry: confirmed.registry, linkedCache: first.linkedCache, now: new Date('2027-01-20T00:00:00Z'),
    fetchText: async () => ({ status: 200, finalUrl: 'https://t.me/gamedevHR_bot', html: '<title>X</title>' }),
    previewFetch: async () => silent,
  });
  assert.equal(newer.linkedChecked, 1);
  assert.equal(newer.registry.services[0].status, 'stale');
  assert.match(newer.registry.services[0].statusReason, /канал сервиса молчит/);
});

test('a human confirmation silences reasons from a preview fetched on or before the checked date', async () => {
  const now = new Date('2026-12-16T00:00:00Z');
  const service = {
    id: 's', name: '', kind: 'bot', url: 'https://t.me/gamedevHR_bot', category: 'other',
    what: 'x', sources: [{ channel: null, foundIn: 'chat (manual)', snippet: '@gamedevjob' }],
    checked: '2026-12-16', autoChecked: '2026-12-16', status: 'verified', statusReason: null, role: '',
  };
  const failedPreview = { ok: false, reason: 'канал не найден: gamedevjob', fetchedAt: '2026-12-15' };
  const cached = await checkServices({
    registry: { version: 1, services: [service] },
    linkedCache: { gamedevjob: failedPreview },
    now,
    previewFetch: async () => { throw new Error('fresh cache must be reused'); },
  });
  assert.deepEqual(cached.needsHuman, []);
  assert.equal(cached.registry.services[0].status, 'verified');

  const sameDay = await checkServices({
    registry: { version: 1, services: [service] },
    now,
    previewFetch: async () => ({ ok: false, reason: 'канал не найден: gamedevjob' }),
  });
  assert.deepEqual(sameDay.needsHuman, []);

  // A preview fetched after the confirmation asks the human again: silence,
  // missing role and a failed preview all come back.
  const newer = await checkServices({
    registry: { version: 1, services: [{ ...service, checked: '2026-12-15' }] },
    now,
    previewFetch: async () => ({ ok: true, title: 'g', description: '', lastPostAt: '2026-05-01', postsPerMonth: 0 }),
  });
  assert.match(newer.needsHuman[0].reason, /канал молчит/);
  assert.match(newer.needsHuman[0].reason, /роль не определена/);

  const newerFailure = await checkServices({
    registry: { version: 1, services: [{ ...service, checked: '2026-12-15' }] },
    now,
    previewFetch: async () => ({ ok: false, reason: 'канал не найден: gamedevjob' }),
  });
  assert.match(newerFailure.needsHuman[0].reason, /канал @gamedevjob/);
});

test('failed preview is non-fatal and a human role is preserved', async () => {
  const r = await checkServices({ registry: { version: 1, services: [{ ...SERVICE, role: 'design' }] },
    now: day(14), previewFetch: async () => ({ ok: false, reason: 'offline' }) });
  assert.equal(r.registry.services[0].role, 'design');
  assert.equal(r.registry.services[0].status, 'verified');
  assert.equal(r.checked, 0);
  assert.equal(r.failed, 0);
  assert.match(r.needsHuman[0].reason, /offline/);
  assert.equal(r.linkedCache.gamedevjob.ok, false);
});

test('markService --role sets the role only', () => {
  const { entry } = markService(REG, 's', { role: 'gamedev' });
  assert.equal(entry.role, 'gamedev');
  assert.equal(entry.status, 'verified');
  assert.equal(entry.checked, '2026-12-01');
});

test('cached preview is reused and a human role is not overwritten', async () => {
  let calls = 0;
  const cached = { ok: true, title: 'Anything', description: 'whatever', lastPostAt: '2026-12-01', postsPerMonth: 2, fetchedAt: '2026-12-10' };
  const r = await checkServices({
    registry: { version: 1, services: [{ ...SERVICE, role: 'design' }] },
    linkedCache: { gamedevjob: cached },
    now: day(14),
    previewFetch: async () => { calls++; throw new Error('network must not be called'); },
  });
  assert.equal(calls, 0);
  assert.equal(r.registry.services[0].role, 'design');
  assert.equal(r.registry.services[0].linkedChannel, 'gamedevjob');
  assert.equal(r.registry.services[0].lastPostAt, '2026-12-01');
  assert.equal(r.registry.services[0].postsPerMonth, 2);
  assert.equal(r.linkedCache.gamedevjob.lastPostAt, '2026-12-01');
  assert.deepEqual(r.needsHuman, []);
});

test('role is guessed from the service and preview only when empty', async () => {
  const r = await checkServices({
    registry: { version: 1, services: [{ ...SERVICE, role: '' }] },
    now: day(14),
    previewFetch: async () => ({ ok: true, title: 'Gamedev jobs', description: 'games', lastPostAt: '2026-12-01', postsPerMonth: 1 }),
  });
  assert.equal(r.registry.services[0].role, 'gamedev');
  assert.deepEqual(r.needsHuman, []);
});

test('ambiguous role asks the human with the exact --role command', async () => {
  const r = await checkServices({
    registry: { version: 1, services: [{ ...SERVICE, name: '', what: 'x', role: '' }] },
    now: day(14),
    previewFetch: async () => ({ ok: true, title: 'g', description: '', lastPostAt: '2026-12-01', postsPerMonth: 0 }),
  });
  assert.equal(r.registry.services[0].role, '');
  assert.match(r.needsHuman[0].reason, /роль не определена/);
  assert.ok(r.needsHuman[0].reason.includes('node scripts/mark-service.mjs s --role <slug>'));
});

test('service URL and linked channel reasons merge into one human entry', async () => {
  const r = await checkServices({
    registry: { version: 1, services: [{ ...SERVICE, role: 'design', autoChecked: '' }] },
    now: day(14),
    fetchText: async () => ({ status: 500, finalUrl: 'https://t.me/gamedevHR_bot', html: '' }),
    previewFetch: async () => ({ ok: true, title: 'Gamedev', description: '', lastPostAt: '2026-11-01', postsPerMonth: 1 }),
  });
  assert.equal(r.needsHuman.length, 1);
  assert.match(r.needsHuman[0].reason, /HTTP 500/);
  assert.match(r.needsHuman[0].reason, /канал молчит/);
  assert.equal(r.needsHuman[0].reason.split('; ').length, 2);
  assert.equal(r.checked, 1);
  assert.equal(r.failed, 1);
});

test('180-day silence never changes a candidate status', async () => {
  const r = await checkServices({
    registry: { version: 1, services: [{ ...SERVICE, role: 'design', status: 'candidate', checked: '', statusReason: null }] },
    now: day(14),
    previewFetch: async () => ({ ok: true, title: 'g', description: '', lastPostAt: '2026-05-01', postsPerMonth: 0 }),
  });
  assert.equal(r.registry.services[0].status, 'candidate');
  assert.equal(r.registry.services[0].statusReason, null);
  assert.match(r.needsHuman[0].reason, /канал молчит/);
});

test('dead and rejected services are not linked-preview-checked and get no linked writes or reasons', async () => {
  let calls = 0;
  const make = (id, url, status, statusReason) => ({
    ...SERVICE, id, url, name: '', what: 'x', role: '', status, statusReason,
    sources: [{ channel: null, foundIn: 'chat (manual)', snippet: '@gamedevjob' }],
  });
  const rejected = make('rejected-s', 'https://t.me/rejected_bot', 'rejected', 'не подходит');
  const dead = make('dead-s', 'https://t.me/dead_bot', 'dead', 'умер');
  const r = await checkServices({
    registry: { version: 1, services: [rejected, dead] },
    now: day(14),
    previewFetch: async () => {
      calls++;
      return { ok: true, title: 'Gamedev', description: 'games', lastPostAt: '2026-05-01', postsPerMonth: 1 };
    },
  });
  assert.equal(calls, 0);
  assert.deepEqual(r.needsHuman, []);
  for (const out of r.registry.services) {
    assert.equal(out.linkedChannel, undefined);
    assert.equal(out.lastPostAt, undefined);
    assert.equal(out.postsPerMonth, undefined);
    assert.equal(out.role, '');
    assert.equal(out.status, out.id === 'dead-s' ? 'dead' : 'rejected');
  }
  assert.deepEqual(Object.keys(r.linkedCache), []);
});

test('linked preview queue honors limit; unselected services are left unchanged', async () => {
  let calls = 0;
  const services = ['chanone', 'chantwo'].map((handle, i) => ({
    ...SERVICE, id: `s${i}`, url: `https://t.me/bot${i}_bot`, name: '', what: 'x', role: '',
    sources: [{ channel: null, foundIn: 'chat (manual)', snippet: `@${handle}` }],
  }));
  const r = await checkServices({
    registry: { version: 1, services },
    now: day(14),
    limit: 1,
    previewFetch: async () => {
      calls++;
      return { ok: true, title: 'g', description: '', lastPostAt: '2026-12-01', postsPerMonth: 1 };
    },
  });
  assert.equal(calls, 1);
  assert.equal(r.registry.services[0].linkedChannel, 'chanone');
  assert.equal(r.registry.services[0].lastPostAt, '2026-12-01');
  assert.equal(r.registry.services[0].postsPerMonth, 1);
  assert.equal(r.registry.services[1].linkedChannel, undefined);
  assert.equal(r.registry.services[1].lastPostAt, undefined);
  assert.equal(r.registry.services[1].postsPerMonth, undefined);
  assert.equal(r.registry.services[1].role, '');
  assert.deepEqual(r.needsHuman.map((item) => item.id), ['s0']);
});

test('linked preview fetches run at most three at a time', async () => {
  let calls = 0;
  let active = 0;
  let maxActive = 0;
  const handles = ['chanone', 'chantwo', 'chanthree', 'chanfour', 'chanfive'];
  const services = handles.map((handle, i) => ({
    ...SERVICE, id: `c${i}`, url: `https://t.me/bot${i}_bot`, name: 'Gamedev', role: 'design',
    sources: [{ channel: null, foundIn: 'chat (manual)', snippet: `@${handle}` }],
  }));
  const r = await checkServices({
    registry: { version: 1, services },
    now: day(14),
    limit: 15,
    previewFetch: async () => {
      calls++;
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 10));
      active--;
      return { ok: true, title: 'g', description: '', lastPostAt: '2026-12-01', postsPerMonth: 1 };
    },
  });
  assert.equal(calls, 5);
  assert.ok(maxActive <= 3, `max concurrent previews was ${maxActive}`);
  assert.equal(r.registry.services.every((service) => service.linkedChannel), true);
  assert.deepEqual(r.needsHuman, []);
});

test('force bypasses a fresh linked preview cache', async () => {
  let calls = 0;
  const cached = { ok: true, title: 'Old', description: '', lastPostAt: '2026-01-01', postsPerMonth: 0, fetchedAt: '2026-12-10' };
  const r = await checkServices({
    registry: { version: 1, services: [{ ...SERVICE, role: 'design' }] },
    linkedCache: { gamedevjob: cached },
    force: true,
    now: day(14),
    fetchText: async () => ({ status: 200, finalUrl: 'https://t.me/gamedevHR_bot', html: '<title>X</title>' }),
    previewFetch: async () => {
      calls++;
      return { ok: true, title: 'New', description: '', lastPostAt: '2026-12-10', postsPerMonth: 2 };
    },
  });
  assert.equal(calls, 1);
  assert.equal(r.registry.services[0].lastPostAt, '2026-12-10');
  assert.equal(r.registry.services[0].postsPerMonth, 2);
  assert.equal(r.registry.services[0].role, 'design');
});

test('fresh cached preview does not starve an uncached linked service under limit', async () => {
  const handles = ['chanone', 'chantwo'];
  const services = handles.map((handle, i) => ({
    ...SERVICE, id: `s${i}`, url: `https://t.me/bot${i}_bot`, name: 'Gamedev', role: 'design',
    sources: [{ channel: null, foundIn: 'chat (manual)', snippet: `@${handle}` }],
  }));
  const calls = [];
  const cached = { ok: true, title: 'old', description: '', lastPostAt: '2026-12-01', postsPerMonth: 1, fetchedAt: '2026-12-10' };
  const r = await checkServices({
    registry: { version: 1, services },
    linkedCache: { chanone: cached },
    now: day(14),
    limit: 1,
    previewFetch: async (handle) => {
      calls.push(handle);
      return { ok: true, title: 'new', description: '', lastPostAt: '2026-12-10', postsPerMonth: 2 };
    },
  });
  assert.deepEqual(calls, ['chantwo']);
  assert.equal(r.registry.services[0].linkedChannel, 'chanone');
  assert.equal(r.registry.services[0].lastPostAt, '2026-12-01');
  assert.equal(r.registry.services[1].linkedChannel, 'chantwo');
  assert.equal(r.registry.services[1].lastPostAt, '2026-12-10');
  assert.deepEqual(r.needsHuman, []);
});

test('due linked previews rotate across runs under limit', async () => {
  const handles = ['chanone', 'chantwo'];
  const services = handles.map((handle, i) => ({
    ...SERVICE, id: `s${i}`, url: `https://t.me/bot${i}_bot`, name: 'Gamedev', what: 'x', role: '',
    sources: [{ channel: null, foundIn: 'chat (manual)', snippet: `@${handle}` }],
  }));
  const fetcher = (seen) => async (handle) => {
    seen.push(handle);
    return { ok: true, title: 'Gamedev', description: 'games', lastPostAt: '2026-12-01', postsPerMonth: 1 };
  };
  const seen1 = [];
  const r1 = await checkServices({
    registry: { version: 1, services }, now: day(14), limit: 1, previewFetch: fetcher(seen1),
  });
  assert.deepEqual(seen1, ['chanone']);
  assert.equal(r1.registry.services[0].linkedChannel, 'chanone');
  assert.equal(r1.registry.services[1].linkedChannel, undefined);
  const seen2 = [];
  const r2 = await checkServices({
    registry: r1.registry, linkedCache: r1.linkedCache, now: day(14), limit: 1, previewFetch: fetcher(seen2),
  });
  assert.deepEqual(seen2, ['chantwo']);
  assert.equal(r2.registry.services[0].linkedChannel, 'chanone');
  assert.equal(r2.registry.services[1].linkedChannel, 'chantwo');
  assert.equal(r2.registry.services[1].role, 'gamedev');
  assert.deepEqual(r2.needsHuman, []);
});

test('stale or malformed cached preview is refetched', async () => {
  const old = { ok: true, title: 'Old', description: '', lastPostAt: '2026-10-01', postsPerMonth: 0, fetchedAt: '2026-11-01' };
  const calls = [];
  const r = await checkServices({
    registry: { version: 1, services: [{ ...SERVICE, role: 'design' }] },
    linkedCache: { gamedevjob: old },
    now: day(14),
    previewFetch: async (handle) => {
      calls.push(handle);
      return { ok: true, title: 'New', description: '', lastPostAt: '2026-12-10', postsPerMonth: 2 };
    },
  });
  assert.deepEqual(calls, ['gamedevjob']);
  assert.equal(r.registry.services[0].lastPostAt, '2026-12-10');
  assert.equal(r.linkedCache.gamedevjob.fetchedAt, '2026-12-14');
  const bad = { ok: true, title: 'No date', description: '', lastPostAt: '2026-12-10', postsPerMonth: 1 };
  let badCalls = 0;
  await checkServices({
    registry: { version: 1, services: [{ ...SERVICE, role: 'design' }] },
    linkedCache: { gamedevjob: bad },
    now: day(14),
    previewFetch: async () => {
      badCalls++;
      return { ok: true, title: 'Fresh', description: '', lastPostAt: '2026-12-10', postsPerMonth: 1 };
    },
  });
  assert.equal(badCalls, 1);
});

test('markService rejects an unknown role and requires verdict or role', () => {
  assert.throws(() => markService(REG, 's', { role: 'nope' }), /роль|role/i);
  assert.throws(() => markService(REG, 's', {}), /вердикт|роль|role/i);
  assert.throws(() => markService(REG, 's', { verdict: 'bugs' }), /вердикт/);
  const both = markService(REG, 's', { role: 'gamedev', verdict: 'ok', today: day(20) });
  assert.equal(both.entry.role, 'gamedev');
  assert.equal(both.entry.checked, '2026-12-20');
});

test('mark-service CLI accepts --role without a verdict', async () => {
  const { mkdtemp, writeFile: write, readFile: read } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'mark-role-'));
  const file = join(dir, 'services.json');
  await write(file, JSON.stringify(REG, null, 2));
  const { main } = await import('../scripts/mark-service.mjs');
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  try {
    const out = await main(['s', '--role', 'gamedev', '--registry', file]);
    assert.equal(out.entry.role, 'gamedev');
    assert.equal(out.entry.status, 'verified');
  } finally {
    console.log = original;
  }
  assert.equal(JSON.parse(await read(file, 'utf8')).services[0].role, 'gamedev');
  assert.match(logs.join('\n'), /роль gamedev/);
});

test('saveCheckState writes the linked cache only when one is given', async () => {
  const { mkdtemp, readFile: read, access } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { saveCheckState } = await import('../scripts/check-services.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'linked-state-'));
  const paths = {
    registryPath: join(dir, 'services.json'),
    cachePath: join(dir, 'cache.json'),
    reportPath: join(dir, 'report.md'),
    linkedCachePath: join(dir, 'linked.json'),
  };
  const data = registry(entry({ autoChecked: '2026-12-20' }));
  await saveCheckState({ registry: data, cache: {}, linkedCache: { gamedevjob: { ok: true } }, needsHuman: [] }, paths);
  assert.deepEqual(JSON.parse(await read(paths.linkedCachePath, 'utf8')), { gamedevjob: { ok: true } });
  const { unlink } = await import('node:fs/promises');
  await unlink(paths.linkedCachePath);
  await saveCheckState({ registry: data, cache: {}, needsHuman: [] }, paths);
  await assert.rejects(access(paths.linkedCachePath));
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

test('a due check logs its site, linked channel and bot through log before each request returns', async () => {
  const lines = [];
  let linesAtFetch = [];
  const service = botEntry({ sources: [{ channel: null, foundIn: 'chat (manual)', snippet: '@gamedevjob' }] });
  await checkServices({
    registry: registry(service),
    now: day(13),
    fetchText: async () => { linesAtFetch = [...lines]; return okCard(); },
    previewFetch: async () => {
      lines.push('preview-called');
      return { ok: true, title: 'g', description: '', lastPostAt: '2026-12-01', postsPerMonth: 1 };
    },
    botProbe: async (handle) => { lines.push(`probe ${handle}`); return { answered: true, method: 'session' }; },
    log: (line) => lines.push(line),
  });
  assert.deepEqual(linesAtFetch, ['проверяю сайт https://t.me/jobs_bot']);
  assert.ok(lines.indexOf('проверяю канал сервиса @gamedevjob') >= 0);
  assert.ok(lines.indexOf('проверяю канал сервиса @gamedevjob') < lines.indexOf('preview-called'));
  assert.ok(lines.indexOf('проверяю бота @jobs_bot') >= 0);
  assert.ok(lines.indexOf('проверяю бота @jobs_bot') < lines.indexOf('probe jobs_bot'));
});
