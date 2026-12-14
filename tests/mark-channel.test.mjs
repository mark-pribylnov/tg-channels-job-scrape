import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyChannelVerdict, main } from '../scripts/mark-channel.mjs';

const now = new Date('2026-12-14T12:00:00Z');
const URL = 'https://t.me/dead';
const KEEP_URL = 'https://t.me/keep';

const makeGroups = () => [{
  role: 'a',
  label: 'A',
  channels: [URL, KEEP_URL],
  sources: { [URL]: ['s1'], [KEEP_URL]: ['s2'] },
  health: {
    [URL]: {
      checkedAt: '2026-12-13',
      failures: [
        { at: '2026-12-12T10:00:00Z', reason: 'x' },
        { at: '2026-12-14T10:00:00Z', reason: 'y' },
      ],
      proposedAt: '2026-12-14',
    },
    [KEEP_URL]: { checkedAt: '2026-12-13', failures: [], proposedAt: null },
  },
}];

const makeRemoved = () => ({
  note: 'x',
  updatedAt: '2026-12-13',
  removed: [{ url: 'https://t.me/old', kind: 'media', reason: 'old', removedAt: '2026-12-12' }],
});

test('applyChannelVerdict throws for an unknown URL', () => {
  assert.throws(
    () => applyChannelVerdict({ groups: makeGroups(), removed: makeRemoved(), url: 'https://t.me/nope', verdict: 'keep', now }),
    /нет канала/,
  );
});

test('--keep stamps today, clears strikes and the proposal, and does not mutate input', () => {
  const input = makeGroups();
  const out = applyChannelVerdict({ groups: input, removed: makeRemoved(), url: URL, verdict: 'keep', now });
  const health = out.groups[0].health[URL];
  assert.equal(health.checkedAt, '2026-12-14');
  assert.deepEqual(health.failures, []);
  assert.equal(health.proposedAt, null);
  assert.equal(input[0].health[URL].failures.length, 2);
  assert.deepEqual(out.groups[0].channels, [URL, KEEP_URL]);
});

test('--drop requires a non-empty reason', () => {
  assert.throws(
    () => applyChannelVerdict({ groups: makeGroups(), removed: makeRemoved(), url: URL, verdict: 'drop', reason: '   ', now }),
    /нужен --reason/,
  );
});

test('--drop removes the URL from channels, sources and health and appends a dead entry', () => {
  const input = makeGroups();
  const removedInput = makeRemoved();
  const out = applyChannelVerdict({
    groups: input,
    removed: removedInput,
    url: URL,
    verdict: 'drop',
    reason: 'username does not exist',
    now,
  });

  assert.deepEqual(out.groups[0].channels, [KEEP_URL]);
  assert.equal(URL in out.groups[0].sources, false);
  assert.equal(URL in out.groups[0].health, false);
  assert.equal(out.removed.updatedAt, '2026-12-14');
  assert.equal(out.removed.removed.length, 2);
  assert.deepEqual(out.removed.removed.at(-1), {
    url: URL,
    kind: 'dead',
    reason: 'username does not exist',
    removedAt: '2026-12-14',
  });
  assert.equal(input[0].channels.includes(URL), true);
  assert.equal(removedInput.removed.length, 1);
});

test('--drop on an already-removed URL throws', () => {
  const removed = makeRemoved();
  removed.removed.push({ url: URL, kind: 'dead', reason: 'old', removedAt: '2026-12-13' });
  assert.throws(
    () => applyChannelVerdict({ groups: makeGroups(), removed, url: URL, verdict: 'drop', reason: 'again', now }),
    /уже/,
  );
});

async function tempFixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'mark-channel-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const groupsPath = join(dir, 'channels.json');
  const removedPath = join(dir, 'removed.json');
  const groupsText = `${JSON.stringify(makeGroups(), null, 2)}\n`;
  const removedText = `${JSON.stringify(makeRemoved(), null, 2)}\n`;
  await writeFile(groupsPath, groupsText, 'utf8');
  await writeFile(removedPath, removedText, 'utf8');
  return { groupsPath, removedPath, groupsText, removedText };
}

test('main writes nothing when --drop has no reason or the URL is unknown', async (t) => {
  const { groupsPath, removedPath, groupsText, removedText } = await tempFixture(t);
  await assert.rejects(
    () => main([URL, '--drop', '--groups', groupsPath, '--removed', removedPath]),
    /нужен --reason/,
  );
  assert.equal(await readFile(groupsPath, 'utf8'), groupsText);
  assert.equal(await readFile(removedPath, 'utf8'), removedText);

  await assert.rejects(
    () => main(['https://t.me/nope', '--keep', '--groups', groupsPath, '--removed', removedPath]),
    /нет канала/,
  );
  assert.equal(await readFile(groupsPath, 'utf8'), groupsText);
  assert.equal(await readFile(removedPath, 'utf8'), removedText);
});

test('main --keep writes the cleared health to channels.json', async (t) => {
  const { groupsPath, removedPath } = await tempFixture(t);
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  try {
    await main([URL, '--keep', '--groups', groupsPath, '--removed', removedPath]);
  } finally {
    console.log = original;
  }
  const saved = JSON.parse(await readFile(groupsPath, 'utf8'));
  assert.deepEqual(saved[0].health[URL].failures, []);
  assert.equal(saved[0].health[URL].proposedAt, null);
  assert.deepEqual(saved[0].channels, [URL, KEEP_URL]);
});

test('main --drop writes both files and prints the next commands', async (t) => {
  const { groupsPath, removedPath } = await tempFixture(t);
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  try {
    await main([URL, '--drop', '--reason', 'username does not exist', '--groups', groupsPath, '--removed', removedPath]);
  } finally {
    console.log = original;
  }
  const savedGroups = JSON.parse(await readFile(groupsPath, 'utf8'));
  assert.deepEqual(savedGroups[0].channels, [KEEP_URL]);
  const savedRemoved = JSON.parse(await readFile(removedPath, 'utf8'));
  assert.equal(savedRemoved.removed.at(-1).kind, 'dead');
  assert.equal(savedRemoved.removed.at(-1).reason, 'username does not exist');
  assert.ok(logs.some((line) => /npm run verify/.test(line)));
  assert.ok(logs.some((line) => /classify-channels\.mjs/.test(line)));
  assert.ok(logs.some((line) => /audit-channels\.mjs/.test(line)));
});
