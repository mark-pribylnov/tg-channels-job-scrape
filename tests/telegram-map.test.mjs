import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mapMessages, mediaKinds, reactionSummary } from '../scripts/telegram-map.mjs';

const fixture = JSON.parse(
  readFileSync(fileURLToPath(new URL('./fixtures/telegram-messages.json', import.meta.url)), 'utf8'),
);

test('maps a plain text message without views', () => {
  const [post] = mapMessages([{ id: 7, date: 1765000000, message: 'Ищем QA' }], { channelId: 42 });
  assert.deepEqual(post, {
    id: 7, iso: new Date(1765000000 * 1000).toISOString(), text: 'Ищем QA',
    views: '', reactions: [], media: [], links: [],
  });
});

test('service messages never become posts', () => {
  assert.deepEqual(mapMessages([
    { id: 1, date: 1765000000, message: '', action: { className: 'MessageActionChatEditTitle' } },
    { id: 2, date: 1765000001, message: 'Вакансия' },
  ], { channelId: 42 }).map((p) => p.id), [2]);
});

test('links come from entities and from bare text, deduped', () => {
  const [post] = mapMessages([{
    id: 3, date: 1765000000, message: 'Отклик https://hh.ru/vacancy/1',
    entities: [{ className: 'MessageEntityTextUrl', url: 'https://forms.gle/x' }],
  }], { channelId: 42 });
  assert.deepEqual(post.links, ['https://forms.gle/x', 'https://hh.ru/vacancy/1']);
});

test('the recorded fixture maps to preview-shaped posts', () => {
  const posts = mapMessages(fixture, { channelId: 42 });
  assert.deepEqual(posts.map((p) => p.id), [1, 2, 3, 4, 6, 7]);
  assert.deepEqual(posts.find((p) => p.id === 2).media, ['photo']);
  assert.deepEqual(posts.find((p) => p.id === 3).media, ['poll']);
  assert.equal(posts.find((p) => p.id === 2).views, '120');
  assert.equal(posts.find((p) => p.id === 4).views, '7');
  assert.deepEqual(posts.find((p) => p.id === 7).reactions, [{ emoji: '🔥', count: '5' }]);
});

test('media kinds match the preview vocabulary', () => {
  const doc = (attributes) => ({
    className: 'MessageMediaDocument',
    document: { className: 'Document', attributes },
  });
  const kinds = (media) => mediaKinds({ media });
  assert.deepEqual(kinds({ className: 'MessageMediaPhoto' }), ['photo']);
  assert.deepEqual(kinds(doc([{ className: 'DocumentAttributeAudio', voice: true }])), ['voice']);
  assert.deepEqual(kinds(doc([{ className: 'DocumentAttributeAudio' }])), ['audio']);
  assert.deepEqual(kinds(doc([{ className: 'DocumentAttributeSticker' }])), ['sticker']);
  assert.deepEqual(kinds(doc([{ className: 'DocumentAttributeVideo', roundMessage: true }])), ['video']);
  assert.deepEqual(kinds(doc([{ className: 'DocumentAttributeVideo' }])), ['video']);
  assert.deepEqual(kinds(doc([{ className: 'DocumentAttributeFilename' }])), ['document']);
  assert.deepEqual(kinds({ className: 'MessageMediaGeo' }), ['location']);
  assert.deepEqual(kinds({ className: 'MessageMediaGeoLive' }), ['location']);
  assert.deepEqual(kinds({ className: 'MessageMediaWebPage' }), []);
  assert.deepEqual(kinds(undefined), []);
});

test('reaction groups with the same emoji are summed', () => {
  const summary = reactionSummary({
    reactions: {
      results: [
        { reaction: { emoticon: '❤' }, count: 2 },
        { reaction: { emoticon: '❤' }, count: 4 },
        { reaction: { documentId: 555 }, count: 1 },
      ],
    },
  });
  assert.deepEqual(summary, [{ emoji: '❤', count: '6' }, { emoji: '555', count: '1' }]);
  assert.deepEqual(reactionSummary({}), []);
});
