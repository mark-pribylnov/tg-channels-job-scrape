import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseChannelMeta, saveChannelMeta, scrapeChannel } from '../start.mjs';

const fixture = await readFile(new URL('./fixtures/preview-bio-no-pin.html', import.meta.url), 'utf8');

test('parseChannelMeta reads the bio and og:title', () => {
  const meta = parseChannelMeta(fixture);
  assert.equal(meta.title, 'Хабр Карьера');
  assert.match(meta.description, /h\.careers/);
  assert.match(meta.description, /@habrcareer_bot/);
});

test('the public preview has a bio but no pinned marker', () => {
  assert.ok(parseChannelMeta(fixture).description.length > 0);
  assert.doesNotMatch(fixture, /pinned|is_pinned/);
});

test('scrapeChannel returns the channel description', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'scrape-bio-'));
  const result = await scrapeChannel(
    { channel: 'habr_career', limit: 1, all: false, window: null, outDir, delay: 0, fresh: true },
    { fetchPage: async () => fixture },
  );
  assert.match(result.description, /h\.careers/);
  assert.equal(result.posts.length, 1);
});

test('saveChannelMeta merges and keeps an earlier description', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'channel-meta-'));
  await saveChannelMeta(dir, 'a', { title: 'A', description: 'bio a' });
  await saveChannelMeta(dir, 'b', { title: 'B', description: 'bio b' });
  await saveChannelMeta(dir, 'a', { title: 'A', description: '' });
  const saved = JSON.parse(await readFile(join(dir, '.cache', 'channels.json'), 'utf8'));
  assert.deepEqual(Object.keys(saved).sort(), ['https://t.me/a', 'https://t.me/b']);
  assert.equal(saved['https://t.me/a'].description, 'bio a');
});
