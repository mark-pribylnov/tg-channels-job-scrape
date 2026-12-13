import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildMarkdown, decorate, scrapeChannel, resolveInviteEntry, runBatch } from '../start.mjs';

const mkTemp = () => mkdtemp(join(tmpdir(), 'invite-scrape-'));

test('an invite dump has no handle, no invite hash and t.me/c links', () => {
  const md = buildMarkdown({
    ref: { kind: 'invite', channelId: 1234567890 },
    channel: 'invite_1234567890',
    title: 'Закрытые вакансии',
    posts: decorate([{ id: 5, iso: '2026-12-13T10:00:00.000Z', text: 'QA', views: '', reactions: [], media: [], links: [] }],
      { kind: 'invite', channelId: 1234567890 }),
    mode: 'последние 100',
  });
  assert.match(md, /^# Закрытые вакансии$/m);
  assert.match(md, /t\.me\/c\/1234567890\/5/);
  assert.doesNotMatch(md, /t\.me\/invite_/);
  assert.doesNotMatch(md, /\+/);
});

test('the invite source drives the same loop, checkpoint and resume', async () => {
  const pages = [[{ id: 30, iso: '2026-12-13T10:00:00.000Z', text: 'a' }],
                 [{ id: 20, iso: '2026-12-12T10:00:00.000Z', text: 'b' }]];
  const calls = [];
  const deps = { inviteSource: { page: async (before) => {
    calls.push(before);
    const posts = pages.length ? pages.shift() : [];
    return { title: 'Jobs', posts, nextBefore: posts.at(-1)?.id ?? null, end: posts.length === 0 };
  } } };
  const result = await scrapeChannel({
    ref: { kind: 'invite', channelId: 1 }, channel: 'invite_1',
    limit: 2, outDir: await mkTemp(), delay: 0, checkpointKind: 'single',
  }, deps);
  assert.deepEqual(result.posts.map((p) => p.id), [20, 30]);
  assert.equal(calls[0], null);
});

test('no session is a skip, a channel problem is a failure', async () => {
  const entry = { kind: 'invite', hash: 'aaaa', url: 'https://t.me/+aaaa', raw: 'https://t.me/+aaaa' };
  await assert.rejects(
    () => resolveInviteEntry(entry, { api: null, join: false }),
    /нет сессии — node start\.mjs --login/,
  );
  const api = { inspectInvite: async () => ({ type: 'channel' }) };
  await assert.rejects(
    () => resolveInviteEntry(entry, { api, join: false }),
    /не участник — добавьте --join/,
  );
});

test('a dead session stops the batch instead of burning every channel', async () => {
  const dir = await mkTemp();
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['https://t.me/one1', 'https://t.me/two2']));
  let calls = 0;
  await assert.rejects(
    () => runBatch({ listPath, outDir: dir, count: 1, roles: [] }, {
      scrapeChannel: async () => {
        calls++;
        throw new Error('сессия недействительна — выполните node start.mjs --login');
      },
    }),
    /сессия недействительна/,
  );
  assert.equal(calls, 1);
});

test('hidden pre-history reaches the dump and the result', async () => {
  const md = buildMarkdown({
    ref: { kind: 'invite', channelId: 5 },
    channel: 'invite_5',
    title: 'Закрытый',
    posts: decorate([{ id: 1, iso: '2026-12-13T10:00:00.000Z', text: 'x', views: '', reactions: [], media: [], links: [] }],
      { kind: 'invite', channelId: 5 }),
    mode: 'весь архив',
    hiddenPrehistory: true,
  });
  assert.match(md, /история до вступления скрыта/);
  const deps = { inviteSource: { page: async () => ({
    title: 'Закрытый',
    posts: [{ id: 2, iso: '2026-12-13T10:00:00.000Z', text: 'y' }],
    nextBefore: 2,
    end: true,
    hiddenPrehistory: true,
  }) } };
  const result = await scrapeChannel({
    ref: { kind: 'invite', channelId: 5 }, channel: 'invite_5',
    limit: 10, outDir: await mkTemp(), delay: 0, checkpointKind: 'single',
  }, deps);
  assert.equal(result.hiddenPrehistory, true);
});

test('a revoked invite still resolves from the cached channel id', async () => {
  const entry = { kind: 'invite', hash: 'aaaa', url: 'https://t.me/+aaaa', raw: 'https://t.me/+aaaa' };
  const cache = { aaaa: { id: 77, accessHash: 5, title: 'Cached', hiddenPrehistory: false } };
  const api = {
    inspectInvite: async () => {
      throw new Error('ссылка-приглашение недействительна или истекла — возьмите новую у админа канала');
    },
  };
  const resolved = await resolveInviteEntry(entry, { api, join: false, cache });
  assert.equal(resolved.channel, 'invite_77');
  assert.equal(resolved.ref.channelId, 77);
});

test('a dead session stops the batch at the first invite, not after all of them', async () => {
  const dir = await mkTemp();
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['https://t.me/+aaaa', 'https://t.me/+bbbb']));
  let attempts = 0;
  const api = {
    inspectInvite: async () => {
      attempts++;
      throw new Error('сессия недействительна — выполните node start.mjs --login');
    },
    disconnect: async () => {},
  };
  await assert.rejects(
    () => runBatch({ listPath, outDir: dir, count: 1, roles: [] }, { inviteApi: api }),
    /сессия недействительна/,
  );
  assert.equal(attempts, 1);
});

test('missing credentials are reported as credentials, not as a missing session', async () => {
  const dir = await mkTemp();
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['https://t.me/+aaaa']));
  const sessionFile = join(dir, 'telegram.session');
  await writeFile(sessionFile, 'stub');
  const result = await runBatch({ listPath, outDir: dir, count: 1, roles: [] }, {
    env: { TG_SESSION_PATH: sessionFile },
  });
  assert.equal(result.exitCode, 0);
  assert.match(result.ignored.map((item) => item.reason).join('\n'), /нет TG_API_ID\/TG_API_HASH/);
});

test('the client is disconnected when the batch ends', async () => {
  const dir = await mkTemp();
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['https://t.me/+aaaa']));
  let closed = 0;
  const api = {
    inspectInvite: async () => ({ type: 'already' }),
    resolveChannel: async () => ({ id: 5, accessHash: 1, title: 'Jobs', hiddenPrehistory: false }),
    disconnect: async () => {
      closed++;
    },
  };
  const result = await runBatch(
    { listPath, outDir: dir, count: 1, days: 30, roles: [] },
    { inviteApi: api, scrapeChannel: async () => ({ empty: true, posts: [], title: 'Jobs' }) },
  );
  assert.equal(result.exitCode, 0);
  assert.equal(closed, 1);
});
