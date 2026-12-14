import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkChannelHealth } from '../scripts/check-channels-health.mjs';
import { STATUS } from '../scripts/check-channels-core.mjs';

const now = new Date('2026-12-14T12:00:00Z');
const OK_URL = 'https://t.me/ok';
const BAD_URL = 'https://t.me/bad';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'channels-health-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const groupsPath = path.join(dir, 'channels.json');
  const reportPath = path.join(dir, 'CHANNELS-TO-CHECK.md');
  const groups = [{
    role: 'a',
    label: 'A',
    channels: [OK_URL, BAD_URL],
    sources: { [OK_URL]: ['s'], [BAD_URL]: ['s'] },
    health: {
      [BAD_URL]: {
        checkedAt: '2026-11-01',
        failures: [{ at: '2026-12-12T10:00:00Z', reason: 'username does not exist' }],
        proposedAt: null,
      },
    },
  }];
  fs.writeFileSync(groupsPath, `\uFEFF${JSON.stringify(groups, null, 2)}\n`, 'utf8');
  return { groupsPath, reportPath, groups };
}

const check = (url) => Promise.resolve(
  url === OK_URL
    ? { url, status: STATUS.OK, reason: 'public' }
    : { url, status: STATUS.BROKEN, reason: 'username does not exist' },
);

test('checkChannelHealth records health, writes the report and preserves channels/sources', async (t) => {
  const { groupsPath, reportPath } = fixture(t);
  const out = await checkChannelHealth({
    groupsPath,
    reportPath,
    check,
    recheck: async () => {},
    now,
    limit: 0,
  });

  assert.equal(out.checked, 2);
  assert.equal(out.failed, 1);
  assert.deepEqual(out.soft, []);
  assert.equal(out.proposals.length, 1);
  assert.equal(out.wroteGroups, true);
  assert.equal(out.wroteReport, true);

  const saved = JSON.parse(fs.readFileSync(groupsPath, 'utf8').replace(/^\uFEFF/, ''));
  const health = saved[0].health;
  assert.equal(health[OK_URL].checkedAt, '2026-12-14');
  assert.deepEqual(health[OK_URL].failures, []);
  assert.equal(health[BAD_URL].checkedAt, '2026-12-14');
  assert.equal(health[BAD_URL].failures.length, 2);
  assert.equal(health[BAD_URL].failures[1].at, now.toISOString());
  assert.equal(health[BAD_URL].proposedAt, '2026-12-14');
  assert.deepEqual(saved[0].channels, [OK_URL, BAD_URL]);
  assert.deepEqual(saved[0].sources, { [OK_URL]: ['s'], [BAD_URL]: ['s'] });

  const report = fs.readFileSync(reportPath, 'utf8');
  assert.match(report, /https:\/\/t\.me\/bad/);
  assert.match(report, /mark-channel\.mjs/);
});

test('checkChannelHealth with nothing due writes neither file and leaves the report untouched', async (t) => {
  const { groupsPath, reportPath } = fixture(t);
  await checkChannelHealth({ groupsPath, reportPath, check, recheck: async () => {}, now, limit: 0 });
  const groupsAfterFirst = fs.readFileSync(groupsPath, 'utf8');
  const sentinel = 'СЕНТИНЕЛ: отчёт не должен меняться\n';
  fs.writeFileSync(reportPath, sentinel, 'utf8');
  const mtime = fs.statSync(reportPath).mtimeMs;

  const out = await checkChannelHealth({ groupsPath, reportPath, check, recheck: async () => {}, now, limit: 0 });
  assert.equal(out.checked, 0);
  assert.equal(out.wroteGroups, false);
  assert.equal(out.wroteReport, false);
  assert.equal(fs.readFileSync(reportPath, 'utf8'), sentinel);
  assert.equal(fs.statSync(reportPath).mtimeMs, mtime);
  assert.equal(fs.readFileSync(groupsPath, 'utf8'), groupsAfterFirst);
});

