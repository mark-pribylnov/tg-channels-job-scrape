import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import { buildGateCard, buildEndBanner, runGate } from '../scripts/service-gate.mjs';
import { checkChannelHealth } from '../scripts/check-channels-health.mjs';
import { STATUS } from '../scripts/check-channels-core.mjs';

const serviceHuman = [{
  id: 'h-careers', url: 'https://h.careers/', kind: 'website', status: 'verified',
  checked: '2026-06-01', autoChecked: '2026-12-10',
  reason: 'больше 180 дней с ручной проверки', what: 'доска вакансий',
}];

const channelNeeds = [
  {
    url: 'https://t.me/dead',
    reason: 'username does not exist',
    proposal: true,
    dates: ['2026-12-12T10:00:00Z', '2026-12-14T10:00:00Z'],
  },
  { url: 'https://t.me/soft', reason: 'unverified-contact', proposal: false },
];

const silentStdout = () => new Writable({ write: (_chunk, _encoding, callback) => callback() });

test('buildGateCard adds a channel section with the exact verdict commands', () => {
  const card = buildGateCard(serviceHuman, { channelNeeds });
  assert.match(card, /ПРОВЕРКА СЕРВИСОВ/);
  assert.match(card, /ПРОВЕРКА КАНАЛОВ/);
  assert.match(card, /https:\/\/t\.me\/dead/);
  assert.match(card, /mark-channel\.mjs/);
  assert.match(card, /--drop --reason/);
  assert.match(card, /CHANNELS-TO-CHECK\.md/);
});

test('buildGateCard without channelNeeds keeps the service-only assertions', () => {
  const card = buildGateCard(serviceHuman, { reportPath: 'SERVICES-TO-CHECK.md' });
  assert.match(card, /=====/);
  assert.match(card, /ПРОВЕРКА СЕРВИСОВ/);
  assert.match(card, /h-careers/);
  assert.match(card, /180 дней/);
  assert.match(card, /mark-service\.mjs h-careers --ok/);
  assert.match(card, /SERVICES-TO-CHECK\.md/);
  assert.match(card, /\[1\]/);
  assert.match(card, /\[2\]/);
  assert.doesNotMatch(card, /ПРОВЕРКА КАНАЛОВ/);
});

test('buildEndBanner with channelNeeds repeats the count and report path', () => {
  const banner = buildEndBanner(serviceHuman, { channelNeeds });
  assert.match(banner, /=====/);
  assert.match(banner, /ПРОВЕРКА КАНАЛОВ/);
  assert.match(banner, /2/);
  assert.match(banner, /CHANNELS-TO-CHECK\.md/);
});

test('runGate maps channel soft rows without overwriting a seeded report', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'channel-gate-'));
  const channelsReportPath = join(dir, 'CHANNELS-TO-CHECK.md');
  const sentinel = 'СЕНТИНЕЛ: отчёт каналов не тронут\n';
  await writeFile(channelsReportPath, sentinel, 'utf8');

  const result = await runGate({
    check: async () => ({ registry: { version: 1, categories: [], services: [] }, cache: {}, needsHuman: [], checked: 0, failed: 0 }),
    registryPath: join(dir, 'services.json'),
    cachePath: join(dir, 'cache.json'),
    reportPath: join(dir, 'SERVICES-TO-CHECK.md'),
    checkChannels: async () => ({
      checked: 0,
      proposals: [],
      soft: [{ url: 'https://t.me/soft', reason: 'unverified-contact' }],
    }),
    groupsPath: join(dir, 'channels.json'),
    channelsReportPath,
    stdout: silentStdout(),
    isTTY: false,
  });

  assert.deepEqual(result.channelNeeds, [
    { url: 'https://t.me/soft', reason: 'unverified-contact', proposal: false },
  ]);
  assert.equal(await readFile(channelsReportPath, 'utf8'), sentinel);
});

