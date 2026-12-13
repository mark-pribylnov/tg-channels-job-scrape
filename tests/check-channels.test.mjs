import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  readPage,
  classifyKind,
  classifyProfile,
  previewUrl,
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
