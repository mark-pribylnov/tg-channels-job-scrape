import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtemp, mkdir, writeFile, access, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import {
  readChannelList,
  parseArgs,
  ONE_MODE_ERROR,
  pickRunFolder,
  checkpointPaths,
  clearCheckpoint,
  runBatch,
  buildResultsForRun,
  writeOutputs,
  buildMarkdown,
  usage,
  organizeChannelResults,
  pickBase,
  removePartials,
} from '../start.mjs';

const missing = (path) => access(path).then(() => false).catch(() => true);
const names = (dir) => readdir(dir).then((items) => items.sort());
// README.md is the short user guide; README-2.md keeps the full reference. Contract
// tests read both so documented behavior stays pinned across the split.
const readmeDocs = async () => {
  const [rest, user] = await Promise.all([
    readFile(new URL('../README-2.md', import.meta.url), 'utf8'),
    readFile(new URL('../README.md', import.meta.url), 'utf8'),
  ]);
  return `${rest}\n${user}`;
};

test('readChannelList parses a flat array of t.me links', () => {
  const text = JSON.stringify(['https://t.me/WorkVc', 't.me/workayte', 'workvc']);
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['WorkVc', 'workayte']);
  assert.equal(result.skipped.length, 1);
  assert.equal(result.skipped[0].raw, 'workvc');
  assert.equal(result.skipped[0].name, 'WorkVc');
});

test('readChannelList strips a leading BOM from the JSON file', () => {
  const result = readChannelList('\uFEFF' + JSON.stringify(['https://t.me/workvc']));
  assert.deepEqual(result.channels.map((c) => c.name), ['workvc']);
});

test('readChannelList reads channels from console objects and ignores source', () => {
  const text = JSON.stringify([
    { source: 'https://example.com/list', channels: ['https://t.me/a1b2', 'https://t.me/c3d4'] },
  ]);
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['a1b2', 'c3d4']);
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.ignored, []);
  assert.deepEqual(
    readChannelList('{"channels":["https://t.me/workvc"]}').channels.map((c) => c.name),
    ['workvc'],
  );
});

test('readChannelList ignores share links', () => {
  const text = JSON.stringify([
    'https://t.me/share/url?url=https%3A%2F%2Fexample.com&text=hi',
    'https://t.me/workvc',
  ]);
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['workvc']);
  assert.equal(result.ignored.length, 1);
  assert.equal(result.ignored[0].raw, 'https://t.me/share/url?url=https%3A%2F%2Fexample.com&text=hi');
});

test('readChannelList reports bad entries and keeps going', () => {
  const text = JSON.stringify(['no', 42, { channels: [7] }, 'https://t.me/workvc']);
  const result = readChannelList(text);
  assert.deepEqual(result.channels.map((c) => c.name), ['workvc']);
  assert.equal(result.failures.length, 3);
  assert.equal(result.failures[0].reason, 'Не похоже на имя канала: "no". Пример: workvc');
  assert.equal(result.failures[1].reason, 'Элемент списка должен быть строкой-ссылкой на канал.');
});

test('readChannelList rejects invalid JSON and a wrong top-level shape', () => {
  assert.throws(() => readChannelList('not json'), /Файл списка должен быть корректным JSON:/);
  const shape = 'Файл списка должен быть массивом ссылок t.me/<канал> или объектом с полем channels.';
  assert.throws(() => readChannelList('{"foo":1}'), { message: shape });
  assert.throws(() => readChannelList('null'), { message: shape });
});

const roleList = JSON.stringify([
  { role: 'backend', label: 'Backend', channels: ['https://t.me/php_jobs'] },
  { role: 'qa', label: 'QA / Testing', channels: ['https://t.me/qa_jobs'] },
  { role: 'frontend', label: 'Frontend', channels: ['https://t.me/js_jobs'] },
]);

test('readChannelList keeps only the requested role groups', () => {
  const result = readChannelList(roleList, { roles: ['frontend', 'backend'] });
  assert.deepEqual(result.channels.map((c) => c.name), ['php_jobs', 'js_jobs']);
  assert.deepEqual(result.failures, []);
});

test('readChannelList matches roles ignoring case and spaces', () => {
  const result = readChannelList(roleList, { roles: [' BackEnd '] });
  assert.deepEqual(result.channels.map((c) => c.name), ['php_jobs']);
});

test('readChannelList names the available roles for an unknown role', () => {
  assert.throws(
    () => readChannelList(roleList, { roles: ['backnd'] }),
    { message: 'Неизвестная роль: backnd. Доступные роли: backend, qa, frontend.' },
  );
  assert.throws(
    () => readChannelList(roleList, { roles: ['nope', 'also'] }),
    { message: 'Неизвестные роли: nope, also. Доступные роли: backend, qa, frontend.' },
  );
});

test('readChannelList rejects --role filters on lists without roles', () => {
  const message = 'В файле списка нет групп с полем role. --role работает только со списком вида {role, channels}.';
  assert.throws(() => readChannelList(JSON.stringify(['https://t.me/workvc']), { roles: ['backend'] }), { message });
  assert.throws(
    () => readChannelList(JSON.stringify([
      { source: 'https://example.com/list', channels: ['https://t.me/workvc'] },
    ]), { roles: ['backend'] }),
    { message },
  );
});

test('parseArgs accepts a list path and a count', () => {
  const args = parseArgs(['--list', 'channels.json', '200', '--out', 'dumps', '--fresh']);
  assert.equal(args.listPath, 'channels.json');
  assert.equal(args.count, 200);
  assert.equal(args.outDir, 'dumps');
  assert.equal(args.fresh, true);
  assert.equal(args.channel, '');
  assert.equal(args.all, false);
});

test('parseArgs accepts only a .json list file', () => {
  const ok = parseArgs(['--list', 'channels.JSON']);
  assert.equal(ok.listPath, 'channels.JSON');
  assert.throws(() => parseArgs(['--list', 'channels.txt']), {
    message: '--list принимает только JSON-файл (.json): channels.txt',
  });
});

