import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import {
  parseArgs,
  resolveWindow,
  scrapeChannel,
  runBatch,
  appendCheckpointPosts,
  saveCheckpointState,
  checkpointPaths,
  usage,
} from '../start.mjs';

// scrapeChannel/runBatch log progress; keep the test-runner IPC payload small.
console.log = () => {};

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
  assert.throws(() => parseArgs(['progjob', '--days', '0x10']), /--days/);
  assert.throws(() => parseArgs(['progjob', '--days', '1e2']), /--days/);
  assert.throws(() => parseArgs(['progjob', '--since', '2026-02-30']), /--since/);
  assert.throws(() => parseArgs(['progjob', '--since', '13.09.2026']), /--since/);
  assert.throws(() => parseArgs(['progjob', '--days', '90', '--since', '2026-09-13']), /один период/);
  assert.throws(() => parseArgs(['progjob', '--days', '90', '5']), /заменяют/);
  assert.throws(() => parseArgs(['progjob', '--since', '2026-09-13', 'all']), /заменяют/);
  assert.throws(() => parseArgs(['--all', 'workvc']), /--all означает все каналы/);
  assert.throws(() => parseArgs(['--all', '--list', 'x.json']), /--all уже/);
});

test('parseArgs rejects a count combined with a window', () => {
  assert.throws(() => parseArgs(['--all', '500', '--days', '90']), /заменяют/);
});

test('resolveWindow computes days and since cutoffs', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const days = resolveWindow({ days: 90, since: null }, now);
  assert.equal(days.cutoffMs, now - 90 * 86400000);
  assert.equal(days.key, 'days:90');
  assert.equal(days.label, 'последние 90 дней');
  assert.equal(days.phrase, 'за последние 90 дней');
  assert.equal(resolveWindow({ days: null, since: null }, now), null);
  const since = resolveWindow({ days: null, since: '2026-09-13' }, now);
  assert.equal(since.cutoffMs, Date.parse('2026-09-13T00:00:00Z'));
  assert.equal(since.key, 'since:2026-09-13');
  assert.equal(since.label, 'с 2026-09-13');
  assert.equal(since.phrase, 'с 2026-09-13');
  assert.equal(resolveWindow({ days: 1, since: null }, now).label, 'последние 1 день');
  assert.equal(resolveWindow({ days: 2, since: null }, now).label, 'последние 2 дня');
  assert.equal(resolveWindow({ days: 5, since: null }, now).label, 'последние 5 дней');
  assert.equal(resolveWindow({ days: 21, since: null }, now).label, 'последние 21 день');
  assert.equal(resolveWindow({ days: 1, since: null }, now).phrase, 'за последние 1 день');
  assert.equal(resolveWindow({ days: 2, since: null }, now).phrase, 'за последние 2 дня');
  assert.equal(resolveWindow({ days: 5, since: null }, now).phrase, 'за последние 5 дней');
});

const htmlPost = (id, iso) =>
  `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="test/${id}">` +
  `<time datetime="${iso}"></time><div class="tgme_widget_message_text js-message_text">пост ${id}</div></div></div>`;

const pagesFetcher = (pages, seen = []) => async (url) => {
  seen.push(url);
  if (!(url in pages)) throw new Error(`unexpected url ${url}`);
  return pages[url];
};

const captureLogs = async (fn) => {
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  try {
    await fn();
  } finally {
    console.log = original;
  }
  return logs;
};

test('progress log shows how far back the download reached', async () => {
  const base = 'https://t.me/s/test';
  const pages = {
    [base]: htmlPost(103, '2026-12-10T00:00:00+00:00') + htmlPost(104, '2026-12-11T00:00:00+00:00') + '<a data-before="103"></a>',
    [`${base}?before=103`]: htmlPost(101, '2026-12-01T00:00:00+00:00') + htmlPost(102, '2026-12-09T00:00:00+00:00'),
  };
  const logs = await captureLogs(async () =>
    scrapeChannel(
      { channel: 'test', limit: 100, all: false, window: null, outDir: await mkdtemp(join(tmpdir(), 'progress-')), delay: 0, fresh: true },
      { fetchPage: pagesFetcher(pages) },
    ),
  );
  assert.ok(
    logs.includes('Страница 2: +2 (всего 4), скачаны посты начиная с 2026-12-01 00:00 UTC — конец архива'),
    logs.join('\n'),
  );
});

test('resume log says an interrupted download is continued', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'resume-'));
  const paths = checkpointPaths(outDir, 'test');
  await appendCheckpointPosts(paths, [
    { id: 104, iso: '2026-12-11T00:00:00+00:00', text: 'пост 104', views: '', reactions: [], media: [], links: [] },
  ]);
  await saveCheckpointState(paths, {
    channel: 'test',
    title: '',
    nextBefore: null,
    count: 1,
    mode: 'последние 1',
    windowKey: 'count:1',
    cutoffMs: null,
    windowLabel: 'последние 1',
    startedAt: '2026-12-11T00:00:00.000Z',
    updatedAt: '2026-12-11T00:00:00.000Z',
  });
  const logs = await captureLogs(() =>
    scrapeChannel(
      { channel: 'test', limit: 1, all: false, window: null, outDir, delay: 0, fresh: false },
      { fetchPage: async () => assert.fail('checkpoint already covers the limit, must not fetch') },
    ),
  );
  assert.ok(
    logs.includes('Найден сохранённый прогресс @test: 1 пост уже скачано. Продолжаю...'),
    logs.join('\n'),
  );
});

