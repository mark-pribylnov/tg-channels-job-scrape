import test from 'node:test';
import assert from 'node:assert/strict';
import { collectTelegramLinks, extractMentionedLinks, mergePages } from '../scripts/telegram-links.mjs';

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
