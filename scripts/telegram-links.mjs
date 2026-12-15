const TME_DIRECT = /^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\//i;
const TME_ANY = /https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/[^\s"'<>]+/i;
const TME_SHARE = /^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/share(?:[/?#]|$)/i;
const TME_BARE = /^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/?$/i;
const TGSTAT_CHANNEL =
  /^https?:\/\/(?:www\.)?tgstat\.(?:ru|com)\/(?:[a-z]{2}\/)?channel\/@([A-Za-z0-9_]+)(?:[/?#].*)?$/i;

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
  const tgstat = decoded.match(TGSTAT_CHANNEL);
  if (tgstat) return `https://t.me/${tgstat[1]}`;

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

function cloneSources(entry) {
  const out = {};
  if (!entry || !entry.sources || typeof entry.sources !== 'object' || Array.isArray(entry.sources)) return out;
  for (const [url, list] of Object.entries(entry.sources)) {
    if (Array.isArray(list)) out[url] = [...new Set(list.map(String))];
  }
  return out;
}

function isRoleGroup(entry) {
  return entry && typeof entry.role === 'string' && Array.isArray(entry.channels);
}

function mergeRolePages(entries, pages, denylist = new Set(), empty = 0) {
  const out = entries.map((entry) => ({
    ...entry,
    channels: Array.isArray(entry.channels) ? [...entry.channels] : [],
    sources: cloneSources(entry),
  }));
  for (const entry of out) {
    entry.channels = entry.channels.filter((url) => !denylist.has(dedupeKey(String(url))));
    for (const url of Object.keys(entry.sources)) {
      if (denylist.has(dedupeKey(url))) delete entry.sources[url];
    }
  }
  const originals = out.map((entry) => cloneSources(entry));

  const index = new Map();
  for (const entry of out) {
    for (const url of entry.channels) {
      const key = dedupeKey(url);
      if (!index.has(key)) index.set(key, { entry, url });
    }
  }

  let unclassified = null;
  const unclassifiedGroup = () => {
    if (!unclassified) {
      unclassified = { role: 'unclassified', label: 'Unclassified / New', channels: [], sources: {} };
      out.push(unclassified);
      originals.push({});
    }
    return unclassified;
  };

  const scannedSources = new Set(pages.map((page) => page.source));
  const foundSources = new Map();
  let appended = 0;
  let skipped = 0;

  for (const page of pages) {
    for (const channel of page.channels) {
      const url = String(channel);
      const key = dedupeKey(url);
      if (denylist.has(key)) {
        skipped += 1;
        continue;
      }
      let found = index.get(key);
      if (!found) {
        const group = unclassifiedGroup();
        group.channels.push(url);
        found = { entry: group, url };
        index.set(key, found);
        appended += 1;
      }
      const set = foundSources.get(key) || new Set();
      set.add(page.source);
      foundSources.set(key, set);
    }
  }

  let updated = 0;
  let removed = 0;
  for (let i = 0; i < out.length; i += 1) {
    const entry = out[i];
    if (entry.role === 'dead') continue;
    const original = originals[i] || {};
    const kept = [];
    for (const url of entry.channels) {
      const key = dedupeKey(url);
      const old = original[url] || [];
      const desired = old.filter((source) => !scannedSources.has(source));
      for (const source of foundSources.get(key) || []) {
        if (!desired.includes(source)) desired.push(source);
      }
      if (JSON.stringify(desired) !== JSON.stringify(old)) updated += 1;
      if (desired.length) {
        entry.sources[url] = desired;
        kept.push(url);
      } else if (old.length) {
        delete entry.sources[url];
        removed += 1;
      } else {
        // No provenance recorded: keep the channel instead of deleting it by accident.
        kept.push(url);
      }
    }
    entry.channels = kept;
  }

  return { entries: out, filled: 0, appended, updated, removed, skipped, empty, mode: 'roles' };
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

/**
 * CSS selector for the anchors worth reading on a source page.
 *
 * tgstat catalogue pages also link to the site's own bots and channels in the
 * footer; those are `t.me` links, so the generic selector would import them.
 * On a canonical tgstat page only channel cards (`/channel/@handle`) are data.
 */
export function anchorSelector(source) {
  if (isCanonicalTgstat(source)) return 'a[href*="/channel/"]';
  return 'a[href*="t.me"], a[href*="telegram.me"], a[href*="telegram.dog"]';
}

/**
 * Whether bare `t.me/<name>` text on the page is data. On a canonical tgstat page the
 * body text also contains the footer's own bot handles and card blurbs; scanning it
 * would reintroduce the links that `anchorSelector` deliberately excludes.
 */
export function allowTextMentions(source) {
  return !isCanonicalTgstat(source);
}

/**
 * Find bare `@handle` mentions in visible page text. Bots and explicitly ignored
 * handles are skipped: list pages often mention their own site channel or a posting bot.
 */
export function extractMentionedHandles(text, { ignore = [] } = {}) {
  const ignored = new Set(
    ignore.map((value) => String(value).replace(/^@/, '').toLowerCase()),
  );
  const seen = new Set();
  const links = [];
  const pattern = /(^|[^A-Za-z0-9_/])@([A-Za-z][A-Za-z0-9_]{3,31})\b/g;
  for (const match of String(text ?? '').matchAll(pattern)) {
    const handle = match[2];
    if (/bot$/i.test(handle) || ignored.has(handle.toLowerCase())) continue;
    const url = `https://t.me/${handle}`;
    const key = dedupeKey(url);
    if (seen.has(key)) continue;
    seen.add(key);
    links.push(url);
  }
  return links;
}

function isCanonicalTgstat(source) {
  let host = '';
  try {
    host = new URL(String(source)).hostname;
  } catch {
    // Not a valid URL: treat it like a normal page and let the normalizer decide.
    return false;
  }
  return /^(?:www\.)?tgstat\.(?:ru|com)$/i.test(host);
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
 *
 * When the list is role-grouped (`{role, label, channels, sources}`), keep the
 * roles and update each channel's `sources` array instead. New channels that
 * cannot be matched to an existing role go into an "unclassified" group.
 */
export function mergePages(entries, pages, options = {}) {
  const denylist = new Set((options.denylist || []).map((url) => dedupeKey(String(url))));
  // A page with no links is a failed harvest (anti-bot page, layout change), not proof
  // that the source became empty. Ignoring it keeps its channels and their provenance.
  const usablePages = pages.filter((page) => Array.isArray(page.channels) && page.channels.length > 0);
  const empty = pages.length - usablePages.length;
  if (entries.some(isRoleGroup)) return mergeRolePages(entries, usablePages, denylist, empty);
  const out = entries.map((entry) => ({
    ...entry,
    channels: Array.isArray(entry.channels)
      ? entry.channels.filter((url) => !denylist.has(dedupeKey(String(url))))
      : [],
  }));
  const usedPlaceholders = new Set();
  let filled = 0;
  let appended = 0;
  let updated = 0;
  let skipped = 0;

  for (const page of usablePages) {
    const channels = (page.channels || []).map(String).filter((url) => {
      const blocked = denylist.has(dedupeKey(url));
      if (blocked) skipped += 1;
      return !blocked;
    });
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

  return { entries: out, filled, appended, updated, skipped, empty };
}
