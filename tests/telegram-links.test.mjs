import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  allowTextMentions,
  anchorSelector,
  collectTelegramLinks,
  extractMentionedHandles,
  extractMentionedLinks,
  mergePages,
} from '../scripts/telegram-links.mjs';

test('collects t.me links and dedupes exact duplicates', () => {
  const links = collectTelegramLinks([
    'https://t.me/front_end_dev',
    'https://t.me/front_end_dev',
    'https://t.me/other',
  ]);
  assert.deepEqual(links, ['https://t.me/front_end_dev', 'https://t.me/other']);
});

test('dedupes http and https forms case-insensitively, keeping the first', () => {
  const links = collectTelegramLinks([
    'http://t.me/JavaJobs',
    'https://t.me/javajobs',
  ]);
  assert.deepEqual(links, ['http://t.me/JavaJobs']);
});

test('drops share buttons', () => {
  const links = collectTelegramLinks([
    'https://t.me/share/url?url=https%3A%2F%2Fexample.com',
    'https://t.me/keepme',
  ]);
  assert.deepEqual(links, ['https://t.me/keepme']);
});

test('unwraps url-encoded redirect links', () => {
  const links = collectTelegramLinks([
    'https://example.com/away?to=https%3A%2F%2Ft.me%2Ffront_end_dev',
  ]);
  assert.deepEqual(links, ['https://t.me/front_end_dev']);
});

test('keeps query strings and invite links as produced', () => {
  const links = collectTelegramLinks([
    'https://t.me/talenttech_ru_bot?start=form_send',
    'https://t.me/+TUFeUa6ygutAkcEG',
  ]);
  assert.deepEqual(links, [
    'https://t.me/talenttech_ru_bot?start=form_send',
    'https://t.me/+TUFeUa6ygutAkcEG',
  ]);
});

test('accepts telegram.me and telegram.dog aliases and dedupes them with t.me', () => {
  const links = collectTelegramLinks([
    'https://telegram.me/geekjobs',
    'https://t.me/geekjobs',
    'https://telegram.dog/jc_it',
    'https://telegram.me/share/url?url=x',
  ]);
  assert.deepEqual(links, ['https://telegram.me/geekjobs', 'https://telegram.dog/jc_it']);
});

test('finds plain-text t.me mentions in page text', () => {
  const links = collectTelegramLinks(
    extractMentionedLinks(
      'Каналы: t.me/edtechru, t.me/edtechru. Ещё https://t.me/other и telegram.me/third)',
    ),
  );
  assert.deepEqual(links, [
    'https://t.me/edtechru',
    'https://t.me/other',
    'https://telegram.me/third',
  ]);
});

test('ignores non-telegram and empty hrefs', () => {
  const links = collectTelegramLinks(['', '   ', 'https://example.com', 'mailto:a@b.c']);
  assert.deepEqual(links, []);
});

test('finds bare @handles in page text, skipping bots and ignored site handles', () => {
  const links = collectTelegramLinks(
    extractMentionedHandles(
      'Каналы: @remote_jobs_relocate, @Vakansi_Rus и снова @remote_jobs_relocate. Наш бот @freelance_tgbot, сайт @soprovodai, почта user@example.com',
      { ignore: ['@soprovodai'] },
    ),
  );
  assert.deepEqual(links, [
    'https://t.me/remote_jobs_relocate',
    'https://t.me/Vakansi_Rus',
  ]);
});

test('fills PASTEHERE slots in order, then appends', () => {
  const entries = [
    { source: 'A', channels: ['https://t.me/a'] },
    { source: 'PASTEHERE', channels: [] },
    { source: 'PASTEHERE', channels: [] },
  ];
  const pages = [
    { source: 'B', channels: ['https://t.me/b'] },
    { source: 'C', channels: ['https://t.me/c'] },
    { source: 'D', channels: ['https://t.me/d'] },
  ];
  const result = mergePages(entries, pages);
  assert.deepEqual(result.entries, [
    { source: 'A', channels: ['https://t.me/a'] },
    { source: 'B', channels: ['https://t.me/b'] },
    { source: 'C', channels: ['https://t.me/c'] },
    { source: 'D', channels: ['https://t.me/d'] },
  ]);
  assert.deepEqual(
    { filled: result.filled, appended: result.appended, updated: result.updated },
    { filled: 2, appended: 1, updated: 0 },
  );
});

