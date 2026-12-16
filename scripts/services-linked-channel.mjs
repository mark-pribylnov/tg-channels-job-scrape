// Pure rules for a service's linked channel: one-hop handle extraction,
// preview parsing, 30-day cadence, role guess and a cached preview fetch.
// No live network in tests: fetch and the reference date are injectable.
export const LINKED_CACHE_PATH = '.cache/services-linked-channels.json';
export const CACHE_TTL_DAYS = 30;
const DAY_MS = 86400000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

// Mirrored verbatim from the groups in channels.json, in file order.
export const ROLE_SLUGS = [
  'gamedev', 'qa', 'business-analysis', 'data-ai', 'frontend', 'backend', 'mobile',
  'devops', 'security', 'design', 'product', 'project', 'leadership', 'hr', 'marketing',
  'content', 'web3', 'onec-bitrix', 'embedded', 'junior', 'relocation',
  'career-services', 'general-it', 'other',
];

const isoDate = (date) => new Date(date).toISOString().slice(0, 10);

function un(value) {
  return String(value ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// A t.me/<path> is a channel handle only when the path is a bare handle, a
// /<digits> post link, or /s/<handle>; t.me/<handle>/<non-digit> and Telegram
// service paths (joinchat invites, proxy, share, ...) are not channels.
const RESERVED_TG_PATHS = new Set([
  'joinchat', 'addstickers', 'addemoji', 'addtheme', 'share', 'proxy', 'socks',
  'setlanguage', 'confirmphone', 'login', 'auth', 'invoice', 'giftcode', 'contact',
  'telegram', 'iv',
]);
const HANDLE_RE = /(?<![A-Za-z0-9_])@([A-Za-z][A-Za-z0-9_]{3,31})|(?<![A-Za-z0-9_.-])(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/(?:s\/)?([A-Za-z][A-Za-z0-9_]{3,31})(?![A-Za-z0-9_])(?!\/(?!\d))/gi;

// A handle in a bio is often a contact: admin, support, ads or vacancy
// placement. Such a mention is not the service's channel unless the same
// phrase also names a channel; otherwise the preview always answers
// "канал не найден" and the service keeps coming back to the human queue.
const CONTACT_WORD_RE = /(?:^|[^a-zа-яё])(?:админ|по\s+вопросам|реклам|размещ|сотрудничеств|поддержк|связ|контакт)/i;
const CHANNEL_WORD_RE = /канал/i;
const PHRASE_BREAK_RE = /[\r\n•·|;,]+|[.!?](?=\s|$)/g;

function phraseAround(text, start, end) {
  let phraseStart = 0;
  let phraseEnd = text.length;
  for (const match of text.matchAll(PHRASE_BREAK_RE)) {
    if (match.index + match[0].length <= start) phraseStart = match.index + match[0].length;
    else if (match.index >= end) { phraseEnd = match.index; break; }
  }
  return { before: text.slice(phraseStart, start), whole: text.slice(phraseStart, phraseEnd) };
}

function isContactMention(text, start, end) {
  const { before, whole } = phraseAround(text, start, end);
  return CONTACT_WORD_RE.test(before) && !CHANNEL_WORD_RE.test(whole);
}

function handlesIn(text) {
  const found = [];
  for (const match of String(text ?? '').matchAll(HANDLE_RE)) {
    const handle = (match[1] || match[2] || '').toLowerCase();
    if (!handle) continue;
    if (!match[1] && RESERVED_TG_PATHS.has(handle)) continue;
    found.push(handle);
  }
  return found;
}

function channelHandlesIn(text) {
  const source = String(text ?? '');
  const found = [];
  for (const match of source.matchAll(HANDLE_RE)) {
    const handle = (match[1] || match[2] || '').toLowerCase();
    if (!handle) continue;
    if (!match[1] && RESERVED_TG_PATHS.has(handle)) continue;
    if (isContactMention(source, match.index, match.index + match[0].length)) continue;
    found.push(handle);
  }
  return found;
}

export function extractLinkedChannel(service) {
  const src = service && typeof service === 'object' ? service : {};
  const own = new Set(handlesIn(src.url));
  const parts = [
    src.name,
    src.what ?? src.description,
    ...(Array.isArray(src.sources) ? src.sources.map((s) => s?.snippet) : []),
    src.botCheck?.reply,
  ];
  const seen = new Set();
  for (const part of parts) {
    for (const handle of channelHandlesIn(part)) {
      if (seen.has(handle)) continue;
      seen.add(handle);
      if (/bot$/i.test(handle)) continue;
      if (own.has(handle)) continue;
      return handle;
    }
  }
  return '';
}

export function parseChannelPreview(html, now = new Date(), nowAlt = undefined) {
  const reference = nowAlt instanceof Date ? nowAlt : now instanceof Date ? now : new Date();
  const source = String(html ?? '');
  const ogTitle = source.match(/<meta\b[^>]*\bproperty=["']og:title["'][^>]*\bcontent=["']([^"']*)["']/i)
    ?? source.match(/<meta\b[^>]*\bcontent=["']([^"']*)["'][^>]*\bproperty=["']og:title["']/i);
  const description = source.match(/<div\b[^>]*\bclass=["'][^"']*\btgme_channel_info_description\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);

  const nowMs = reference.getTime();
  const stamps = [];
  for (const block of source.matchAll(/<(div|a)\b[^>]*\bclass=["'][^"']*\btgme_widget_message_date\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/gi)) {
    const time = block[2].match(/<time\b[^>]*\bdatetime=["']([^"']*)["']/i);
    if (!time) continue;
    const ts = Date.parse(time[1]);
    if (Number.isFinite(ts)) stamps.push(ts);
  }

  let lastPostAt = '';
  let newest = -Infinity;
  let postsPerMonth = 0;
  for (const ts of stamps) {
    if (ts > newest) {
      newest = ts;
      lastPostAt = new Date(ts).toISOString().slice(0, 10);
    }
    if (Number.isFinite(nowMs) && nowMs - ts >= 0 && nowMs - ts <= CACHE_TTL_DAYS * DAY_MS) {
      postsPerMonth += 1;
    }
  }

  return {
    title: ogTitle ? un(ogTitle[1]) : '',
    description: description ? un(description[1]) : '',
    lastPostAt,
    postsPerMonth,
    notFound: /tgme_page_title/.test(source) && !/tgme_channel_info/.test(source),
  };
}

// Fixed keyword -> role rules in spec order. First match wins.
const ROLE_RULES = [
  ['gamedev', ['gamedev', 'game dev', 'геймдев', 'игра', 'игры', 'unity', 'unreal']],
  ['embedded', ['embedded', 'встраиваем', 'микроконтролл', 'stm32', 'esp32']],
  ['design', ['design', 'дизайн', 'ux', 'ui', 'figma']],
  ['onec-bitrix', ['1c', '1с', 'битрикс', 'onec', 'bitrix']],
  ['data-ai', ['ml', 'нейросет', 'data scientist', 'ai']],
  ['frontend', ['frontend', 'front-end', 'фронтенд', 'react', 'vue', 'angular', 'javascript', 'typescript', 'верстк', 'html', 'css']],
  ['backend', ['backend', 'back-end', 'бэкенд', 'python', 'java', 'php', 'node.js', 'nodejs', 'django', 'spring', 'sql', 'golang', 'go']],
  ['mobile', ['mobile', 'мобильн', 'ios', 'android', 'flutter', 'kotlin', 'swift', 'react native']],
  ['qa', ['qa', 'тестировщ', 'тестирование', 'автотест', 'sdet', 'tester']],
  ['devops', ['devops', 'dev ops', 'docker', 'kubernetes', 'k8s', 'ci/cd', 'terraform', 'ansible', 'linux']],
  ['security', ['security', 'безопасн', 'пентест', 'pentest', 'инфобез', 'appsec']],
  ['hr', ['hr', 'hrbp', 'рекрут', 'recruit', 'подбор персонала']],
  ['marketing', ['marketing', 'маркетинг', 'smm', 'seo', 'реклам', 'таргет']],
  ['product', ['product', 'продакт']],
  ['project', ['project', 'проект', 'проджект']],
  ['junior', ['junior', 'джун', 'стажер', 'стажёр', 'internship', 'начинающ']],
  ['relocation', ['relocation', 'релокац', 'переезд', 'виза', 'visa']],
];

const WORD_CHAR_RE = /[a-zа-яё0-9]/;
const SHORT_WORD_RE = /^[a-zа-яё0-9]{1,3}$/;

function hasKeyword(text, keyword) {
  const kw = keyword.toLowerCase();
  let from = 0;
  while (true) {
    const idx = text.indexOf(kw, from);
    if (idx === -1) return false;
    from = idx + 1;
    const before = idx > 0 ? text[idx - 1] : '';
    if (before && WORD_CHAR_RE.test(before)) continue;
    const after = text[idx + kw.length] ?? '';
    // Short pure-word keywords must end at a word boundary too: 'ai' must not
    // match 'email', 'ui' must not match 'build', 'hr' must not match inside a name.
    if (SHORT_WORD_RE.test(kw) && after && WORD_CHAR_RE.test(after)) continue;
    return true;
  }
}

export function guessRole(text) {
  if (typeof text !== 'string' || !text) return '';
  const lower = text.toLowerCase();
  for (const [role, keywords] of ROLE_RULES) {
    if (keywords.some((keyword) => hasKeyword(lower, keyword))) return role;
  }
  return '';
}

export async function defaultPreviewFetch(handle) {
  const today = isoDate(new Date());
  try {
    const url = /^https?:\/\//i.test(String(handle)) ? String(handle) : `https://t.me/s/${handle}`;
    const response = await fetch(url, {
      headers: { 'user-agent': UA, 'accept-language': 'ru,en;q=0.8' },
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });
    const html = await response.text();
    if (response.status < 200 || response.status >= 300) {
      return { ok: false, reason: `HTTP ${response.status}`, fetchedAt: today };
    }
    const parsed = parseChannelPreview(html, new Date());
    if (parsed.notFound) {
      return { ok: false, reason: `канал не найден: ${handle}`, fetchedAt: today };
    }
    return {
      ok: true,
      title: parsed.title,
      description: parsed.description,
      lastPostAt: parsed.lastPostAt,
      postsPerMonth: parsed.postsPerMonth,
      fetchedAt: today,
    };
  } catch (error) {
    return { ok: false, reason: String(error?.message || error), fetchedAt: today };
  }
}

function isFreshCache(cached, now) {
  if (!cached || typeof cached !== 'object' || typeof cached.ok !== 'boolean') return false;
  const fetchedMs = Date.parse(cached.fetchedAt);
  const nowMs = new Date(now).getTime();
  if (!Number.isFinite(fetchedMs) || !Number.isFinite(nowMs)) return false;
  return nowMs - fetchedMs < CACHE_TTL_DAYS * DAY_MS;
}

function normalizeFetched(result, handle, now, today) {
  const failure = (reason) => ({ ok: false, reason: String(reason || 'не удалось прочитать канал'), fetchedAt: today });
  if (result == null) return failure('пустой ответ при чтении канала');
  if (typeof result === 'string') {
    const parsed = parseChannelPreview(result, now);
    if (parsed.notFound) return failure(`канал не найден: ${handle}`);
    return {
      ok: true, title: parsed.title, description: parsed.description,
      lastPostAt: parsed.lastPostAt, postsPerMonth: parsed.postsPerMonth, fetchedAt: today,
    };
  }
  if (typeof result !== 'object') return failure('неожиданный ответ при чтении канала');

  if ('ok' in result) {
    if (result.ok !== true) return failure(result.reason);
    if (result.notFound) return failure(`канал не найден: ${handle}`);
    return {
      ok: true,
      title: String(result.title ?? ''),
      description: String(result.description ?? ''),
      lastPostAt: String(result.lastPostAt ?? ''),
      postsPerMonth: Number.isFinite(result.postsPerMonth) ? result.postsPerMonth : 0,
      fetchedAt: today,
    };
  }

  if ('status' in result && (result.status < 200 || result.status >= 300)) {
    return failure(`HTTP ${result.status}`);
  }
  const parsed = parseChannelPreview(result.html ?? '', now);
  if (parsed.notFound) return failure(`канал не найден: ${handle}`);
  return {
    ok: true, title: parsed.title, description: parsed.description,
    lastPostAt: parsed.lastPostAt, postsPerMonth: parsed.postsPerMonth, fetchedAt: today,
  };
}

export async function fetchChannelPreview(handle, fetchText = defaultPreviewFetch, now = new Date(), cached = null) {
  const today = isoDate(now);
  if (isFreshCache(cached, now)) return { ...cached };
  try {
    const result = await fetchText(handle);
    return normalizeFetched(result, handle, now, today);
  } catch (error) {
    return { ok: false, reason: String(error?.message || error), fetchedAt: today };
  }
}