test('parseArgs keeps the single-channel form', () => {
  const args = parseArgs(['workvc', 'all']);
  assert.equal(args.listPath, null);
  assert.equal(args.channel, 'workvc');
  assert.equal(args.all, true);
  assert.equal(args.count, null);
});

test('parseArgs rejects a second mode', () => {
  assert.throws(() => parseArgs(['workvc', '--list', 'channels.json']), { message: ONE_MODE_ERROR });
  assert.throws(() => parseArgs(['--list', 'channels.json', 'all']), { message: ONE_MODE_ERROR });
  assert.throws(() => parseArgs(['--list', 'channels.json', '--all']), { message: '--all уже означает все каналы из channels.json; --list не нужен.' });
  assert.throws(() => parseArgs(['--list']), { message: '--list требует путь к JSON-файлу со списком каналов.' });
});

test('parseArgs accepts --role lists and implies channels.json', () => {
  const args = parseArgs(['--role', 'backend, QA', '--days', '90']);
  assert.deepEqual(args.roles, ['backend', 'qa']);
  assert.equal(args.listPath, 'channels.json');
  assert.equal(args.allChannels, true);
  assert.equal(args.days, 90);

  const repeated = parseArgs(['--all', '--role', 'backend', '--role', 'backend,qa']);
  assert.deepEqual(repeated.roles, ['backend', 'qa']);
  assert.equal(repeated.listPath, 'channels.json');
});

test('parseArgs keeps an explicit list path with --role', () => {
  const args = parseArgs(['--list', 'custom.json', '--role', 'frontend,mobile', '200']);
  assert.equal(args.listPath, 'custom.json');
  assert.deepEqual(args.roles, ['frontend', 'mobile']);
  assert.equal(args.count, 200);
});

test('parseArgs rejects --role without a value or with a single channel', () => {
  assert.throws(() => parseArgs(['--role']), { message: '--role требует название роли. Пример: --role backend,qa' });
  assert.throws(() => parseArgs(['--role', ' , ']), { message: '--role требует название роли. Пример: --role backend,qa' });
  assert.throws(
    () => parseArgs(['workvc', '--role', 'backend']),
    { message: '--role выбирает роли из списка каналов. Для одного канала роли не нужны: node start.mjs <канал>.' },
  );
});

test('pickRunFolder uses local time and _2 when the stamp exists', async () => {
  const now = new Date(2026, 10, 30, 22, 59);
  const first = join('results', '2026-11-30_2259');
  const folder = await pickRunFolder('results', now, async (path) => path === first);
  assert.equal(folder, join('results', '2026-11-30_2259_2'));
});

test('pickRunFolder takes the stamp from the local clock, not UTC', async () => {
  const now = new Date(2026, 11, 16, 22, 36);
  const folder = await pickRunFolder('results', now, async () => false);
  assert.equal(folder, join('results', '2026-12-16_2236'));
});

test('batch checkpoints are separate from single-channel checkpoints', () => {
  const single = checkpointPaths('results', 'workvc');
  const batch = checkpointPaths('results', 'workvc', 'batch');
  assert.equal(single.posts, join('results', '.partial', 'workvc.posts.jsonl'));
  assert.equal(single.state, join('results', '.partial', 'workvc.state.json'));
  assert.equal(batch.posts, join('results', '.partial', 'workvc.batch.posts.jsonl'));
  assert.equal(batch.state, join('results', '.partial', 'workvc.batch.state.json'));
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

function sampleResult(channel, extra = {}) {
  return {
    stopped: false,
    title: 'Канал',
    posts: [
      {
        id: 1,
        iso: '2026-11-30T00:00:00.000Z',
        url: `https://t.me/${channel}/1`,
        views: '10',
        reactions: [],
        media: [],
        links: [],
        hints: { title: 'Dev', company: '', salary: '', location: '' },
        contacts: { phones: [], emails: [], mentions: [] },
        text: `текст ${channel}`,
      },
    ],
    mode: 'последние 5',
    paths: null,
    ...extra,
  };
}

function emptyResult(channel, outDir = 'results') {
  return {
    stopped: false,
    title: 'Канал',
    posts: [],
    mode: '',
    paths: checkpointPaths(outDir, channel, 'batch'),
    undatedCount: 0,
    empty: true,
  };
}

function batchArgs(dir, listPath, extra = {}) {
  return { listPath, outDir: dir, count: 5, delay: 0, fresh: false, ...extra };
}

test('runBatch writes markdown for successes and keeps going after a failure', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-run-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['fail', 'good', '@good']), 'utf8');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => {
      if (channel === 'fail') throw new Error('нет превью');
      return sampleResult(channel);
    },
  });
  assert.equal(result.exitCode, 1);
  assert.equal(result.succeeded, 1);
  assert.equal(result.failures.some((f) => f.raw === 'fail'), true);
  assert.equal(result.skipped.length, 1);
  const files = await readdir(result.runFolder);
  assert.deepEqual(files, ['good.md']);
  const md = await readFile(join(result.runFolder, 'good.md'), 'utf8');
  assert.match(md, /текст good/);
  assert.match(md, /последние 5/);
});

test('runBatch reports ignored share links without failing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-share-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify([
    'https://t.me/share/url?url=x',
    'https://t.me/workvc',
  ]), 'utf8');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => sampleResult(channel),
  });
  assert.equal(result.exitCode, 0);
  assert.equal(result.succeeded, 1);
  assert.equal(result.ignored.length, 1);
  assert.deepEqual(await readdir(result.runFolder), ['workvc.md']);
});

test('runBatch rejects invalid JSON before creating a folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-json-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, 'not json', 'utf8');
  await assert.rejects(
    () => runBatch(batchArgs(dir, listPath), { scrapeChannel: async () => sampleResult('x') }),
    /Файл списка должен быть корректным JSON:/,
  );
  assert.deepEqual(await readdir(dir), ['channels.json']);
});