test('re-run replaces an existing source instead of duplicating it', () => {
  const entries = [{ source: 'A', channels: ['https://t.me/old'] }];
  const pages = [{ source: 'A', channels: ['https://t.me/new'] }];
  const result = mergePages(entries, pages);
  assert.deepEqual(result.entries, [{ source: 'A', channels: ['https://t.me/new'] }]);
  assert.deepEqual(
    { filled: result.filled, appended: result.appended, updated: result.updated },
    { filled: 0, appended: 0, updated: 1 },
  );
});

test('role-grouped lists keep roles and add a scanned source per channel', () => {
  const entries = [
    {
      role: 'backend',
      label: 'Backend',
      channels: ['https://t.me/php_jobs'],
      sources: { 'https://t.me/php_jobs': ['https://source-a'] },
    },
  ];
  const pages = [{ source: 'https://source-b', channels: ['https://t.me/php_jobs'] }];
  const result = mergePages(entries, pages);
  assert.equal(result.mode, 'roles');
  assert.equal(result.entries[0].role, 'backend');
  assert.deepEqual(result.entries[0].channels, ['https://t.me/php_jobs']);
  assert.deepEqual(result.entries[0].sources['https://t.me/php_jobs'], [
    'https://source-a',
    'https://source-b',
  ]);
  assert.equal(result.updated, 1);
});

test('role-grouped rerun drops a scanned source and prunes only orphan channels', () => {
  const entries = [
    {
      role: 'backend',
      label: 'Backend',
      channels: ['https://t.me/old', 'https://t.me/keep'],
      sources: {
        'https://t.me/old': ['https://source-a'],
        'https://t.me/keep': ['https://source-a', 'https://source-b'],
      },
    },
  ];
  const pages = [{ source: 'https://source-a', channels: ['https://t.me/keep'] }];
  const result = mergePages(entries, pages);
  assert.deepEqual(result.entries[0].channels, ['https://t.me/keep']);
  assert.deepEqual(result.entries[0].sources['https://t.me/keep'], [
    'https://source-b',
    'https://source-a',
  ]);
  assert.equal(result.removed, 1);
});

test('role-grouped lists put newly discovered channels into unclassified', () => {
  const entries = [
    {
      role: 'backend',
      label: 'Backend',
      channels: ['https://t.me/php_jobs'],
      sources: { 'https://t.me/php_jobs': ['https://source-a'] },
    },
  ];
  const pages = [{ source: 'https://source-b', channels: ['https://t.me/new_channel'] }];
  const result = mergePages(entries, pages);
  const unclassified = result.entries.find((entry) => entry.role === 'unclassified');
  assert.ok(unclassified);
  assert.deepEqual(unclassified.channels, ['https://t.me/new_channel']);
  assert.deepEqual(unclassified.sources['https://t.me/new_channel'], ['https://source-b']);
  assert.equal(result.appended, 1);
});

test('role-grouped matching treats telegram.me and t.me as the same channel', () => {
  const entries = [
    {
      role: 'backend',
      label: 'Backend',
      channels: ['https://telegram.me/php_jobs'],
      sources: { 'https://telegram.me/php_jobs': ['https://source-a'] },
    },
  ];
  const pages = [{ source: 'https://source-b', channels: ['https://t.me/php_jobs'] }];
  const result = mergePages(entries, pages);
  assert.equal(result.appended, 0);
  assert.equal(result.entries.length, 1);
  assert.deepEqual(result.entries[0].sources['https://telegram.me/php_jobs'], [
    'https://source-a',
    'https://source-b',
  ]);
});

