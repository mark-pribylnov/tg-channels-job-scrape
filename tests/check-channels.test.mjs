import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  readPage,
  classifyKind,
  classifyProfile,
  previewUrl,
  checkChannel,
  recheckRows,
  summarize,
  parseCliOptions,
  validateCliOptions,
  STATUS,
} from '../scripts/check-channels-core.mjs';

const FIXTURES = new URL('./fixtures/check-pages/', import.meta.url);
const html = (name) => readFile(new URL(name, FIXTURES), 'utf8');

test('a View page is recognised with its subscriber count', async () => {
  const page = readPage(await html('view.html'));
  assert.equal(page.isView, true);
  assert.equal(page.isContact, false);
  assert.equal(page.title, 'Game Development Jobs');
  assert.equal(page.pageTitle, 'Game Development Jobs');
  assert.equal(page.extra, '44 639 subscribers');
  assert.equal(page.hasCount, true);
  assert.equal(page.action, 'View in Telegram');
  assert.equal(page.description, 'GameDev вакансии и не только.');
});

test('a View page without a count is still a View page', async () => {
  const page = readPage(await html('view-no-count.html'));
  assert.equal(page.isView, true);
  assert.equal(page.hasCount, false);
});

test('a Contact page is recognised, including a tilde og:title', async () => {
  const normal = readPage(await html('contact.html'));
  assert.equal(normal.isContact, true);
  assert.equal(normal.hasCount, false);
  assert.equal(normal.extra, '@zzqqxx_nonexistent');

  const tilde = readPage(await html('contact-tilde.html'));
  assert.equal(tilde.isContact, true);
  assert.equal(tilde.ogTitle, '~');
  assert.equal(tilde.titleTag, 'Telegram: Contact @qzxqzxqzxqzxqzx');
});

test('a public preview is recognised with and without posts', async () => {
  const full = readPage(await html('preview.html'));
  assert.equal(full.isPreview, true);
  assert.equal(full.isContact, false);

  const empty = readPage(await html('preview-empty.html'));
  assert.equal(empty.isPreview, true);
});

test('classifyKind separates public, invite and folder URLs', () => {
  assert.equal(classifyKind('https://t.me/devjobs'), 'public');
  assert.equal(classifyKind('https://t.me/+abc'), 'invite');
  assert.equal(classifyKind('https://t.me/joinchat/abc'), 'invite');
  assert.equal(classifyKind('https://t.me/addlist/abc'), 'folder');
});

test('previewUrl points at the public feed of a profile', () => {
  assert.equal(previewUrl('https://t.me/devjobs'), 'https://t.me/s/devjobs');
  assert.equal(previewUrl('https://telegram.me/DevZoneGD'), 'https://t.me/s/DevZoneGD');
  assert.equal(previewUrl('https://t.me/+abc'), null);
  assert.equal(previewUrl('https://t.me/addlist/abc'), null);
});

test('classifyProfile covers the non-Contact cases', async () => {
  const view = readPage(await html('view.html'));
  assert.deepEqual(classifyProfile('https://t.me/devjobs', view), {
    status: STATUS.OK,
    reason: 'public',
  });

  const limited = readPage(await html('view-no-count.html'));
  assert.deepEqual(classifyProfile('https://t.me/devjobs', limited), {
    status: STATUS.OK,
    reason: 'public (preview-limited)',
  });

  const contact = readPage(await html('contact.html'));
  assert.equal(classifyProfile('https://t.me/zzqqxx_nonexistent', contact), null);

  const invite = readPage(await html('invite.html'));
  assert.deepEqual(classifyProfile('https://t.me/+abc', invite), {
    status: STATUS.BROKEN,
    reason: 'invalid/expired invite link',
  });

  const folder = readPage(await html('folder.html'));
  assert.deepEqual(classifyProfile('https://t.me/addlist/abc', folder), {
    status: STATUS.OK,
    reason: 'folder',
  });

  const stranger = readPage(await html('telegram-org.html'));
  assert.deepEqual(classifyProfile('https://t.me/odd', stranger), {
    status: STATUS.UNVERIFIED,
    reason: 'unexpected page',
  });
});

const noSleep = async () => {};

function page(htmlText, url, overrides = {}) {
  return { httpStatus: 200, finalUrl: url, html: htmlText, ...overrides };
}

function getPageFrom(routes) {
  return async (url) => {
    const entry = routes[url];
    if (entry === undefined) throw new Error(`unexpected request: ${url}`);
    return typeof entry === 'function' ? entry() : entry;
  };
}

function sequence(...items) {
  let index = 0;
  return () => {
    const item = items[Math.min(index++, items.length - 1)];
    if (item instanceof Error) throw item;
    return item;
  };
}