test('runBatch creates no folder when every channel fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-none-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['fail']), 'utf8');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async () => {
      throw new Error('нет превью');
    },
  });
  assert.equal(result.exitCode, 1);
  assert.equal(result.runFolder, null);
  assert.deepEqual(await readdir(dir), ['channels.json']);
});

test('runBatch reports an empty period on the channel line and does not fail', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-empty-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['empty', 'good']), 'utf8');
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  const result = await runBatch(batchArgs(dir, listPath, { count: null, days: 1 }), {
    scrapeChannel: async ({ channel }) => (channel === 'empty' ? emptyResult(channel) : sampleResult(channel)),
  });
  console.log = original;
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.failures, []);
  assert.equal(result.empty, 1);
  assert.ok(logs.some((line) => line.includes('@empty — нет постов за последние 1 день.')));
  assert.deepEqual(await readdir(result.runFolder), ['good.md']);
});

test('runBatch prints one summary line when every channel is empty', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-all-empty-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['aaaa', 'bbbb']), 'utf8');
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  const result = await runBatch(batchArgs(dir, listPath, { count: null, days: 1 }), {
    scrapeChannel: async ({ channel }) => emptyResult(channel),
  });
  console.log = original;
  assert.equal(result.exitCode, 0);
  assert.equal(result.runFolder, null);
  assert.equal(result.empty, 2);
  assert.deepEqual(await readdir(dir), ['channels.json']);
  assert.ok(logs.some((line) => line === 'Итог: за последние 1 день постов не было ни в одном из 2 каналов.'));
});

test('runBatch keeps an empty channel out of the failure list and clears its checkpoint', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-empty-fail-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['empty', 'broken']), 'utf8');
  const checkpoint = checkpointPaths(dir, 'empty', 'batch');
  await mkdir(checkpoint.dir, { recursive: true });
  await writeFile(checkpoint.posts, 'old');
  await writeFile(checkpoint.state, '{}');
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  let result;
  try {
    result = await runBatch(batchArgs(dir, listPath, { count: null, days: 1 }), {
      scrapeChannel: async ({ channel }) => {
        if (channel === 'empty') return emptyResult(channel, dir);
        throw new Error('нет превью');
      },
    });
  } finally {
    console.log = original;
  }
  assert.equal(result.exitCode, 1);
  assert.equal(result.empty, 1);
  assert.deepEqual(result.failures.map((f) => f.raw), ['broken']);
  assert.equal(result.runFolder, null);
  assert.equal(await missing(checkpoint.posts), true);
  assert.equal(await missing(checkpoint.state), true);
  assert.ok(logs.some((line) => line.includes('@empty — нет постов за последние 1 день.')));
  assert.ok(!logs.some((line) => line.startsWith('  empty:')));
});

test('runBatch stops on an interrupted channel and keeps its checkpoint', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-stop-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['one1', 'two1']), 'utf8');
  const paths = checkpointPaths(dir, 'one1', 'batch');
  await mkdir(paths.dir, { recursive: true });
  await writeFile(paths.posts, 'kept');
  await writeFile(paths.state, '{}');
  let calls = 0;
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => {
      calls++;
      return sampleResult(channel, { stopped: true });
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.exitCode, 130);
  assert.equal(result.interrupted, true);
  const md = await readFile(join(result.runFolder, 'one1.md'), 'utf8');
  assert.match(md, /остановлено пользователем/);
  assert.equal(await missing(paths.posts), false);
});

test('runBatch deletes a finished channel checkpoint and leaves the single-channel one', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-done-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['good']), 'utf8');
  const batch = checkpointPaths(dir, 'good', 'batch');
  const single = checkpointPaths(dir, 'good');
  await mkdir(batch.dir, { recursive: true });
  await writeFile(batch.posts, 'batch');
  await writeFile(batch.state, '{}');
  await writeFile(single.posts, 'single');
  await writeFile(single.state, '{}');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => sampleResult(channel),
  });
  assert.equal(result.exitCode, 0);
  assert.equal(await missing(batch.posts), true);
  assert.equal(await missing(batch.state), true);
  assert.equal(await missing(single.posts), false);
  assert.equal(await missing(single.state), false);
});

test('runBatch --fresh clears the batch checkpoint before scraping', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-fresh-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['good']), 'utf8');
  const batch = checkpointPaths(dir, 'good', 'batch');
  const single = checkpointPaths(dir, 'good');
  await mkdir(batch.dir, { recursive: true });
  await writeFile(batch.posts, 'batch');
  await writeFile(single.posts, 'single');
  let seenDuringScrape = null;
  await runBatch(batchArgs(dir, listPath, { fresh: true }), {
    scrapeChannel: async ({ channel }) => {
      seenDuringScrape = await missing(batch.posts);
      return sampleResult(channel);
    },
  });
  assert.equal(seenDuringScrape, true);
  assert.equal(await missing(single.posts), false);
});

test('runBatch downloads only channels from the selected roles', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-role-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify([
    { role: 'backend', channels: ['https://t.me/back1'] },
    { role: 'qa', channels: ['https://t.me/qa123'] },
  ]), 'utf8');
  const seen = [];
  const result = await runBatch(batchArgs(dir, listPath, { roles: ['qa'] }), {
    scrapeChannel: async ({ channel }) => {
      seen.push(channel);
      return sampleResult(channel);
    },
  });
  assert.equal(result.exitCode, 0);
  assert.deepEqual(seen, ['qa123']);
  assert.deepEqual(await readdir(result.runFolder), ['qa123.md']);
});

test('an invalid list entry fails the run and still saves the valid channel', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-line-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['no', 'workvc']), 'utf8');
  const result = await runBatch(batchArgs(dir, listPath), {
    scrapeChannel: async ({ channel }) => sampleResult(channel),
  });
  assert.equal(result.exitCode, 1);
  assert.equal(result.succeeded, 1);
  assert.equal(result.failures[0].raw, 'no');
  assert.deepEqual(await readdir(result.runFolder), ['workvc.md']);
});