test('a scanned page with zero links does not prune its channels', () => {
  const entries = [
    {
      role: 'backend',
      label: 'Backend',
      channels: ['https://t.me/only_a'],
      sources: { 'https://t.me/only_a': ['https://source-a'] },
    },
  ];
  const result = mergePages(entries, [{ source: 'https://source-a', channels: [] }]);
  assert.deepEqual(result.entries[0].channels, ['https://t.me/only_a']);
  assert.deepEqual(result.entries[0].sources['https://t.me/only_a'], ['https://source-a']);
  assert.equal(result.removed, 0);
});

test('role-grouped rerun keeps a channel with no recorded sources', () => {
  const entries = [
    {
      role: 'general-it',
      label: 'General IT / Mixed',
      channels: ['https://t.me/jobsdevby'],
      sources: { 'https://t.me/jobsdevby': [] },
    },
  ];
  const result = mergePages(entries, [{ source: 'https://source-z', channels: [] }]);
  assert.deepEqual(result.entries[0].channels, ['https://t.me/jobsdevby']);
  assert.equal(result.removed, 0);
});

test('role-grouped rerun leaves the verified dead group untouched', () => {
  const entries = [
    {
      role: 'dead',
      label: 'Dead / Unavailable',
      channels: ['https://t.me/dead_channel'],
      sources: { 'https://t.me/dead_channel': ['https://source-a'] },
    },
  ];
  const pages = [{ source: 'https://source-a', channels: [] }];
  const result = mergePages(entries, pages);
  assert.deepEqual(result.entries[0].channels, ['https://t.me/dead_channel']);
  assert.deepEqual(result.entries[0].sources['https://t.me/dead_channel'], ['https://source-a']);
  assert.equal(result.removed, 0);
});

test('harvested links on the denylist are skipped, not added', () => {
  const entries = [
    { role: 'backend', label: 'Backend', channels: ['https://t.me/php_jobs'], sources: { 'https://t.me/php_jobs': ['https://source-a'] } },
  ];
  const pages = [
    {
      source: 'https://source-b',
      channels: ['https://t.me/php_jobs', 'https://t.me/dead_channel'],
    },
  ];
  const result = mergePages(entries, pages, { denylist: ['https://t.me/dead_channel'] });
  const all = result.entries.flatMap((entry) => entry.channels);
  assert.ok(!all.includes('https://t.me/dead_channel'));
  assert.equal(result.skipped, 1);
  assert.ok(!result.entries.some((entry) => entry.role === 'unclassified'));
});

