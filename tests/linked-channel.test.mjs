import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  LINKED_CACHE_PATH,
  ROLE_SLUGS,
  extractLinkedChannel,
  parseChannelPreview,
  guessRole,
  fetchChannelPreview,
  defaultPreviewFetch,
} from '../scripts/services-linked-channel.mjs';

const FIXTURE_HTML = await readFile(new URL('./fixtures/channel-preview.html', import.meta.url), 'utf8');
const NOW = new Date('2026-12-14T00:00:00Z');

test('LINKED_CACHE_PATH and ROLE_SLUGS mirror channels.json in file order', async () => {
  assert.equal(LINKED_CACHE_PATH, '.cache/services-linked-channels.json');
  const channels = JSON.parse(await readFile(new URL('../channels.json', import.meta.url), 'utf8'));
  assert.deepEqual(ROLE_SLUGS, channels.map((group) => group.role));
  assert.equal(ROLE_SLUGS.length, 24);
});

test('extractLinkedChannel takes the first non-bot, non-own channel handle', () => {
  assert.equal(extractLinkedChannel({
    name: '@gamedevHR_bot', what: 'Помогаем с работой в @gamedevjob и https://t.me/gamedevjob/123',
    sources: [{ snippet: 'смотри @FastCodeIM_Bot' }],
  }), 'gamedevjob');
  assert.equal(extractLinkedChannel({ name: '@FastCodeIM_Bot', what: '', sources: [] }), '');
  assert.equal(extractLinkedChannel({ name: 'x', what: 't.me/some_ch?utm=1', sources: [] }), 'some_ch');
});

test('extractLinkedChannel also reads a channel link from the bot reply', () => {
  assert.equal(extractLinkedChannel({
    name: '@posting_bot', what: 'Помогаю разместить резюме',
    sources: [{ snippet: 'найден в канале' }],
    botCheck: { reply: 'Резюме публикуется в @job_channel' },
  }), 'job_channel');
});

test('extractLinkedChannel reads bio snippets, t.me and telegram.me links, and keeps text order', () => {
  assert.equal(extractLinkedChannel({
    name: 'Board', what: '',
    sources: [{ snippet: 'Подробности в @bio_channel' }],
  }), 'bio_channel');
  assert.equal(extractLinkedChannel({
    name: 'Board', what: 'Канал: https://telegram.me/link_ch/42?x=1',
    sources: [{ snippet: '@bio_channel' }],
  }), 'link_ch');
  assert.equal(extractLinkedChannel({
    name: 'Board @name_channel', what: '@what_channel',
    sources: [{ snippet: '@snippet_channel' }],
  }), 'name_channel');
  assert.equal(extractLinkedChannel({ name: 'Board', what: '', sources: [] }), '');
});

test('extractLinkedChannel skips bot handles, the own handle, and duplicates', () => {
  assert.equal(extractLinkedChannel({
    name: '@Service_Bot', what: 'Бот @AnotherBot и @HELPBOT, канал @real_channel',
    sources: [],
  }), 'real_channel');
  assert.equal(extractLinkedChannel({
    name: 'Service', url: 'https://t.me/own_channel',
    what: '@own_channel, затем @other_channel', sources: [],
  }), 'other_channel');
  assert.equal(extractLinkedChannel({
    name: 'Service @OWN_Bot', url: 'https://t.me/OWN_Bot',
    what: '@own_bot @some_channel', sources: [],
  }), 'some_channel');
  assert.equal(extractLinkedChannel({
    name: 'Service', what: '@dup_channel и снова @dup_channel, потом @next_channel',
    sources: [],
  }), 'dup_channel');
  assert.equal(extractLinkedChannel({
    name: '@channel_bot', what: 't.me/Other_Bot?start=1', sources: [],
  }), '');
});

test('extractLinkedChannel rejects telegram invite links and reserved paths', () => {
  assert.equal(extractLinkedChannel({
    name: 'x', what: 'Чат: https://t.me/joinchat/AbCdEf123', sources: [],
  }), '');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 'https://t.me/joinchat/123456?x=1', sources: [],
  }), '');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 'https://telegram.me/joinchat/AbCdEf', sources: [],
  }), '');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 't.me/joinchat/AbCd и канал @real_channel', sources: [],
  }), 'real_channel');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 't.me/proxy?server=x', sources: [],
  }), '');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 't.me/chan_one/extra_path', sources: [],
  }), '');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 't.me/chan_one/', sources: [],
  }), '');
  // Valid link forms still work.
  assert.equal(extractLinkedChannel({
    name: 'x', what: 't.me/chan_one', sources: [],
  }), 'chan_one');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 'https://t.me/chan_one/123', sources: [],
  }), 'chan_one');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 't.me/chan_one?x=1', sources: [],
  }), 'chan_one');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 'https://t.me/s/chan_one', sources: [],
  }), 'chan_one');
  assert.equal(extractLinkedChannel({
    name: 'x', what: 'https://www.t.me/chan_one', sources: [],
  }), 'chan_one');
});