test('runBatch rejects a missing file, a directory, and an empty list', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-badlist-'));
  await assert.rejects(
    () => runBatch(batchArgs(dir, join(dir, 'missing.json')), { scrapeChannel: async () => sampleResult('x') }),
    { message: `Файл списка не найден: ${join(dir, 'missing.json')}` },
  );
  await mkdir(join(dir, 'adir'));
  await assert.rejects(
    () => runBatch(batchArgs(dir, join(dir, 'adir')), { scrapeChannel: async () => sampleResult('x') }),
    { message: `--list должен быть файлом: ${join(dir, 'adir')}` },
  );
  const empty = join(dir, 'empty.json');
  await writeFile(empty, JSON.stringify([]), 'utf8');
  await assert.rejects(
    () => runBatch(batchArgs(dir, empty), { scrapeChannel: async () => sampleResult('x') }),
    { message: 'В списке нет каналов.' },
  );
});

test('single-channel outputs are Markdown only', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'md-only-'));
  await writeOutputs(join(dir, 'workvc_2026-12-11'), {
    channel: 'workvc',
    title: 'Канал',
    posts: sampleResult('workvc').posts,
    mode: 'последние 5',
  });
  assert.deepEqual(await readdir(dir), ['workvc_2026-12-11.md']);
});

test('writeOutputs keeps job flags in a single-channel file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'single-jobs-'));
  await writeOutputs(join(dir, 'mixx_2026-12-13'), {
    channel: 'mixx',
    title: 'Mix',
    posts: jobSample('mixx').posts,
    mode: 'последние 5',
    jobFlags: true,
  });
  const md = await readFile(join(dir, 'mixx_2026-12-13.md'), 'utf8');
  assert.match(md, /- is_job: да/);
  assert.doesNotMatch(md, /## Вакансии/);
});

test('usage tells a new user how to run a list', () => {
  const text = usage();
  assert.match(text, /--list <файл> \[сколько\]/);
  assert.match(text, /Используйте один режим/);
  assert.match(text, /только Markdown/);
  assert.match(text, /channels\.example\.json/);
  assert.match(text, /только JSON/i);
  assert.match(text, /--role/);
  assert.match(text, /--role backend,qa/);
  assert.match(text, /не продолжая с сохранённого места/);
  assert.match(text, /только в режиме списка/);
  assert.match(text, /нет постов/);
  assert.match(text, /Итог:/);
  assert.match(text, /--job-flags/);
  assert.match(text, /--jobs-only/);
  assert.match(text, /is_job/);
  assert.match(text, /Вакансии: X, остальные: Y/);
  assert.match(text, /docs\/manuals\/job-filter\.md/);
  assert.doesNotMatch(text, /jsonl/i);
  // .csv appears only as the automatic 0_RESULTS.csv table, never as a dump format.
  const csvMentions = text.match(/[A-Za-z0-9_]+\.csv/gi) ?? [];
  assert.ok(csvMentions.length > 0);
  assert.ok(csvMentions.every((name) => name === '0_RESULTS.csv'), `unexpected .csv mention: ${csvMentions}`);
  assert.doesNotMatch(text, /дамп/i);
});

test('usage explains the per-channel folder', () => {
  assert.match(usage(), /results\/<канал>\//);
});

test('role docs stay in sync with channels.json', async () => {
  const groups = JSON.parse(await readFile(new URL('../channels.json', import.meta.url), 'utf8'));
  const readme = await readmeDocs();
  const help = usage();
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const { role, label } of groups) {
    assert.ok(role, 'every group in channels.json must have a role');
    assert.match(
      readme,
      new RegExp('\\|\\s*`' + escape(role) + '`\\s*\\|\\s*' + escape(label) + '\\s*\\|'),
      `README role table is missing ${role} (${label})`,
    );
    assert.match(
      help,
      new RegExp('(^|[^a-z0-9-])' + escape(role) + '([^a-z0-9-]|$)', 'm'),
      `usage() is missing role ${role}`,
    );
  }
});

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

function gitExit(args) {
  try {
    execFileSync('git', args, { cwd: repoRoot, stdio: 'ignore' });
    return 0;
  } catch (err) {
    return err.status;
  }
}

