const TME_DIRECT = /^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\//i;
const TME_ANY = /https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/[^\s"'<>]+/i;
const TME_SHARE = /^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/share(?:[/?#]|$)/i;
const TME_BARE = /^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/?$/i;

function finish(url) {
  let cleaned = url.trim().replace(/[.,;]+$/, '');
  if (cleaned.endsWith('/')) cleaned = cleaned.slice(0, -1);
  if (TME_SHARE.test(cleaned) || TME_BARE.test(cleaned)) return null;
  return cleaned;
}

/**
 * Turn one anchor href into a usable Telegram link, or null.
 * Accepts t.me, telegram.me and telegram.dog, plus redirect wrappers that
 * carry a URL-encoded Telegram URL.
 */
export function normalizeTelegramHref(href) {
  const raw = String(href ?? '').trim();
  if (!raw) return null;
  if (TME_DIRECT.test(raw)) return finish(raw);

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // Not valid percent-encoding; fall through with the raw value.
  }
  const match = (decoded === raw ? raw : decoded).match(TME_ANY);
  return match ? finish(match[0]) : null;
}

function dedupeKey(url) {
  return url
    .replace(/^http:\/\//i, 'https://')
    .replace(/^(https:\/\/)www\./i, '$1')
    .replace(/^https:\/\/(?:telegram\.me|telegram\.dog)\//i, 'https://t.me/')
    .toLowerCase();
}

/**
 * Find bare `t.me/<name>`-style mentions in visible page text. Some pages print
 * channel links as plain text instead of anchors.
 */
export function extractMentionedLinks(text) {
  const pattern = /(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/[A-Za-z0-9_+-]+/gi;
  const links = [];
  for (const match of String(text ?? '').matchAll(pattern)) {
    const value = match[0];
    links.push(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  }
  return links;
}

/** Same result as the browser-console snippet, plus alias/redirect handling and share-button removal. */
export function collectTelegramLinks(hrefs) {
  const seen = new Set();
  const links = [];
  for (const href of hrefs) {
    const url = normalizeTelegramHref(href);
    if (!url) continue;
    const key = dedupeKey(url);
    if (seen.has(key)) continue;
    seen.add(key);
    links.push(url);
  }
  return links;
}

/**
 * Assign scanned pages to PASTEHERE slots in order, append the overflow, and
 * replace the channels of a source that is already present.
 */
export function mergePages(entries, pages) {
  const out = entries.map((entry) => ({
    ...entry,
    channels: Array.isArray(entry.channels) ? [...entry.channels] : [],
  }));
  const usedPlaceholders = new Set();
  let filled = 0;
  let appended = 0;
  let updated = 0;

  for (const page of pages) {
    const channels = [...page.channels];
    const existing = out.findIndex((entry) => entry.source === page.source);
    if (existing !== -1) {
      out[existing].channels = channels;
      updated += 1;
      continue;
    }
    const placeholder = out.findIndex(
      (entry, index) =>
        !usedPlaceholders.has(index) &&
        entry.source === 'PASTEHERE' &&
        (!Array.isArray(entry.channels) || entry.channels.length === 0),
    );
    if (placeholder !== -1) {
      out[placeholder] = { source: page.source, channels };
      usedPlaceholders.add(placeholder);
      filled += 1;
      continue;
    }
    out.push({ source: page.source, channels });
    appended += 1;
  }

  return { entries: out, filled, appended, updated };
}