test('extractLinkedChannel ignores contact and admin mentions unless the phrase names a channel', () => {
  // Real bios that made a confirmed service come back to the human queue.
  assert.equal(extractLinkedChannel({
    name: '@GetClient_TG_bot', url: 'https://t.me/GetClient_TG_bot', what: '',
    sources: [{ snippet: '• Бот с вакансиями - @GetClient_TG_bot • Разместить резюме - @MPdesigns_bot • Админ - @Art_66699…' }],
  }), '');
  assert.equal(extractLinkedChannel({
    name: 'rabota-v-ii.ru', url: 'https://rabota-v-ii.ru', what: 'Сайт вакансий и резюме',
    sources: [{ snippet: '📩 По вопросам размещения вакансий и резюме: @Work_in_ai 🌍 Наш сайт: https://rabota-v-ii.ru' }],
  }), '');
  assert.equal(extractLinkedChannel({
    name: 'Young Junior', url: 'https://youngjunior.ru/', what: 'Стажировки',
    sources: [{ snippet: 'По вопросам рекламы/размещения вакансий @ads_young https://rkn.link/pst' }],
  }), '');

  // A contact mention is skipped, the next real channel still wins.
  assert.equal(extractLinkedChannel({
    name: 'Board', what: '• Поддержка: @help_desk_ch • Канал сервиса - @real_channel', sources: [],
  }), 'real_channel');
  // A phrase that names a channel is not treated as a contact mention.
  assert.equal(extractLinkedChannel({
    name: 'Board', what: 'Вакансии публикуются в канале @job_channel, пишите админу @other_handle', sources: [],
  }), 'job_channel');
  // The channel word after the handle still counts: "в @Designs_job и других каналах".
  assert.equal(extractLinkedChannel({
    name: '@MPdesigns_bot', url: 'https://t.me/MPdesigns_bot',
    what: 'Размещает резюме и вакансии в @Designs_job и других каналах по дизайну и фрилансу.',
    sources: [{ snippet: '• Разместить резюме - @MPdesigns_bot • Админ - @Art_66699…' }],
  }), 'designs_job');
  // A mention of ads later in the same long bio does not hide the real channel.
  assert.equal(extractLinkedChannel({
    name: '@RD_vacbot', url: 'https://t.me/RD_vacbot',
    sources: [{ snippet: 'Входим в сеть @rabotodrom Разместить вакансию @RD_vacbot рекламу: @RD_adsbot Реклама через биржу: https://telega.in/c/textodromo' }],
  }), 'rabotodrom');
  // Semicolon, comma and punctuation separate phrases too.
  assert.equal(extractLinkedChannel({
    name: 'Board', what: 'Связь: @contact_ch; @real_channel', sources: [],
  }), 'real_channel');
});

test('extractLinkedChannel requires a boundary before the t.me host', () => {
  assert.equal(extractLinkedChannel({ name: 'x', what: 'https://start.me/board123', sources: [] }), '');
  assert.equal(extractLinkedChannel({ name: 'x', what: 'https://contact.me/board123', sources: [] }), '');
  assert.equal(extractLinkedChannel({ name: 'x', what: 'https://www.t.me/chan', sources: [] }), 'chan');
});

test('one-hop limit: a handle inside the linked channel preview is never followed', async () => {
  const seen = [];
  const fetchText = async (handle) => {
    seen.push(handle);
    return { status: 200, html: FIXTURE_HTML };
  };
  const service = {
    name: '@service_bot', what: 'Канал сервиса: @gamedevjob',
    sources: [{ snippet: '@inside_preview' }],
  };
  assert.equal(extractLinkedChannel(service), 'gamedevjob');
  const preview = await fetchChannelPreview('gamedevjob', fetchText, NOW);
  assert.equal(preview.ok, true);
  assert.deepEqual(seen, ['gamedevjob']);
  assert.equal('linkedChannel' in preview, false);
});

test('parseChannelPreview reads title, description, last date and 30-day cadence', () => {
  const p = parseChannelPreview(FIXTURE_HTML, NOW);
  assert.equal(p.title, 'GameDev Jobs');
  assert.equal(p.description, 'Вакансии для разработчиков игр');
  assert.equal(p.lastPostAt, '2026-12-10');
  assert.equal(p.postsPerMonth, 2);
  assert.equal(p.notFound, false);
  assert.deepEqual(parseChannelPreview('<html></html>', NOW),
    { title: '', description: '', lastPostAt: '', postsPerMonth: 0, notFound: false });
});