test('window pages back until the cutoff and trims the straddling page', async () => {
  const base = 'https://t.me/s/test';
  const pages = {
    [base]: htmlPost(103, '2026-12-10T00:00:00+00:00') + htmlPost(104, '2026-12-11T00:00:00+00:00') + '<a data-before="103"></a>',
    [`${base}?before=103`]: htmlPost(101, '2026-12-01T00:00:00+00:00') + htmlPost(102, '2026-12-09T00:00:00+00:00') + '<a data-before="101"></a>',
    [`${base}?before=101`]: htmlPost(99, '2026-11-01T00:00:00+00:00') + htmlPost(100, '2026-11-02T00:00:00+00:00') + '<a data-before="99"></a>',
  };
  const seen = [];
  const result = await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:10', cutoffMs: Date.parse('2026-12-02T00:00:00Z'), label: 'последние 10 дней' }, outDir: await mkdtemp(join(tmpdir(), 'window-')), delay: 0, fresh: true },
    { fetchPage: pagesFetcher(pages, seen) },
  );
  assert.deepEqual(result.posts.map((p) => p.id), [102, 103, 104]);
  assert.equal(result.mode, 'последние 10 дней');
  assert.equal(seen.length, 3);
});

test('old pinned post on page 1 does not stop paging', async () => {
  const base = 'https://t.me/s/test';
  const pages = {
    [base]: htmlPost(1, '2020-01-01T00:00:00+00:00') + htmlPost(103, '2026-12-10T00:00:00+00:00') + htmlPost(104, '2026-12-11T00:00:00+00:00') + '<a data-before="103"></a>',
    [`${base}?before=103`]: htmlPost(101, '2026-12-01T00:00:00+00:00') + htmlPost(102, '2026-12-09T00:00:00+00:00') + '<a data-before="101"></a>',
    [`${base}?before=101`]: htmlPost(99, '2026-11-01T00:00:00+00:00') + htmlPost(100, '2026-11-02T00:00:00+00:00') + '<a data-before="99"></a>',
  };
  const seen = [];
  const result = await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:10', cutoffMs: Date.parse('2026-12-02T00:00:00Z'), label: 'последние 10 дней' }, outDir: await mkdtemp(join(tmpdir(), 'window-')), delay: 0, fresh: true },
    { fetchPage: pagesFetcher(pages, seen) },
  );
  assert.deepEqual(result.posts.map((p) => p.id), [102, 103, 104]);
  assert.equal(seen.length, 3);
});

test('no data-before ends the run', async () => {
  const base = 'https://t.me/s/test';
  const pages = {
    [base]: htmlPost(103, '2026-12-10T00:00:00+00:00') + htmlPost(104, '2026-12-11T00:00:00+00:00'),
  };
  const seen = [];
  const result = await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:10', cutoffMs: Date.parse('2026-12-02T00:00:00Z'), label: 'последние 10 дней' }, outDir: await mkdtemp(join(tmpdir(), 'window-')), delay: 0, fresh: true },
    { fetchPage: pagesFetcher(pages, seen) },
  );
  assert.deepEqual(result.posts.map((p) => p.id), [103, 104]);
  assert.equal(seen.length, 1);
});

test('window with no matching posts returns an empty result', async () => {
  const base = 'https://t.me/s/test';
  const pages = {
    [base]: htmlPost(99, '2026-11-01T00:00:00+00:00') + htmlPost(100, '2026-11-02T00:00:00+00:00'),
  };
  const outDir = await mkdtemp(join(tmpdir(), 'window-'));
  const result = await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:10', cutoffMs: Date.parse('2026-12-02T00:00:00Z'), label: 'последние 10 дней' }, outDir, delay: 0, fresh: true },
    { fetchPage: pagesFetcher(pages) },
  );
  assert.equal(result.empty, true);
  assert.deepEqual(result.posts, []);
  assert.equal(result.undatedCount, 0);
});

test('a page without posts reports no access', async () => {
  const base = 'https://t.me/s/test';
  const outDir = await mkdtemp(join(tmpdir(), 'window-'));
  await assert.rejects(
    () => scrapeChannel(
      { channel: 'test', limit: 100, all: false, window: null, outDir, delay: 0, fresh: true },
      { fetchPage: async () => '<html></html>' },
    ),
    /Нет доступа: у @test нет веб-превью\. Возможно, это публичная группа/,
  );
});