test('readme and the example JSON tell a new user what to run', async () => {
  const readme = await readmeDocs();
  const example = JSON.parse(await readFile(new URL('../channels.example.json', import.meta.url), 'utf8'));
  assert.deepEqual(example, [
    {
      role: 'general-it',
      label: 'General IT / Mixed',
      channels: ['https://t.me/workvc', 'https://t.me/workayte'],
      sources: {
        'https://t.me/workvc': ['https://example.com/source-list'],
        'https://t.me/workayte': ['https://example.com/source-list'],
      },
    },
  ]);
  assert.match(readme, /## 3\. Несколько каналов/);
  assert.match(readme, /node start\.mjs --list channels\.json/);
  assert.match(readme, /только JSON/i);
  assert.match(readme, /channels\.example\.json/);
  assert.match(readme, /"role": "backend"/);
  assert.match(readme, /sources/);
  assert.match(readme, /--role backend,qa/);
  assert.match(readme, /нет постов за <период>/);
  assert.match(readme, /Итог: за последние/);
  assert.match(readme, /Только выбранные роли/);
  assert.match(readme, /работает только в режиме списка/);
  assert.match(readme, /--job-flags/);
  assert.match(readme, /--jobs-only/);
  assert.match(readme, /is_job/);
  assert.match(readme, /## Вакансии \(N\)/);
  assert.match(readme, /docs\/manuals\/job-filter\.md/);
  assert.doesNotMatch(readme, /канал скачивается целиком/);
  assert.doesNotMatch(readme, /поля `role`, `label` и `sources` игнорируются/);
  assert.match(readme, /evidence\/channels-by-role\.json/);
  assert.match(readme, /evidence\/channels_check\.json/);
  assert.match(readme, /check-channels-core\.mjs/);
  assert.match(readme, /evidence\/channel-sources\.json/);
  assert.match(readme, /tgstat/);
  assert.doesNotMatch(readme, /channels\.example\.txt|channels\.txt/);
  assert.match(readme, /results\/workayte\//);
  assert.equal(gitExit(['check-ignore', '-q', 'channels.json']), 1);
  assert.equal(gitExit(['ls-files', '--error-unmatch', 'channels.json']), 0);
});

test('evidence docs explain what each proof file is for', async () => {
  const doc = await readFile(new URL('../evidence/README.md', import.meta.url), 'utf8');
  assert.match(doc, /channels-by-role\.json/);
  assert.match(doc, /channels-audit\.md/);
  assert.match(doc, /channels_check\.json/);
  assert.match(doc, /UNVERIFIED/);
  assert.match(doc, /unverified-contact/);
  assert.match(doc, /t\.me\/s\//);
  assert.match(doc, /channel-sources\.json/);
  assert.match(doc, /channels-drop-candidates\.md/);
  assert.match(doc, /scripts\/generate-drop-list\.mjs/);
  assert.match(doc, /Зачем нужен/);
  assert.match(doc, /Ограничения/);
});

test('classification methodology documents the rules and refresh commands', async () => {
  const doc = await readFile(new URL('../docs/manuals/channel-classification.ru.md', import.meta.url), 'utf8');
  assert.match(doc, /php_jobs/);
  assert.match(doc, /jobs1c/);
  assert.match(doc, /scripts\/classify-channels\.mjs/);
  assert.match(doc, /scripts\/audit-channels\.mjs/);
  assert.match(doc, /scripts\/generate-drop-list\.mjs/);
  assert.match(doc, /removed-channels\.json/);
  assert.match(doc, /dead/);
  assert.match(doc, /UNVERIFIED/);
  assert.match(doc, /t\.me\/s\//);
  assert.match(doc, /--out/);
  assert.match(doc, /--role/);
  assert.match(doc, /tgstat/);
  assert.match(doc, /tgstat\.com\/ru/);
  assert.doesNotMatch(doc, /игнорирует `role`/);
});

test('channel review manual documents the keep/drop rule and the human gate', async () => {
  const doc = await readFile(new URL('../docs/manuals/channel-review.ru.md', import.meta.url), 'utf8');
  assert.match(doc, /Оставить.*публикует вакансии/);
  assert.match(doc, /Удалить.*не публикует вакансии никогда/);
  assert.match(doc, /эвристики по превью/);
  assert.match(doc, /Кандидата нельзя подтвердить, не прочитав его последние посты/);
  assert.match(doc, /Решение принимает человек/);
  assert.match(doc, /kept-channels\.json/);
  assert.match(doc, /removed-channels\.json/);
  assert.match(doc, /tgstat/);
  assert.match(doc, /общую страницу .*Contact/);
  assert.match(doc, /UNVERIFIED/);
});

test('channel freshness docs and usage pin the new commands and limits', async () => {
  const readme = await readmeDocs();
  const help = usage();
  const ru = await readFile(new URL('../docs/manuals/channel-review.ru.md', import.meta.url), 'utf8');
  const en = await readFile(new URL('../docs/manuals/en/channel-review.en.md', import.meta.url), 'utf8');

  assert.match(readme, /30 (дней|суток)/i);
  assert.match(readme, /CHANNELS-TO-CHECK\.md/);
  assert.match(readme, /check-channels-health\.mjs/);
  assert.match(readme, /mark-channel\.mjs[^\n]*--drop --reason/);
  assert.match(readme, /UNVERIFIED[^\n]*не считается ошибкой/i);

  assert.match(help, /check-channels-health\.mjs/);
  assert.match(help, /mark-channel\.mjs[^\n]*--keep/);
  assert.match(help, /mark-channel\.mjs[^\n]*--drop --reason/);
  assert.match(help, /--no-service-check[^\n]*каналы/);

  for (const [name, doc] of [['ru', ru], ['en', en]]) {
    assert.match(doc, /CHANNELS-TO-CHECK\.md/, `${name}: report path`);
    assert.match(doc, /check-channels-health\.mjs/, `${name}: checker`);
    assert.match(doc, /mark-channel\.mjs/, `${name}: verdict command`);
    assert.match(doc, /--keep/, `${name}: keep flag`);
    assert.match(doc, /--drop --reason/, `${name}: drop flag`);
    assert.match(doc, /24\s*(ч|h)/i, `${name}: 24h gap`);
    assert.match(doc, /(две|два|двух|two)[^\n]*(strike|ошибк|проверк|failure)/i, `${name}: two strikes`);
  }
});

test('resume-posting doc lists verified publishing places', async () => {
  const doc = await readFile(new URL('../POST-CV-HERE.md', import.meta.url), 'utf8');
  assert.match(doc, /digitalcv/);
  assert.match(doc, /it_jobs_resumes_bot/);
  assert.match(doc, /Проверено:\*\* 2026-12-13/);
  assert.match(doc, /Пополнение/);
});

test('a channel with one result stays a single file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-one-'));
  await writeFile(join(dir, 'workvc_2026-12-11.md'), 'one');
  const result = await organizeChannelResults(dir, 'workvc');
  assert.deepEqual(result, { folder: null, moved: [] });
  assert.deepEqual(await names(dir), ['workvc_2026-12-11.md']);
});

test('two results for a channel move into its folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-two-'));
  await writeFile(join(dir, 'workayte_2026-12-11.md'), 'a');
  await writeFile(join(dir, 'workayte_2026-12-11_1745.md'), 'b');
  const result = await organizeChannelResults(dir, 'workayte');
  assert.equal(result.folder, join(dir, 'workayte'));
  assert.deepEqual(await names(dir), ['workayte']);
  assert.deepEqual(await names(join(dir, 'workayte')), [
    'workayte_2026-12-11.md',
    'workayte_2026-12-11_1745.md',
  ]);
});