test('parseChannelPreview accepts the reference date as an optional third argument too', () => {
  const p = parseChannelPreview(FIXTURE_HTML, undefined, NOW);
  assert.equal(p.lastPostAt, '2026-12-10');
  assert.equal(p.postsPerMonth, 2);
});

test('parseChannelPreview counts cadence at the 30-day boundary; old and future dates are excluded from cadence but a future date still sets lastPostAt', () => {
  const html = `
    <meta property="og:title" content="Boundary">
    <div class="tgme_channel_info"></div>
    <div class="tgme_widget_message_date"><time datetime="2026-11-14T00:00:00Z">x</time></div>
    <div class="tgme_widget_message_date"><time datetime="2026-11-13T23:59:59Z">x</time></div>
    <div class="tgme_widget_message_date"><time datetime="2026-12-14T00:00:00Z">x</time></div>
    <div class="tgme_widget_message_date"><time datetime="2026-12-20T00:00:00Z">x</time></div>`;
  const p = parseChannelPreview(html, NOW);
  assert.equal(p.postsPerMonth, 2);
  assert.equal(p.lastPostAt, '2026-12-20');
});

test('parseChannelPreview handles notFound, missing dates and malformed dates without throwing', () => {
  const notFound = parseChannelPreview(
    '<div class="tgme_page_title">Channel not found</div><meta property="og:title" content="Telegram: Contact @gone">',
    NOW,
  );
  assert.deepEqual(notFound, {
    title: 'Telegram: Contact @gone', description: '', lastPostAt: '', postsPerMonth: 0, notFound: true,
  });

  const noDates = parseChannelPreview(`
    <meta property="og:title" content="No &amp; Dates">
    <div class="tgme_channel_info">
      <div class="tgme_channel_info_description"><b>Описание</b> &quot;канала&quot;</div>
    </div>
    <div class="tgme_widget_message"><div class="tgme_widget_message_text">Без даты</div></div>`, NOW);
  assert.deepEqual(noDates, {
    title: 'No & Dates', description: 'Описание "канала"', lastPostAt: '', postsPerMonth: 0, notFound: false,
  });

  const malformed = parseChannelPreview(`
    <meta property="og:title" content="Malformed">
    <div class="tgme_channel_info"></div>
    <div class="tgme_widget_message_date"><time datetime="not-a-date">?</time></div>
    <div class="tgme_widget_message_date"><time datetime="">?</time></div>`, NOW);
  assert.equal(malformed.lastPostAt, '');
  assert.equal(malformed.postsPerMonth, 0);
  assert.equal(malformed.notFound, false);
});

test('guessRole covers the four named examples and stays empty when ambiguous', () => {
  assert.equal(guessRole('@gamedevHR_bot вакансии unity gamedevjob'), 'gamedev');
  assert.equal(guessRole('embedded stm32 микроконтроллеры'), 'embedded');
  assert.equal(guessRole('дизайнер figma ux/ui'), 'design');
  assert.equal(guessRole('1c битрикс разработчик'), 'onec-bitrix');
  assert.equal(guessRole('разная работа'), '');
  assert.equal(guessRole(''), '');
  assert.equal(guessRole(undefined), '');
});

test('guessRole rules are ordered, word-aware and only return known role slugs', () => {
  assert.equal(guessRole('Нейросети и ML для данных'), 'data-ai');
  assert.equal(guessRole('Frontend React разработчик'), 'frontend');
  assert.equal(guessRole('Backend Python'), 'backend');
  assert.equal(guessRole('iOS мобильная разработка'), 'mobile');
  assert.equal(guessRole('QA автотесты'), 'qa');
  assert.equal(guessRole('DevOps kubernetes'), 'devops');
  assert.equal(guessRole('Информационная безопасность'), 'security');
  assert.equal(guessRole('HR рекрутинг'), 'hr');
  assert.equal(guessRole('Маркетинг и SMM'), 'marketing');
  assert.equal(guessRole('Product manager'), 'product');
  assert.equal(guessRole('Project manager'), 'project');
  assert.equal(guessRole('Junior стажёр'), 'junior');
  assert.equal(guessRole('Relocation в Европу'), 'relocation');
  // 'hr' must not fire inside a word like 'build', 'qa' inside 'qalab', 'ai' inside 'email'.
  assert.equal(guessRole('email рассылка'), '');
  assert.equal(guessRole('build tools'), '');
  // Earlier rules win over later ones.
  assert.equal(guessRole('HR в геймдеве'), 'gamedev');

  const probes = [
    'gamedev', 'embedded', 'design', 'onec-bitrix', 'data-ai', 'frontend', 'backend',
    'mobile', 'qa', 'devops', 'security', 'hr', 'marketing', 'product', 'project',
    'junior', 'relocation',
  ];
  for (const sample of probes) {
    assert.ok(ROLE_SLUGS.includes(guessRole(sample)), sample);
  }
});

