import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readChannelList, parseArgs, ONE_MODE_ERROR } from '../start.mjs';

test('readChannelList ignores comments and keeps the first spelling', () => {
  const text = '\uFEFFworkvc\n\n  # comment\n@workvc\nhttps://t.me/WorkAyte\nno\n';
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['workvc', 'WorkAyte']);
  assert.equal(result.skipped.length, 1);
  assert.equal(result.skipped[0].raw, '@workvc');
  assert.equal(result.skipped[0].name, 'workvc');
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].raw, 'no');
  assert.equal(result.failures[0].reason, 'Не похоже на имя канала: "no". Пример: workvc');
});

test('parseArgs accepts a list path and a count', () => {
  const args = parseArgs(['--list', 'channels.txt', '200', '--out', 'dumps', '--fresh']);
  assert.equal(args.listPath, 'channels.txt');
  assert.equal(args.count, 200);
  assert.equal(args.outDir, 'dumps');
  assert.equal(args.fresh, true);
  assert.equal(args.channel, '');
  assert.equal(args.all, false);
});

test('parseArgs keeps the single-channel form', () => {
  const args = parseArgs(['workvc', 'all']);
  assert.equal(args.listPath, null);
  assert.equal(args.channel, 'workvc');
  assert.equal(args.all, true);
  assert.equal(args.count, null);
});

test('parseArgs rejects a second mode', () => {
  assert.throws(() => parseArgs(['workvc', '--list', 'channels.txt']), { message: ONE_MODE_ERROR });
  assert.throws(() => parseArgs(['--list', 'channels.txt', 'all']), { message: ONE_MODE_ERROR });
  assert.throws(() => parseArgs(['--list', 'channels.txt', '--all']), { message: ONE_MODE_ERROR });
  assert.throws(() => parseArgs(['--list']), { message: '--list требует путь к файлу со списком каналов.' });
});