test('a partial snapshot counts as a second file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-partial-'));
  await writeFile(join(dir, 'workayte_2026-12-11.md'), 'full');
  await writeFile(join(dir, 'workayte_2026-12-11_partial.md'), 'part');
  await organizeChannelResults(dir, 'workayte');
  assert.deepEqual(await names(join(dir, 'workayte')), [
    'workayte_2026-12-11.md',
    'workayte_2026-12-11_partial.md',
  ]);
});

test('a new result joins an existing channel folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-existing-'));
  await mkdir(join(dir, 'workayte'));
  await writeFile(join(dir, 'workayte', 'workayte_2026-12-11.md'), 'a');
  await writeFile(join(dir, 'workayte', 'workayte_2026-12-11_1745.md'), 'b');
  const result = await organizeChannelResults(dir, 'workayte');
  assert.equal(result.folder, join(dir, 'workayte'));
  assert.deepEqual(await names(dir), ['workayte']);
  assert.deepEqual(await names(join(dir, 'workayte')), [
    'workayte_2026-12-11.md',
    'workayte_2026-12-11_1745.md',
  ]);
});

test('a longer channel name does not capture a shorter one', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-prefix-'));
  await writeFile(join(dir, 'work_2026-12-11.md'), 'a');
  await writeFile(join(dir, 'work_2026-12-11_1745.md'), 'b');
  await writeFile(join(dir, 'work_vc_2026-12-11.md'), 'other');
  await organizeChannelResults(dir, 'work');
  assert.deepEqual(await names(dir), ['work', 'work_vc_2026-12-11.md']);
  assert.deepEqual(await names(join(dir, 'work')), [
    'work_2026-12-11.md',
    'work_2026-12-11_1745.md',
  ]);
});

test('an existing folder is kept when it holds one file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'group-keep-'));
  await mkdir(join(dir, 'workvc'));
  await writeFile(join(dir, 'workvc', 'workvc_2026-12-11.md'), 'a');
  const result = await organizeChannelResults(dir, 'workvc');
  assert.equal(result.folder, join(dir, 'workvc'));
  assert.deepEqual(await names(dir), ['workvc']);
  assert.deepEqual(await names(join(dir, 'workvc')), ['workvc_2026-12-11.md']);
});

test('pickBase avoids a name that exists only in the channel folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pickbase-folder-'));
  await mkdir(join(dir, 'workvc'));
  await writeFile(join(dir, 'workvc', 'workvc_2026-12-11.md'), 'a');
  const now = new Date(2026, 11, 11, 10, 20);
  assert.equal(await pickBase(dir, 'workvc', now), join(dir, 'workvc_2026-12-11_1020'));
});

test('pickBase still avoids a name at the top level', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pickbase-top-'));
  await writeFile(join(dir, 'workvc_2026-12-11.md'), 'a');
  const now = new Date(2026, 11, 11, 10, 20);
  assert.equal(await pickBase(dir, 'workvc', now), join(dir, 'workvc_2026-12-11_1020'));
});

test('removePartials cleans the top level and the channel folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rm-partials-'));
  await mkdir(join(dir, 'workvc'));
  await writeFile(join(dir, 'workvc_2026-12-11_partial.md'), 'p');
  await writeFile(join(dir, 'workvc', 'workvc_2026-12-11_partial.md'), 'p');
  await writeFile(join(dir, 'workvc_2026-12-11.md'), 'full');
  await writeFile(join(dir, 'workvc', 'workvc_2026-12-11.md'), 'full');
  await removePartials(dir, 'workvc');
  assert.deepEqual(await names(dir), ['workvc', 'workvc_2026-12-11.md']);
  assert.deepEqual(await names(join(dir, 'workvc')), ['workvc_2026-12-11.md']);
});

test('a list with an invite keeps it as an invite entry', () => {
  const parsed = readChannelList(JSON.stringify([{ role: 'x', channels: ['@workvc', 'https://t.me/+aaaa'] }]));
  assert.deepEqual(parsed.channels, [
    { kind: 'public', name: 'workvc', raw: '@workvc' },
    { kind: 'invite', hash: 'aaaa', url: 'https://t.me/+aaaa', raw: 'https://t.me/+aaaa' },
  ]);
  assert.deepEqual(parsed.failures, []);
});

test('a joinchat invite is not parsed as a channel and not a failure', () => {
  const parsed = readChannelList(JSON.stringify(['https://t.me/joinchat/M1ptF1Zse90yMjYy']));
  assert.equal(parsed.channels.length, 1);
  assert.equal(parsed.channels[0].kind, 'invite');
  assert.equal(parsed.channels[0].hash, 'M1ptF1Zse90yMjYy');
  assert.deepEqual(parsed.failures, []);
});

test('an unread group invite is ignored with a reason, an unread channel is kept', () => {
  const notReadYet = new Map([
    ['https://t.me/+group1', { url: 'https://t.me/+group1', kind: 'group' }],
    ['https://t.me/+chan1', { url: 'https://t.me/+chan1', kind: 'channel' }],
  ]);
  const parsed = readChannelList(
    JSON.stringify(['https://t.me/+group1', 'https://t.me/+chan1']),
    { notReadYet },
  );
  assert.equal(parsed.channels.length, 1);
  assert.equal(parsed.channels[0].hash, 'chan1');
  assert.deepEqual(parsed.ignored.map((i) => i.raw), ['https://t.me/+group1']);
});

test('usage documents closed channels, --login and --join', () => {
  const text = usage();
  assert.match(text, /--login/);
  assert.match(text, /--login-qr/);
  assert.match(text, /--join/);
  assert.match(text, /Закрытые каналы читаются с вашего аккаунта/);
  assert.match(text, /сохранить один раз/);
  assert.match(text, /TG_SESSION_PATH/);
  assert.match(text, /нет сессии/);
  assert.match(text, /не участник/);
  assert.match(text, /заявка отправлена/);
  assert.match(text, /это группа — не вступаю/);
});

