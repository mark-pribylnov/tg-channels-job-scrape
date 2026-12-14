import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGateCard, buildEndBanner, askGate, runGate } from '../scripts/service-gate.mjs';
import { Readable, Writable } from 'node:stream';

const human = [{
  id: 'h-careers', url: 'https://h.careers/', kind: 'website', status: 'verified',
  checked: '2026-06-01', autoChecked: '2026-12-10',
  reason: 'больше 180 дней с ручной проверки', what: 'доска вакансий',
}];

test('the pre-run card is a box with the reason and the exact command', () => {
  const card = buildGateCard(human, { reportPath: 'SERVICES-TO-CHECK.md' });
  assert.match(card, /=====/);
  assert.match(card, /ПРОВЕРКА СЕРВИСОВ/);
  assert.match(card, /h-careers/);
  assert.match(card, /180 дней/);
  assert.match(card, /mark-service\.mjs h-careers --ok/);
  assert.match(card, /SERVICES-TO-CHECK\.md/);
  assert.match(card, /\[1\]/);
  assert.match(card, /\[2\]/);
});

test('the end banner repeats the count and the report path', () => {
  const banner = buildEndBanner(human, { reportPath: 'SERVICES-TO-CHECK.md' });
  assert.match(banner, /=====/);
  assert.match(banner, /1/);
  assert.match(banner, /SERVICES-TO-CHECK\.md/);
});

const agentHuman = [{
  ...human[0], id: 'agent-bot', url: 'https://t.me/agent_bot', kind: 'bot', what: '',
  botCheck: { at: '2026-12-14', answered: false, method: 'agent', reply: '', canPost: 'unknown' },
}];

test('the card and banner show the explicit agent action only for agent rows', () => {
  const card = buildGateCard(agentHuman, { reportPath: 'SERVICES-TO-CHECK.md' });
  assert.match(card, /ДЕЙСТВИЕ ТРЕБУЕТСЯ/);
  assert.match(card, /mark-service\.mjs agent-bot --ok --method agent/);
  const banner = buildEndBanner(agentHuman, { reportPath: 'SERVICES-TO-CHECK.md' });
  assert.match(banner, /ДЕЙСТВИЕ ТРЕБУЕТСЯ/);
  assert.doesNotMatch(buildGateCard(human, { reportPath: 'SERVICES-TO-CHECK.md' }), /ДЕЙСТВИЕ ТРЕБУЕТСЯ/);
  assert.doesNotMatch(buildEndBanner(human, { reportPath: 'SERVICES-TO-CHECK.md' }), /ДЕЙСТВИЕ ТРЕБУЕТСЯ/);
});

test('answer 1 exits to review, answer 2 continues', async () => {
  const out = [];
  const stdout = new Writable({ write: (c, _e, cb) => { out.push(String(c)); cb(); } });
  const one = await askGate({ stdin: Readable.from(['1\n']), stdout, isTTY: true, reportPath: 'r.md' });
  const two = await askGate({ stdin: Readable.from(['2\n']), stdout, isTTY: true, reportPath: 'r.md' });
  const enter = await askGate({ stdin: Readable.from(['\n']), stdout, isTTY: true, reportPath: 'r.md' });
  assert.equal(one, 'show');
  assert.equal(two, 'continue');
  assert.equal(enter, 'continue');
});

test('without a TTY it never reads and never waits', async () => {
  const stdout = new Writable({ write: (_c, _e, cb) => cb() });
  const stdin = new Readable({ read() { throw new Error('must not read'); } });
  assert.equal(await askGate({ stdin, stdout, isTTY: false, reportPath: 'r.md' }), 'continue');
});

test('runGate passes the session probe to the check and closes it afterwards', async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'gate-probe-'));
  let seenProbe = null;
  let closed = 0;
  const stdout = new Writable({ write: (_c, _e, cb) => cb() });
  await runGate({
    check: async ({ botProbe }) => {
      seenProbe = botProbe;
      return { registry: { version: 1, categories: [], services: [] }, cache: {}, needsHuman: [], checked: 1, failed: 0 };
    },
    createProbe: async () => ({
      probe: async () => ({ answered: true, method: 'session' }),
      close: async () => { closed++; },
    }),
    registryPath: join(dir, 'services.json'),
    cachePath: join(dir, 'cache.json'),
    reportPath: join(dir, 'SERVICES-TO-CHECK.md'),
    stdin: Readable.from(['1\n']),
    stdout,
    isTTY: false,
  });
  assert.equal(typeof seenProbe, 'function');
  assert.equal(closed, 1);
});

test('runGate writes the report and returns show when the human answers 1', async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'gate-'));
  const reportPath = join(dir, 'SERVICES-TO-CHECK.md');
  const stdout = new Writable({ write: (_c, _e, cb) => cb() });
  const result = await runGate({
    check: async () => ({ registry: { version: 1, categories: [], services: [] }, cache: {}, needsHuman: human, checked: 1, failed: 0 }),
    registryPath: join(dir, 'services.json'),
    cachePath: join(dir, 'cache.json'),
    reportPath,
    stdin: Readable.from(['1\n']),
    stdout,
    isTTY: true,
  });
  assert.equal(result.action, 'show');
  const report = await (await import('node:fs/promises')).readFile(reportPath, 'utf8');
  assert.match(report, /h-careers/);
  assert.match(report, /mark-service\.mjs/);
});