test('a Contact page confirmed by the public preview is OK', async () => {
  const calls = [];
  const profile = page(await html('contact.html'), 'https://t.me/zzqqxx_nonexistent');
  const preview = page(await html('preview.html'), 'https://t.me/s/zzqqxx_nonexistent');
  const row = await checkChannel('https://t.me/zzqqxx_nonexistent', {
    getPage: async (url) => {
      calls.push(url);
      return url === profile.finalUrl ? profile : preview;
    },
    sleep: noSleep,
    retryCount: 1,
  });
  assert.equal(row.status, 'OK');
  assert.equal(row.reason, 'public (contact page, preview confirms)');
  assert.deepEqual(row.contact_check, { preview: 'alive', recheck: null });
  assert.deepEqual(calls, ['https://t.me/zzqqxx_nonexistent', 'https://t.me/s/zzqqxx_nonexistent']);
});

test('zero-post preview still confirms a channel', async () => {
  const profile = page(await html('contact.html'), 'https://t.me/zzqqxx_nonexistent');
  const preview = page(await html('preview-empty.html'), 'https://t.me/s/zzqqxx_nonexistent');
  const row = await checkChannel('https://t.me/zzqqxx_nonexistent', {
    getPage: getPageFrom({ [profile.finalUrl]: profile, [preview.finalUrl]: preview }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'OK');
  assert.equal(row.contact_check.preview, 'alive');
});

test('a tilde og:title does not hide a Contact page', async () => {
  const url = 'https://t.me/qzxqzxqzxqzxqzx';
  const contact = page(await html('contact-tilde.html'), url);
  const row = await checkChannel(url, {
    getPage: getPageFrom({ [url]: contact, 'https://t.me/s/qzxqzxqzxqzxqzx': contact }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'BROKEN');
  assert.equal(row.reason, 'username does not exist');
  assert.equal(row.contact_check.preview, 'missing');
});

test('a still-Contact recheck stays BROKEN', async () => {
  const url = 'https://t.me/zzqqxx_nonexistent';
  const contact = page(await html('contact.html'), url);
  const routes = { [url]: contact, 'https://t.me/s/zzqqxx_nonexistent': contact };
  const row = await checkChannel(url, { getPage: getPageFrom(routes), sleep: noSleep });
  assert.equal(row.status, 'BROKEN');

  const rows = [row];
  await recheckRows(rows, {
    getPage: getPageFrom(routes),
    sleep: noSleep,
    recheckDelay: 0,
    betweenDelay: 0,
  });
  assert.equal(rows[0].status, 'BROKEN');
  assert.deepEqual(rows[0].recheck, { status: 'BROKEN', reason: 'username does not exist' });
  assert.equal(rows[0].contact_check.preview, 'missing');
  assert.equal(rows[0].contact_check.recheck, 'missing');
});

test('a recheck that sees View restores a Contact row', async () => {
  const url = 'https://t.me/zzqqxx_nonexistent';
  const contact = page(await html('contact.html'), url);
  const view = page(await html('view.html'), url);
  const row = await checkChannel(url, {
    getPage: getPageFrom({ [url]: contact, 'https://t.me/s/zzqqxx_nonexistent': contact }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'BROKEN');

  const rows = [row];
  await recheckRows(rows, {
    getPage: getPageFrom({ [url]: view }),
    sleep: noSleep,
    recheckDelay: 0,
    betweenDelay: 0,
  });
  assert.equal(rows[0].status, 'OK');
  assert.equal(rows[0].reason, 'public (contact page, recheck confirms)');
  assert.deepEqual(rows[0].recheck, { status: 'OK', reason: 'public' });
  assert.equal(rows[0].contact_check.preview, 'missing');
  assert.equal(rows[0].contact_check.recheck, 'alive');
});

test('an unconfirmed Contact page is UNVERIFIED, never BROKEN', async () => {
  const url = 'https://t.me/zzqqxx_nonexistent';
  const contact = page(await html('contact.html'), url);
  const brokenPreview = () => {
    throw new Error('preview unavailable');
  };
  const row = await checkChannel(url, {
    getPage: getPageFrom({ [url]: contact, 'https://t.me/s/zzqqxx_nonexistent': brokenPreview }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'UNVERIFIED');
  assert.equal(row.reason, 'unverified-contact');
  assert.deepEqual(row.contact_check, { preview: 'error', recheck: null });

  const rows = [row];
  await recheckRows(rows, {
    getPage: getPageFrom({ [url]: contact, 'https://t.me/s/zzqqxx_nonexistent': brokenPreview }),
    sleep: noSleep,
    recheckDelay: 0,
    betweenDelay: 0,
  });
  assert.equal(rows[0].status, 'UNVERIFIED');
  assert.equal(rows[0].reason, 'unverified-contact');
  assert.equal(rows[0].contact_check.recheck, 'error');
});

test('a profile fetch failure is UNVERIFIED with the error reason', async () => {
  const calls = [];
  const url = 'https://t.me/devjobs';
  const row = await checkChannel(url, {
    getPage: async (requested) => {
      calls.push(requested);
      throw new Error('boom');
    },
    sleep: noSleep,
    retryCount: 4,
  });
  assert.equal(row.status, 'UNVERIFIED');
  assert.equal(row.reason, 'fetch failed: boom');
  assert.equal(calls.length, 4);
});

test('a recovered fetch failure is public, not a confirmed contact', async () => {
  const url = 'https://t.me/devjobs';
  const failed = await checkChannel(url, {
    getPage: async () => {
      throw new Error('boom');
    },
    sleep: noSleep,
  });
  const view = page(await html('view.html'), url);
  const rows = [failed];
  await recheckRows(rows, {
    getPage: getPageFrom({ [url]: view }),
    sleep: noSleep,
    recheckDelay: 0,
    betweenDelay: 0,
  });
  assert.equal(rows[0].status, 'OK');
  assert.equal(rows[0].reason, 'public');
  assert.deepEqual(rows[0].recheck, { status: 'OK', reason: 'public' });
  assert.equal(rows[0].contact_check, undefined);
});

test('a non-2xx response and a non-Telegram final URL are unverified', async () => {
  const url = 'https://t.me/devjobs';
  const throttled = await checkChannel(url, {
    getPage: async () => page('', url, { httpStatus: 429 }),
    sleep: noSleep,
  });
  assert.equal(throttled.status, 'UNVERIFIED');
  assert.equal(throttled.reason, 'http 429');

  const redirected = await checkChannel(url, {
    getPage: async () => page(await html('telegram-org.html'), 'https://telegram.org/'),
    sleep: noSleep,
  });
  assert.equal(redirected.status, 'UNVERIFIED');
  assert.equal(redirected.reason, 'unexpected page');

  const viewOffsite = await checkChannel(url, {
    getPage: async () => page(await html('view.html'), 'https://telegram.org/'),
    sleep: noSleep,
  });
  assert.equal(viewOffsite.status, 'UNVERIFIED');
  assert.equal(viewOffsite.reason, 'unexpected page');

  const contactUrl = 'https://t.me/zzqqxx_nonexistent';
  const previewOffsite = await checkChannel(contactUrl, {
    getPage: getPageFrom({
      [contactUrl]: page(await html('contact.html'), contactUrl),
      'https://t.me/s/zzqqxx_nonexistent': page(
        await html('preview.html'),
        'https://telegram.org/',
      ),
    }),
    sleep: noSleep,
  });
  assert.equal(previewOffsite.status, 'UNVERIFIED');
  assert.equal(previewOffsite.reason, 'unverified-contact');
});

test('retries inside the first pass turn Contact into OK', async () => {
  const url = 'https://t.me/devjobs';
  const contact = page(await html('contact.html'), url);
  const view = page(await html('view.html'), url);
  const calls = [];
  const next = sequence(contact, contact, view);
  const row = await checkChannel(url, {
    getPage: async (requested) => {
      calls.push(requested);
      return next();
    },
    sleep: noSleep,
    retryCount: 4,
  });
  assert.equal(row.status, 'OK');
  assert.equal(row.reason, 'public');
  assert.equal(calls.length, 3);
  assert.equal(row.contact_check, undefined);
});

test('invites and folders keep their current rules', async () => {
  const invite = page(await html('invite.html'), 'https://t.me/+abc');
  const row = await checkChannel('https://t.me/+abc', {
    getPage: getPageFrom({ 'https://t.me/+abc': invite }),
    sleep: noSleep,
  });
  assert.equal(row.status, 'BROKEN');
  assert.equal(row.reason, 'invalid/expired invite link');

  const folder = page(await html('folder.html'), 'https://t.me/addlist/abc');
  const folderRow = await checkChannel('https://t.me/addlist/abc', {
    getPage: getPageFrom({ 'https://t.me/addlist/abc': folder }),
    sleep: noSleep,
  });
  assert.equal(folderRow.status, 'OK');
  assert.equal(folderRow.reason, 'folder');
});

test('summarize counts statuses and rechecks', () => {
  const rows = [
    { url: 'a', status: 'OK', reason: 'public' },
    {
      url: 'b',
      status: 'BROKEN',
      reason: 'username does not exist',
      recheck: { status: 'BROKEN', reason: 'username does not exist' },
    },
    {
      url: 'c',
      status: 'UNVERIFIED',
      reason: 'unverified-contact',
      recheck: { status: 'UNVERIFIED', reason: 'unverified-contact' },
    },
  ];
  assert.deepEqual(summarize(rows), {
    total: 3,
    ok: 1,
    broken: 1,
    unverified: 1,
    rechecked: 2,
    recheckedOk: 0,
    recheckedBroken: 1,
    recheckedUnverified: 1,
  });
});

test('parseCliOptions applies defaults and rejects a --url run without --out', () => {
  assert.deepEqual(parseCliOptions([]), {
    out: null,
    limit: 0,
    concurrency: 1,
    delay: 800,
    url: null,
  });

  const one = parseCliOptions(['--url', 'https://t.me/devjobs']);
  assert.equal(one.url, 'https://t.me/devjobs');
  assert.equal(one.out, null);
  assert.equal(
    validateCliOptions(one),
    '--url требует --out <tmp>: иначе общий evidence/channels_check.json перезапишется одной строкой',
  );
  assert.equal(validateCliOptions({ ...one, out: '.cache/check-one.json' }), null);
});