test('parseArgs accepts --job-flags and --jobs-only; jobs-only implies flags', () => {
  const flags = parseArgs(['workvc', '--job-flags']);
  assert.equal(flags.jobFlags, true);
  assert.equal(flags.jobsOnly, false);

  const split = parseArgs(['--list', 'channels.json', '--jobs-only']);
  assert.equal(split.jobsOnly, true);
  assert.equal(split.jobFlags, true);
});

function jobSample(channel) {
  const base = {
    iso: '2026-11-30T00:00:00.000Z',
    views: '10',
    reactions: [],
    media: [],
    links: [],
    hints: { title: '', company: '', salary: '', location: '' },
    contacts: { phones: [], emails: [], mentions: [] },
  };
  return {
    stopped: false,
    title: 'Канал',
    posts: [
      { ...base, id: 1, url: `https://t.me/${channel}/1`, text: 'job one', job: { isJob: true, score: 8, signals: ['hiring', 'salary'] } },
      { ...base, id: 2, url: `https://t.me/${channel}/2`, text: 'other one', job: { isJob: false, score: 1, signals: ['news'] } },
      { ...base, id: 3, url: `https://t.me/${channel}/3`, text: 'job two', job: { isJob: true, score: 6, signals: ['vacancy_word'] } },
    ],
    mode: 'последние 5',
    paths: null,
  };
}

test('default Markdown has no job flags and no job sections', () => {
  const md = buildMarkdown({
    channel: 'mix',
    title: 'Mix',
    posts: jobSample('mix').posts,
    mode: 'последние 5',
  });
  assert.doesNotMatch(md, /is_job|job_score|сигналы|## Вакансии|## Остальные посты/);
  assert.match(md, /job one/);
  assert.match(md, /other one/);
});

test('--job-flags adds a explainable verdict to every card', () => {
  const md = buildMarkdown({
    channel: 'mix',
    title: 'Mix',
    posts: jobSample('mix').posts,
    mode: 'последние 5',
    jobFlags: true,
  });
  assert.match(md, /- is_job: да\n- job_score: 8\n- сигналы: hiring, salary/);
  assert.match(md, /- is_job: нет\n- job_score: 1\n- сигналы: news/);
});

test('--jobs-only puts jobs first and keeps every other post in a second section', () => {
  const md = buildMarkdown({
    channel: 'mix',
    title: 'Mix',
    posts: jobSample('mix').posts,
    mode: 'последние 5',
    jobsOnly: true,
  });
  assert.match(md, /# Вакансии: 2 из 3/);
  assert.match(md, /## Вакансии \(2\)\n\n### 1\./);
  assert.match(md, /## Остальные посты \(1\)\n\n### 3\./);
  assert.ok(md.indexOf('job one') < md.indexOf('job two'));
  assert.ok(md.indexOf('job two') < md.indexOf('other one'));
  assert.ok(md.indexOf('## Остальные посты') < md.indexOf('other one'));
  assert.match(md, /- is_job: нет/);
});

test('runBatch prints a per-channel job summary only when flags are requested', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-jobs-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['mixx']), 'utf8');
  const logs = [];
  const original = console.log;
  let result;
  try {
    console.log = (...args) => logs.push(args.join(' '));
    result = await runBatch(batchArgs(dir, listPath, { jobsOnly: true, jobFlags: true }), {
      scrapeChannel: async ({ channel }) => jobSample(channel),
    });
  } finally {
    console.log = original;
  }
  assert.equal(result.exitCode, 0);
  assert.ok(logs.includes('  @mixx — вакансии: 2, остальные: 1.'));
  const md = await readFile(join(result.runFolder, 'mixx.md'), 'utf8');
  assert.match(md, /## Вакансии \(2\)/);
  assert.match(md, /## Остальные посты \(1\)/);
});

test('default runBatch does not print a job summary', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-nojobs-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['mixx']), 'utf8');
  const logs = [];
  const original = console.log;
  try {
    console.log = (...args) => logs.push(args.join(' '));
    await runBatch(batchArgs(dir, listPath), {
      scrapeChannel: async ({ channel }) => jobSample(channel),
    });
  } finally {
    console.log = original;
  }
  assert.ok(!logs.some((line) => line.includes('вакансии:')));
});

test('readme documents the install step and the closed-channel path', async () => {
  const readme = await readmeDocs();
  assert.doesNotMatch(readme, /Ставить пакеты не нужно/);
  assert.match(readme, /npm install/);
  assert.match(readme, /--login/);
  assert.match(readme, /--login-qr/);
  assert.match(readme, /--join/);
  assert.match(readme, /TG_SESSION_PATH/);
  assert.match(readme, /SetEnvironmentVariable/);
  assert.match(readme, /\$null/);
});

test('parseArgs accepts --links and --links-fresh', () => {
  const args = parseArgs(['workvc', '--links', '--links-fresh']);
  assert.equal(args.links, true);
  assert.equal(args.linksFresh, true);
});

test('parseArgs rejects --links-fresh without --links', () => {
  assert.throws(() => parseArgs(['workvc', '--links-fresh']), {
    message: '--links-fresh работает только вместе с --links.',
  });
});

test('usage documents --links, the cache and the limits', () => {
  const text = usage();
  assert.match(text, /--links\b/);
  assert.match(text, /--links-fresh/);
  assert.match(text, /\.cache\/post-links/);
  assert.match(text, /до 20 000 символов/);
  assert.match(text, /один переход/);
});

test('readme documents --links and the manual', async () => {
  const readme = await readmeDocs();
  assert.match(readme, /--links/);
  assert.match(readme, /--links-fresh/);
  assert.match(readme, /Ссылки-вакансии/);
  assert.match(readme, /docs\/manuals\/post-links\.ru\.md/);
});