test('kept-channels.json records reviewed non-job channels that stay live', async () => {
  const [keptRaw, removedRaw, channelsRaw, byRoleRaw] = await Promise.all([
    readFile(new URL('../evidence/kept-channels.json', import.meta.url), 'utf8'),
    readFile(new URL('../evidence/removed-channels.json', import.meta.url), 'utf8'),
    readFile(new URL('../channels.json', import.meta.url), 'utf8'),
    readFile(new URL('../evidence/channels-by-role.json', import.meta.url), 'utf8'),
  ]);
  const kept = JSON.parse(keptRaw).kept;
  const removed = JSON.parse(removedRaw).removed;
  const live = new Set(JSON.parse(channelsRaw).flatMap((group) => group.channels));
  const removedUrls = new Set(removed.map((item) => item.url));
  const types = new Map(
    JSON.parse(byRoleRaw).roles.flatMap((group) => group.channels).map((c) => [c.url, c.type]),
  );

  assert.ok(Array.isArray(kept) && kept.length > 0);
  for (const item of kept) {
    assert.match(item.url, /^https:\/\/(?:t\.me|telegram\.me)\//);
    assert.equal(item.verdict, 'keep', `${item.url}: verdict must be keep`);
    assert.ok(item.reason, `${item.url}: reason is required`);
    assert.match(item.reviewedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(live.has(item.url), `${item.url}: kept channel must stay in channels.json`);
    assert.ok(!removedUrls.has(item.url), `${item.url}: kept channel cannot be on the denylist`);
    assert.ok(
      !['vacancies', 'mixed'].includes(types.get(item.url)),
      `${item.url}: kept file is only for non-job preview types`,
    );
  }
});

test('removed-channels.json is a valid, duplicate-free denylist', async () => {
  const data = JSON.parse(
    await readFile(new URL('../evidence/removed-channels.json', import.meta.url), 'utf8'),
  );
  assert.ok(Array.isArray(data.removed) && data.removed.length > 0);
  const urls = new Set();
  for (const item of data.removed) {
    assert.match(item.url, /^https:\/\/(?:t\.me|telegram\.me)\//);
    assert.ok(item.reason, `${item.url}: reason is required`);
    assert.match(item.removedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!urls.has(item.url), `${item.url}: duplicate entry`);
    urls.add(item.url);
  }
});

test('denylisted channels already in the list are removed with their sources', () => {
  const entries = [
    {
      role: 'backend',
      label: 'Backend',
      channels: ['https://t.me/php_jobs', 'https://t.me/dead_channel'],
      sources: {
        'https://t.me/php_jobs': ['https://source-a'],
        'https://t.me/dead_channel': ['https://source-a'],
      },
    },
  ];
  const result = mergePages(entries, [{ source: 'https://source-z', channels: [] }], {
    denylist: ['https://telegram.me/dead_channel'],
  });
  assert.deepEqual(result.entries[0].channels, ['https://t.me/php_jobs']);
  assert.equal(result.entries[0].sources['https://t.me/dead_channel'], undefined);
});

test('denylist matches http and telegram.me aliases', () => {
  const entries = [{ source: 'PASTEHERE', channels: [] }];
  const pages = [{ source: 'https://source-a', channels: ['http://telegram.me/dead_channel'] }];
  const result = mergePages(entries, pages, { denylist: ['https://t.me/dead_channel'] });
  assert.deepEqual(result.entries[0].channels, []);
  assert.equal(result.skipped, 1);
});

test('maps tgstat channel cards to t.me links', () => {
  const links = collectTelegramLinks([
    'https://tgstat.ru/channel/@vakansii_it',
    'https://tgstat.com/ru/channel/@JobBoardOtus',
    'https://tgstat.ru/channel/@php_jobs/stat',
  ]);
  assert.deepEqual(links, [
    'https://t.me/vakansii_it',
    'https://t.me/JobBoardOtus',
    'https://t.me/php_jobs',
  ]);
});

test('skips tgstat cards without a username and non-canonical tgstat pages', () => {
  const links = collectTelegramLinks([
    'https://tgstat.ru/channel/K_KVBCc3-KAxN2Ni',
    'https://tgstat.ru/tag/it-vacancies',
    'https://by.tgstat.com/channel/%40jobsdevby',
  ]);
  assert.deepEqual(links, []);
});

test('dedupes a tgstat card with the same direct t.me link regardless of case', () => {
  const links = collectTelegramLinks([
    'https://tgstat.ru/channel/@JobBoardOtus',
    'https://t.me/jobboardotus',
  ]);
  assert.deepEqual(links, ['https://t.me/JobBoardOtus']);
});

test('scopes tgstat sources to channel cards instead of the site footer', () => {
  for (const source of [
    'https://tgstat.ru/tag/it-vacancies',
    'https://www.tgstat.ru/tag/it-vacancies',
    'https://tgstat.com/ru/tag/it-vacancies',
  ]) {
    assert.equal(anchorSelector(source), 'a[href*="/channel/"]', source);
  }
});

test('does not scan plain-text mentions on canonical tgstat pages', () => {
  assert.equal(allowTextMentions('https://tgstat.ru/tag/it-vacancies'), false);
  assert.equal(allowTextMentions('https://tgstat.com/ru/tag/it-vacancies'), false);
  assert.equal(allowTextMentions('https://example.com/jobs'), true);
  assert.equal(allowTextMentions('https://by.tgstat.com/channel/@jobsdevby'), true);
});

test('keeps the t.me selector for non-canonical tgstat and other sources', () => {
  for (const source of [
    'https://example.com/jobs',
    'https://by.tgstat.com/channel/@jobsdevby',
  ]) {
    assert.match(anchorSelector(source), /a\[href\*="t\.me"\]/, source);
  }
});
