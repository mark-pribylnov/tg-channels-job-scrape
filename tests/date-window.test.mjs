import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, resolveWindow } from '../start.mjs';

test('parseArgs accepts --days with a channel', () => {
  const a = parseArgs(['progjob', '--days', '90']);
  assert.equal(a.days, 90);
  assert.equal(a.since, null);
  assert.equal(a.count, null);
  assert.equal(a.listPath, null);
  assert.equal(a.allChannels, false);
});

test('parseArgs accepts --since with --list', () => {
  const a = parseArgs(['--list', 'channels.json', '--since', '2026-09-13']);
  assert.equal(a.since, '2026-09-13');
  assert.equal(a.listPath, 'channels.json');
});

test('parseArgs turns --all into a channels.json batch', () => {
  const a = parseArgs(['--all', '--days', '90']);
  assert.equal(a.allChannels, true);
  assert.equal(a.listPath, 'channels.json');
  assert.equal(a.days, 90);
  assert.equal(a.count, null);
  assert.equal(parseArgs(['--all', '500']).count, 500);
});

test('parseArgs rejects bad windows and conflicts', () => {
  assert.throws(() => parseArgs(['progjob', '--days', '0']), /--days/);
  assert.throws(() => parseArgs(['progjob', '--days', '1.5']), /--days/);
  assert.throws(() => parseArgs(['progjob', '--since', '2026-02-30']), /--since/);
  assert.throws(() => parseArgs(['progjob', '--since', '13.09.2026']), /--since/);
  assert.throws(() => parseArgs(['progjob', '--days', '90', '--since', '2026-09-13']), /одно окно/);
  assert.throws(() => parseArgs(['progjob', '--days', '90', '5']), /заменяют/);
  assert.throws(() => parseArgs(['progjob', '--since', '2026-09-13', 'all']), /заменяют/);
  assert.throws(() => parseArgs(['--all', 'workvc']), /--all означает все каналы/);
  assert.throws(() => parseArgs(['--all', '--list', 'x.json']), /--all уже/);
});

test('resolveWindow computes days and since cutoffs', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const days = resolveWindow({ days: 90, since: null }, now);
  assert.equal(days.cutoffMs, now - 90 * 86400000);
  assert.equal(days.key, 'days:90');
  assert.equal(days.label, 'последние 90 дней');
  assert.equal(resolveWindow({ days: null, since: null }, now), null);
  const since = resolveWindow({ days: null, since: '2026-09-13' }, now);
  assert.equal(since.cutoffMs, Date.parse('2026-09-13T00:00:00Z'));
  assert.equal(since.key, 'since:2026-09-13');
  assert.equal(since.label, 'с 2026-09-13');
  assert.equal(resolveWindow({ days: 1, since: null }, now).label, 'последние 1 день');
  assert.equal(resolveWindow({ days: 2, since: null }, now).label, 'последние 2 дня');
  assert.equal(resolveWindow({ days: 5, since: null }, now).label, 'последние 5 дней');
  assert.equal(resolveWindow({ days: 21, since: null }, now).label, 'последние 21 день');
});