test('post without a timestamp is kept and counted', async () => {
  const base = 'https://t.me/s/test';
  const pages = {
    [base]: htmlPost(103, '2026-11-01T00:00:00+00:00') + htmlPost(104, ''),
  };
  const seen = [];
  const result = await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:10', cutoffMs: Date.parse('2026-12-02T00:00:00Z'), label: 'последние 10 дней' }, outDir: await mkdtemp(join(tmpdir(), 'window-')), delay: 0, fresh: true },
    { fetchPage: pagesFetcher(pages, seen) },
  );
  assert.deepEqual(result.posts.map((p) => p.id), [104]);
  assert.equal(result.undatedCount, 1);
  assert.equal(result.empty, false);
});

test('resume keeps the stored cutoff', async () => {
  const base = 'https://t.me/s/test';
  const pages = {
    [base]: htmlPost(103, '2026-12-10T00:00:00+00:00') + htmlPost(104, '2026-12-11T00:00:00+00:00') + '<a data-before="103"></a>',
    [`${base}?before=103`]: htmlPost(101, '2026-12-01T00:00:00+00:00') + htmlPost(102, '2026-12-09T00:00:00+00:00') + '<a data-before="101"></a>',
    [`${base}?before=101`]: htmlPost(99, '2026-11-01T00:00:00+00:00') + htmlPost(100, '2026-11-02T00:00:00+00:00') + '<a data-before="99"></a>',
  };
  const outDir = await mkdtemp(join(tmpdir(), 'window-'));
  await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:90', cutoffMs: Date.parse('2026-12-01T00:00:00Z'), label: 'последние 90 дней' }, outDir, delay: 0, fresh: true },
    { fetchPage: pagesFetcher(pages) },
  );
  const result = await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:90', cutoffMs: Date.parse('2026-12-10T00:00:00Z'), label: 'последние 90 дней' }, outDir, delay: 0, fresh: false },
    { fetchPage: pagesFetcher(pages) },
  );
  assert.deepEqual(result.posts.map((p) => p.id), [101, 102, 103, 104]);
});

test('a different window discards the checkpoint', async () => {
  const base = 'https://t.me/s/test';
  const outDir = await mkdtemp(join(tmpdir(), 'window-'));
  const paths = checkpointPaths(outDir, 'test');
  const post99 = { id: 99, iso: '2026-11-01T00:00:00+00:00', text: 'пост 99', views: '', reactions: [], media: [], links: [] };
  await appendCheckpointPosts(paths, [post99]);
  await saveCheckpointState(paths, { channel: 'test', windowKey: 'days:30', cutoffMs: 0, windowLabel: 'последние 30 дней' });
  const pages = {
    [base]: htmlPost(103, '2026-12-10T00:00:00+00:00') + htmlPost(104, '2026-12-11T00:00:00+00:00'),
  };
  const seen = [];
  const result = await scrapeChannel(
    { channel: 'test', limit: 100, all: false, window: { key: 'days:90', cutoffMs: Date.parse('2026-12-02T00:00:00Z'), label: 'последние 90 дней' }, outDir, delay: 0, fresh: false },
    { fetchPage: pagesFetcher(pages, seen) },
  );
  assert.deepEqual(result.posts.map((p) => p.id), [103, 104]);
  assert.equal(seen[0], base);
});

test('runBatch --all missing channels.json gives a hint', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'window-'));
  await assert.rejects(
    () => runBatch({ listPath: join(dir, 'channels.json'), allChannels: true, outDir: dir, count: 100, delay: 0, fresh: false, days: 90, since: null }, { scrapeChannel: async () => assert.fail('must not scrape') }),
    /channels\.example\.json/,
  );
  assert.deepEqual(await readdir(dir), []);
});

test('runBatch passes one window to every channel and labels partials', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'window-'));
  const list = join(dir, 'list.json');
  await writeFile(list, JSON.stringify(['https://t.me/aachan', 'https://t.me/bbchan']));
  const calls = [];
  const result = await runBatch(
    { listPath: list, allChannels: false, outDir: dir, count: 100, delay: 0, fresh: false, days: 90, since: null },
    {
      now: () => Date.parse('2026-12-12T12:00:00Z'),
      scrapeChannel: async (opts) => {
        calls.push(opts);
        return {
          stopped: opts.channel === 'bbchan',
          title: 't',
          posts: [{ id: 1, iso: '2026-12-11T00:00:00.000Z', url: `https://t.me/${opts.channel}/1`, views: '', reactions: [], media: [], links: [], hints: { title: '', company: '', salary: '', location: '' }, contacts: { phones: [], emails: [], mentions: [] }, text: 'x' }],
          mode: opts.window.label,
          paths: null,
          undatedCount: 0,
        };
      },
    },
  );
  assert.equal(calls[0].window.key, 'days:90');
  assert.equal(calls[0].window.cutoffMs, calls[1].window.cutoffMs);
  assert.equal(result.exitCode, 130);
});

test('usage documents --all, --days and --since', () => {
  const text = usage();
  assert.match(text, /--all/);
  assert.match(text, /все каналы из channels\.json/);
  assert.match(text, /--days/);
  assert.match(text, /--since/);
  assert.match(text, /последние 90 дней|--days 90/);
  assert.match(text, /node start\.mjs --all --days 90/);
  assert.match(text, /--limit/);
  assert.match(text, /заменяют/);
  assert.match(text, /--role/);
});