test('checkChannelHealth with force and limit 0 checks every live URL', async (t) => {
  const { groupsPath, reportPath } = fixture(t);
  await checkChannelHealth({ groupsPath, reportPath, check, recheck: async () => {}, now, limit: 0 });
  const out = await checkChannelHealth({
    groupsPath,
    reportPath,
    check,
    recheck: async () => {},
    now,
    limit: 0,
    force: true,
  });
  assert.equal(out.checked, 2);
  assert.equal(out.wroteReport, true);
});

test('checkChannelHealth keeps a pending proposal in the report after a later check run', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'channels-health-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const groupsPath = path.join(dir, 'channels.json');
  const reportPath = path.join(dir, 'CHANNELS-TO-CHECK.md');
  const pendingUrl = 'https://t.me/pending';
  const otherUrl = 'https://t.me/other';
  fs.writeFileSync(groupsPath, JSON.stringify([
    {
      role: 'a',
      label: 'A',
      channels: [pendingUrl],
      sources: { [pendingUrl]: ['s'] },
      health: {
        [pendingUrl]: {
          checkedAt: '2026-11-01',
          failures: [{ at: '2026-12-12T10:00:00Z', reason: 'username does not exist' }],
          proposedAt: null,
        },
      },
    },
    { role: 'b', label: 'B', channels: [otherUrl], sources: { [otherUrl]: ['s'] } },
  ], null, 2) + '\n', 'utf8');
  const fakeCheck = async (url) => (url === pendingUrl
    ? { url, status: STATUS.BROKEN, reason: 'username does not exist' }
    : { url, status: STATUS.OK, reason: 'public' });

  const first = await checkChannelHealth({
    groupsPath, reportPath, check: fakeCheck, recheck: async () => {}, now, limit: 1,
  });
  assert.equal(first.proposals.length, 1);
  assert.equal(first.proposals[0].url, pendingUrl);

  const second = await checkChannelHealth({
    groupsPath, reportPath, check: fakeCheck, recheck: async () => {}, now, limit: 0,
  });
  assert.equal(second.checked, 1);
  assert.equal(second.wroteReport, true);
  assert.equal(second.proposals.length, 1);
  assert.equal(second.proposals[0].url, pendingUrl);
  const report = fs.readFileSync(reportPath, 'utf8');
  assert.match(report, /https:\/\/t\.me\/pending/);
  assert.match(report, /mark-channel\.mjs/);
});

test('checkChannelHealth with force checks every live URL beyond the default limit', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'channels-health-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const groupsPath = path.join(dir, 'channels.json');
  const reportPath = path.join(dir, 'CHANNELS-TO-CHECK.md');
  const urls = Array.from({ length: 17 }, (_, index) => `https://t.me/c${index}`);
  const health = Object.fromEntries(urls.map((url) => [url, {
    checkedAt: '2026-12-14',
    failures: [],
    proposedAt: null,
  }]));
  fs.writeFileSync(groupsPath, JSON.stringify([{
    role: 'a',
    label: 'A',
    channels: urls,
    sources: Object.fromEntries(urls.map((url) => [url, ['s']])),
    health,
  }], null, 2) + '\n', 'utf8');

  const out = await checkChannelHealth({
    groupsPath,
    reportPath,
    check: (url) => Promise.resolve({ url, status: STATUS.OK, reason: 'public' }),
    recheck: async () => {},
    now,
    force: true,
  });
  assert.equal(out.checked, 17);
  assert.equal(out.wroteReport, true);
});

test('checkChannelHealth --delay spaces out individual checks', async (t) => {
  const { groupsPath, reportPath } = fixture(t);
  const times = [];
  const spacedCheck = async (url) => {
    times.push(Date.now());
    return check(url);
  };
  await checkChannelHealth({
    groupsPath,
    reportPath,
    check: spacedCheck,
    recheck: async () => {},
    now,
    limit: 0,
    delay: 30,
  });
  assert.equal(times.length, 2);
  assert.ok(times[1] - times[0] >= 25);
});