test('runBatch writes fetched link text into the card', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-links-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['hcareers_jobs']), 'utf8');
  const result = await runBatch(batchArgs(dir, listPath, { links: true }), {
    scrapeChannel: async ({ channel }) => sampleResult(channel),
    expandPostLinks: async (posts) => ({
      posts: posts.map((post) => ({ ...post, linked: [
        { url: 'https://h.careers/job/1', ok: true, status: 'ok', title: 'Dev', text: 'Текст вакансии', truncated: false },
      ] })),
      stats: { selected: 1, fetched: 1, cached: 0, failed: 0, failures: [] },
    }),
  });
  assert.equal(result.exitCode, 0);
  const md = await readFile(join(result.runFolder, 'hcareers_jobs.md'), 'utf8');
  assert.match(md, /Ссылки-вакансии/);
  assert.match(md, /Текст вакансии/);
});

test('an interrupted channel writes the partial card without expanding links', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'batch-stop-links-'));
  const listPath = join(dir, 'channels.json');
  await writeFile(listPath, JSON.stringify(['one1']), 'utf8');
  let expanded = 0;
  const result = await runBatch(batchArgs(dir, listPath, { links: true }), {
    scrapeChannel: async ({ channel }) => sampleResult(channel, { stopped: true }),
    expandPostLinks: async (posts) => {
      expanded++;
      return {
        posts,
        stats: { selected: 0, fetched: 0, cached: 0, failed: 0, failures: [] },
      };
    },
  });
  assert.equal(result.exitCode, 130);
  assert.equal(expanded, 0);
});

test('usage documents --no-service-check', () => {
  assert.match(usage(), /--no-service-check/);
  assert.equal(parseArgs(['workvc', '--no-service-check']).noServiceCheck, true);
  assert.equal(parseArgs(['workvc']).noServiceCheck, false);
});

test('usage and README document linked channels, cadence and the role override', async () => {
  const text = usage();
  const readme = await readmeDocs();
  for (const doc of [text, readme]) {
    assert.match(doc, /linkedChannel/);
    assert.match(doc, /lastPostAt/);
    assert.match(doc, /postsPerMonth/);
    assert.match(doc, /node scripts\/mark-service\.mjs <id> --role <slug>/);
  }
});

test('usage and readme explain public groups without and with login', async () => {
  const readme = await readmeDocs();
  const help = usage();
  for (const text of [readme, help]) {
    assert.match(text, /публичн\S* групп/i);
    assert.match(text, /--login-qr/);
    assert.match(text, /front_end_jobs/);
  }
  assert.match(readme, /нет веб-превью; возможно, это публичная группа/);
  assert.match(readme, /Источник: публичная группа \(MTProto\)/);
  assert.match(readme, /сессия есть, а ключей нет/);
  assert.match(readme, /нет TG_API_ID\/TG_API_HASH/);
  assert.match(help, /TG_API_ID\/TG_API_HASH/);
});

test('parseArgs accepts --no-results', () => {
  assert.equal(parseArgs(['--all', '--no-results']).noResults, true);
  assert.equal(parseArgs(['--all']).noResults, false);
});

test('buildResultsForRun builds RESULTS tables and a timestamped log in the run folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'auto-results-'));
  const folder = join(dir, '2026-12-16_1940');
  await mkdir(folder, { recursive: true });
  const card = [
    '# t.me/test — Test',
    '',
    '---',
    '## 1. 2026-12-15 10:00 UTC | #7',
    '- url: https://t.me/test/7',
    '- подсказка.должность: Senior Python-разработчик',
    '- подсказка.зарплата: не указана',
    '- подсказка.локация: не указана',
    '',
    '**Текст (дословно):**',
    '~~~~text',
    'Senior Python-разработчик',
    'Удалённо',
    'Ищем в команду, отклик: @hr',
    '~~~~',
  ].join('\n');
  await writeFile(join(folder, 'test.md'), card, 'utf8');
  const logs = [];
  const original = console.log;
  let summary;
  try {
    console.log = (...args) => logs.push(args.join(' '));
    summary = await buildResultsForRun(folder);
  } finally {
    console.log = original;
  }
  assert.equal(summary.vacancies, 1);
  assert.ok(logs.includes('Собираю таблицы вакансий…'));
  assert.ok(logs.includes('создаю таблицу 0_RESULTS.xlsx'));
  assert.ok(logs.includes('создаю таблицу 0_RESULTS.md'));
  assert.ok(logs.some((line) => line.startsWith('готово: 1 строк')));
  const files = (await readdir(folder)).sort();
  assert.deepEqual(files, ['0_RESULTS.csv', '0_RESULTS.json', '0_RESULTS.log', '0_RESULTS.md', '0_RESULTS.xlsx', 'test.md']);
  const log = await readFile(join(folder, '0_RESULTS.log'), 'utf8');
  assert.match(log, /Собираю таблицы вакансий…/);
  assert.match(log, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} читаю посты…/m);
  assert.match(log, /создаю 0_RESULTS\.json/);
  assert.match(log, /готово: 1 строк/);
  await rm(dir, { recursive: true, force: true });
});

test('buildResultsForRun reports a selection error without throwing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'auto-results-fail-'));
  const logs = [];
  const original = console.log;
  let summary;
  try {
    console.log = (...args) => logs.push(args.join(' '));
    summary = await buildResultsForRun(join(dir, 'empty-run'));
  } finally {
    console.log = original;
  }
  assert.equal(summary, null);
  assert.ok(logs.some((line) => /^Таблицы не собраны: /.test(line)));
  await rm(dir, { recursive: true, force: true });
});

test('usage and README document automatic RESULTS tables and --no-results', async () => {
  const readme = await readmeDocs();
  for (const text of [usage(), readme]) {
    assert.match(text, /--no-results/);
    assert.match(text, /0_RESULTS\.log/);
    assert.match(text, /0_RESULTS\.xlsx/);
    assert.match(text, /Собираю таблицы вакансий/);
  }
});