test('fetchChannelPreview uses injected fetch, caches, and records failures', async () => {
  let calls = 0;
  const fetchText = async () => { calls++; return { status: 200, html: FIXTURE_HTML }; };
  const a = await fetchChannelPreview('gamedevjob', fetchText, NOW);
  assert.equal(a.ok, true);
  assert.equal(a.title, 'GameDev Jobs');
  assert.equal(a.description, 'Вакансии для разработчиков игр');
  assert.equal(a.lastPostAt, '2026-12-10');
  assert.equal(a.postsPerMonth, 2);
  assert.equal(a.fetchedAt, '2026-12-14');
  const b = await fetchChannelPreview('gamedevjob', fetchText, NOW, a);
  assert.equal(calls, 1);
  assert.deepEqual(b, a);
  const bad = await fetchChannelPreview('gone_ch', async () => { throw new Error('offline'); });
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /offline/);
  assert.match(bad.fetchedAt, /^\d{4}-\d{2}-\d{2}$/);
});

test('fetchChannelPreview accepts a Preview-returning fetcher and handles HTTP and notFound failures', async () => {
  const previewFetch = async () => ({
    ok: true, title: 'GameDev', description: 'games', lastPostAt: '2026-12-01', postsPerMonth: 3,
  });
  const p = await fetchChannelPreview('gamedevjob', previewFetch, NOW);
  assert.deepEqual(p, {
    ok: true, title: 'GameDev', description: 'games', lastPostAt: '2026-12-01',
    postsPerMonth: 3, fetchedAt: '2026-12-14',
  });

  const failedPreview = await fetchChannelPreview('gamedevjob', async () => ({ ok: false, reason: 'offline' }), NOW);
  assert.equal(failedPreview.ok, false);
  assert.match(failedPreview.reason, /offline/);
  assert.equal(failedPreview.fetchedAt, '2026-12-14');

  const http = await fetchChannelPreview('gone_ch', async () => ({ status: 404, html: '' }), NOW);
  assert.equal(http.ok, false);
  assert.match(http.reason, /404/);

  const notFoundHtml = '<div class="tgme_page_title">Telegram: Contact @gone_ch</div>';
  const notFound = await fetchChannelPreview('gone_ch', async () => ({ status: 200, html: notFoundHtml }), NOW);
  assert.equal(notFound.ok, false);
  assert.match(notFound.reason, /не найден/i);

  const syncThrow = await fetchChannelPreview('gone_ch', () => { throw new Error('sync boom'); }, NOW);
  assert.equal(syncThrow.ok, false);
  assert.match(syncThrow.reason, /sync boom/);
});

test('fetchChannelPreview reuses a cached preview younger than 30 days and refreshes an older one', async () => {
  const cachedFailed = { ok: false, reason: 'old failure', fetchedAt: '2026-12-01' };
  let calls = 0;
  const cached = await fetchChannelPreview('chan', async () => { calls++; return { status: 200, html: FIXTURE_HTML }; },
    NOW, cachedFailed);
  assert.equal(calls, 0);
  assert.deepEqual(cached, cachedFailed);

  const old = { ok: true, title: 'Old', description: '', lastPostAt: '2026-09-01', postsPerMonth: 1, fetchedAt: '2026-09-01' };
  const refreshed = await fetchChannelPreview('chan', async () => { calls++; return { status: 200, html: FIXTURE_HTML }; },
    NOW, old);
  assert.equal(calls, 1);
  assert.equal(refreshed.ok, true);
  assert.equal(refreshed.title, 'GameDev Jobs');
  assert.equal(refreshed.fetchedAt, '2026-12-14');
});

test('defaultPreviewFetch never throws on network failure and returns a failure Preview', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    throw new Error('network down');
  };
  try {
    const result = await defaultPreviewFetch('gamedevjob');
    assert.deepEqual(calls, ['https://t.me/s/gamedevjob']);
    assert.equal(result.ok, false);
    assert.match(result.reason, /network down/);
    assert.match(result.fetchedAt, /^\d{4}-\d{2}-\d{2}$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
