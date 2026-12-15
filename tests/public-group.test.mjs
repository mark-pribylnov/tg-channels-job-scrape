import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildMarkdown, decorate, scrapeChannel, runBatch, checkpointPaths, appendCheckpointPosts, saveCheckpointState, noPreviewMessage } from '../start.mjs';

const mkTemp = () => mkdtemp(join(tmpdir(), 'public-group-'));
const htmlPost = (id, iso) =>
  `js-widget_message_wrap data-post="test/${id}" <time datetime="${iso}"></time> <div class="js-message_text">вакансия</div>`;

const groupPost = (id, iso = '2026-12-13T10:00:00.000Z') => ({
  id,
  iso,
  text: 'Открыта вакансия frontend',
  views: '',
  reactions: [],
  media: [],
  links: [],
});

test('an empty public preview falls back to the group source and marks the result', async () => {
  let previewCalls = 0;
  let opened = 0;
  const pages = [[groupPost(30)], []];
  const source = {
    page: async (before) => {
      const posts = pages.shift() ?? [];
      return { title: 'Front-End Developer Jobs', posts, nextBefore: posts.length ? Math.min(...posts.map((p) => p.id)) : null, end: posts.length === 0 };
    },
  };
  const result = await scrapeChannel(
    { channel: 'front_end_jobs', ref: { kind: 'public', handle: 'front_end_jobs' }, limit: 5, outDir: await mkTemp(), delay: 0, fresh: true },
    {
      fetchPage: async () => { previewCalls++; return '<html></html>'; },
      openPublicGroup: async (handle) => { opened++; assert.equal(handle, 'front_end_jobs'); return source; },
    },
  );
  assert.equal(previewCalls, 1);
  assert.equal(opened, 1);
  assert.equal(result.publicGroup, true);
  assert.deepEqual(result.posts.map((p) => p.id), [30]);
});

test('the channel line says the posts came from a public group', async () => {
  const moduleUrl = new URL('../start.mjs', import.meta.url).href;
  const code = `
    import { scrapeChannel } from ${JSON.stringify(moduleUrl)};
    await scrapeChannel(
      { channel: 'front_end_jobs', ref: { kind: 'public', handle: 'front_end_jobs' }, limit: 5, outDir: process.env.OUT, delay: 0, fresh: true },
      {
        fetchPage: async () => '<html></html>',
        openPublicGroup: async () => ({
          page: async (before) => before
            ? { title: 'Front-End Developer Jobs', posts: [], nextBefore: null, end: true }
            : { title: 'Front-End Developer Jobs', posts: [{ id: 30, iso: '2026-12-13T10:00:00.000Z', text: 'вакансия' }], nextBefore: 30, end: false },
        }),
      },
    );
  `;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    encoding: 'utf8',
    env: { ...process.env, OUT: await mkTemp() },
  });
  assert.match(out, /Канал: @front_end_jobs \| последние 5 \(публичная группа, MTProto\)/);
});

test('a preview with posts never opens the group source', async () => {
  let opened = 0;
  const result = await scrapeChannel(
    { channel: 'test', limit: 5, outDir: await mkTemp(), delay: 0, fresh: true },
    {
      fetchPage: async () => htmlPost(30, '2026-12-13T10:00:00.000Z'),
      openPublicGroup: async () => { opened++; throw new Error('must not open'); },
    },
  );
  assert.equal(opened, 0);
  assert.equal(result.publicGroup, false);
  assert.deepEqual(result.posts.map((p) => p.id), [30]);
});

test('no session is a batch skip with the documented reasons', async () => {
  const single = 'Нет доступа: у @front_end_jobs нет веб-превью. Возможно, это публичная группа — войдите: node start.mjs --login-qr (или --login), затем повторите команду.';
  const batch = '@front_end_jobs — нет веб-превью; возможно, это публичная группа. Нужен вход: node start.mjs --login-qr (или --login), затем повторите запуск.';
  assert.equal(noPreviewMessage('front_end_jobs'), single);
  const err = new Error(single);
  err.skipInBatch = batch;
  const dir = await mkTemp();
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['https://t.me/front_end_jobs', 'https://t.me/other1']));
  const seen = [];
  const result = await runBatch({ listPath, outDir: dir, count: 1, roles: [], days: 30 }, {
    scrapeChannel: async ({ channel }) => {
      seen.push(channel);
      if (channel === 'front_end_jobs') throw err;
      return { empty: true, posts: [], title: 'Other' };
    },
  });
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.ignored.map((item) => item.reason), [batch]);
  assert.ok(seen.includes('other1'));
});

test('a group checkpoint resumes through MTProto without fetching the preview', async () => {
  const outDir = await mkTemp();
  const paths = checkpointPaths(outDir, 'front_end_jobs', 'single');
  await appendCheckpointPosts(paths, [groupPost(30)]);
  await saveCheckpointState(paths, {
    channel: 'front_end_jobs',
    title: 'Front-End Developer Jobs',
    nextBefore: 30,
    count: 1,
    mode: 'последние 5',
    windowKey: 'count:5',
    source: 'public-group',
  });
  const pages = [[groupPost(31)], []];
  let opened = 0;
  let previewCalls = 0;
  const result = await scrapeChannel(
    { channel: 'front_end_jobs', ref: { kind: 'public', handle: 'front_end_jobs' }, limit: 5, outDir, delay: 0, fresh: false },
    {
      fetchPage: async () => { previewCalls++; throw new Error('preview must not be fetched'); },
      openPublicGroup: async () => {
        opened++;
        return { page: async () => ({ title: 'Front-End Developer Jobs', posts: pages.shift() ?? [], nextBefore: 31, end: true }) };
      },
    },
  );
  assert.equal(previewCalls, 0);
  assert.equal(opened, 1);
  assert.equal(result.publicGroup, true);
  assert.deepEqual(result.posts.map((p) => p.id), [30, 31]);
});

test('a group dump has the source line and handle-based post urls', () => {
  const md = buildMarkdown({
    channel: 'front_end_jobs',
    title: 'Front-End Developer Jobs',
    posts: decorate([groupPost(30)], { kind: 'public', handle: 'front_end_jobs' }),
    mode: 'последние 30 дней',
    ref: { kind: 'public', handle: 'front_end_jobs' },
    publicGroup: true,
  });
  assert.match(md, /# Источник: публичная группа \(MTProto\)/);
  assert.match(md, /t\.me\/front_end_jobs\/30/);
});

test('a dead session from a public group stops the batch at the first channel', async () => {
  const dir = await mkTemp();
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['https://t.me/front_end_jobs', 'https://t.me/other1']));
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

test('a broadcast channel with a session is a failure and the batch continues', async () => {
  const dir = await mkTemp();
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['https://t.me/front_end_jobs', 'https://t.me/other1']));
  const seen = [];
  const result = await runBatch({ listPath, outDir: dir, count: 1, roles: [], days: 30 }, {
    scrapeChannel: async ({ channel }) => {
      seen.push(channel);
      if (channel === 'front_end_jobs') throw new Error('@front_end_jobs — это публичный канал, а не группа; веб-превью у него нет — такой канал пока не читается.');
      return { empty: true, posts: [], title: 'Other' };
    },
  });
  assert.equal(result.exitCode, 1);
  assert.equal(result.failures.length, 1);
  assert.ok(seen.includes('other1'));
});