test('runGate surfaces an already-proposed entry when nothing is due', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'channel-gate-'));
  const groupsPath = join(dir, 'channels.json');
  const channelsReportPath = join(dir, 'CHANNELS-TO-CHECK.md');
  const pendingUrl = 'https://t.me/pending';
  const now = new Date('2026-12-14T12:00:00Z');
  await writeFile(groupsPath, `${JSON.stringify([{
    role: 'a',
    label: 'A',
    channels: [pendingUrl],
    sources: { [pendingUrl]: ['s'] },
    health: {
      [pendingUrl]: {
        checkedAt: '2026-12-14',
        failures: [
          { at: '2026-12-12T10:00:00Z', reason: 'a' },
          { at: '2026-12-14T10:00:00Z', reason: 'b' },
        ],
        proposedAt: '2026-12-14',
      },
    },
  }], null, 2)}\n`, 'utf8');

  let checkCalls = 0;
  const checkChannels = (options) => checkChannelHealth({
    ...options,
    check: async (url) => {
      checkCalls += 1;
      return { url, status: STATUS.OK, reason: 'public' };
    },
    recheck: async () => {},
    limit: 0,
  });
  const chunks = [];
  const stdout = new Writable({ write: (chunk, _encoding, callback) => { chunks.push(String(chunk)); callback(); } });

  const result = await runGate({
    check: async () => ({ registry: { version: 1, categories: [], services: [] }, cache: {}, needsHuman: [], checked: 0, failed: 0 }),
    registryPath: join(dir, 'services.json'),
    cachePath: join(dir, 'cache.json'),
    reportPath: join(dir, 'SERVICES-TO-CHECK.md'),
    checkChannels,
    groupsPath,
    channelsReportPath,
    now,
    stdout,
    isTTY: false,
  });

  assert.equal(checkCalls, 0);
  assert.equal(result.channelNeeds.length, 1);
  assert.equal(result.channelNeeds[0].url, pendingUrl);
  assert.equal(result.channelNeeds[0].proposal, true);
  const output = chunks.join('');
  assert.match(output, /ПРОВЕРКА КАНАЛОВ/);
  assert.match(output, /https:\/\/t\.me\/pending/);
});

test('runGate with a real channel checker writes the proposal report and returns it', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'channel-gate-'));
  const groupsPath = join(dir, 'channels.json');
  const channelsReportPath = join(dir, 'CHANNELS-TO-CHECK.md');
  const badUrl = 'https://t.me/dead';
  const now = new Date('2026-12-14T12:00:00Z');
  await writeFile(groupsPath, `${JSON.stringify([{
    role: 'a',
    label: 'A',
    channels: [badUrl],
    sources: { [badUrl]: ['s'] },
    health: {
      [badUrl]: {
        checkedAt: '2026-11-01',
        failures: [{ at: '2026-12-12T10:00:00Z', reason: 'username does not exist' }],
        proposedAt: null,
      },
    },
  }], null, 2)}\n`, 'utf8');

  const checkChannels = (options) => checkChannelHealth({
    ...options,
    check: async (url) => ({ url, status: STATUS.BROKEN, reason: 'username does not exist' }),
    recheck: async () => {},
    limit: 0,
  });

  const result = await runGate({
    check: async () => ({ registry: { version: 1, categories: [], services: [] }, cache: {}, needsHuman: [], checked: 0, failed: 0 }),
    registryPath: join(dir, 'services.json'),
    cachePath: join(dir, 'cache.json'),
    reportPath: join(dir, 'SERVICES-TO-CHECK.md'),
    checkChannels,
    groupsPath,
    channelsReportPath,
    now,
    stdout: silentStdout(),
    isTTY: false,
  });

  assert.equal(result.channelNeeds.length, 1);
  assert.equal(result.channelNeeds[0].url, badUrl);
  assert.equal(result.channelNeeds[0].proposal, true);
  const report = await readFile(channelsReportPath, 'utf8');
  assert.match(report, /https:\/\/t\.me\/dead/);
  assert.match(report, /mark-channel\.mjs/);
});

test('runGate streams channel progress lines to stdout and counts them in the summary', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'channel-gate-progress-'));
  const chunks = [];
  const stdout = new Writable({ write: (chunk, _encoding, callback) => { chunks.push(String(chunk)); callback(); } });
  const result = await runGate({
    check: async () => ({ registry: { version: 1, categories: [], services: [] }, cache: {}, needsHuman: [], checked: 0, failed: 0 }),
    registryPath: join(dir, 'services.json'),
    cachePath: join(dir, 'cache.json'),
    reportPath: join(dir, 'SERVICES-TO-CHECK.md'),
    checkChannels: async ({ log }) => {
      assert.equal(typeof log, 'function');
      log('проверяю канал https://t.me/soft');
      log('OK https://t.me/soft | public');
      return { checked: 1, proposals: [], soft: [] };
    },
    groupsPath: join(dir, 'channels.json'),
    channelsReportPath: join(dir, 'CHANNELS-TO-CHECK.md'),
    stdout,
    isTTY: false,
  });

  assert.equal(result.channelNeeds.length, 0);
  const output = chunks.join('');
  assert.match(output, /^  проверяю канал https:\/\/t\.me\/soft$/m);
  assert.match(output, /^  OK https:\/\/t\.me\/soft \| public$/m);
  assert.match(output, /Проверка завершена: сервисов проверено 0, каналов 1, ждут человека 0\./);
});
