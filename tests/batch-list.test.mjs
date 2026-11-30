import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdtemp, mkdir, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import {
  readChannelList,
  parseArgs,
  ONE_MODE_ERROR,
  pickRunFolder,
  checkpointPaths,
  clearCheckpoint,
} from '../start.mjs';

const missing = (path) => access(path).then(() => false).catch(() => true);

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

test('pickRunFolder uses UTC and _2 when the stamp exists', async () => {
  const now = new Date('2026-11-30T22:59:00.000Z');
  const first = join('out', '2026-11-30_2259');
  const folder = await pickRunFolder('out', now, async (path) => path === first);
  assert.equal(folder, join('out', '2026-11-30_2259_2'));
});

test('batch checkpoints are separate from single-channel checkpoints', () => {
  const single = checkpointPaths('out', 'workvc');
  const batch = checkpointPaths('out', 'workvc', 'batch');
  assert.equal(single.posts, join('out', '.partial', 'workvc.posts.jsonl'));
  assert.equal(single.state, join('out', '.partial', 'workvc.state.json'));
  assert.equal(batch.posts, join('out', '.partial', 'workvc.batch.posts.jsonl'));
  assert.equal(batch.state, join('out', '.partial', 'workvc.batch.state.json'));
});

test('clearCheckpoint removes only the paths it is given', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-ck-'));
  await mkdir(join(dir, '.partial'), { recursive: true });
  const batch = checkpointPaths(dir, 'workvc', 'batch');
  const single = checkpointPaths(dir, 'workvc');
  await writeFile(batch.posts, 'batch');
  await writeFile(batch.state, '{}');
  await writeFile(single.posts, 'single');
  await writeFile(single.state, '{}');
  await clearCheckpoint(batch);
  assert.equal(await missing(batch.posts), true);
  assert.equal(await missing(single.posts), false);
  assert.equal(await missing(single.state), false);
});
