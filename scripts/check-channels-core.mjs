// Page parser and profile rules for scripts/check-channels.mjs.
// Pure functions only: no network, no filesystem and no process state.

export const STATUS = Object.freeze({
  OK: 'OK',
  BROKEN: 'BROKEN',
  UNVERIFIED: 'UNVERIFIED',
});

const un = (s) =>
  (s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#33;/g, '!')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

const match = (html, re) => un((html.match(re) || [])[1] || '');

const TITLE_TAG = /<title>([\s\S]*?)<\/title>/;
const OG_TITLE = /<meta property="og:title" content="([^"]*)"/;
const OG_DESCRIPTION = /<meta property="og:description" content="([^"]*)"/;
const PAGE_EXTRA = /<div class="tgme_page_extra">([\s\S]*?)<\/div>/;
const ACTION = /<a[^>]*class="tgme_action_button[^"]*"[^>]*>([\s\S]*?)<\/a>/;
const PAGE_TITLE = /<div class="tgme_page_title"[^>]*>([\s\S]*?)<\/div>/;

// Reads the markers that Telegram's public pages expose. A Contact page is
// indistinguishable from a View page in the markup, so isContact is a
// hypothesis that the caller confirms against the public preview.
export function readPage(html) {
  const titleTag = match(html, TITLE_TAG);
  const ogTitle = match(html, OG_TITLE);
  const description = match(html, OG_DESCRIPTION);
  const pageTitle = match(html, PAGE_TITLE);
  const extra = match(html, PAGE_EXTRA);
  const action = match(html, ACTION);
  const title = ogTitle || pageTitle || titleTag;
  return {
    title,
    titleTag,
    ogTitle,
    description,
    pageTitle,
    extra,
    action,
    hasCount: /\d[\d\s]*\s*(subscriber|member|online)/i.test(extra),
    isView: /^Telegram: View @/i.test(titleTag),
    isContact: /^Telegram: Contact @/i.test(titleTag) || /^Telegram: Contact @/i.test(ogTitle),
    isPreview: /tgme_channel_info/.test(html) || /– Telegram\s*$/i.test(titleTag),
  };
}

export function classifyKind(url) {
  if (/\/\+|\/joinchat\//.test(url)) return 'invite';
  if (/\/addlist\//.test(url)) return 'folder';
  return 'public';
}

// The public feed of a profile, or null for invite and folder links.
export function previewUrl(url) {
  if (classifyKind(url) !== 'public') return null;
  let handle = '';
  try {
    handle = new URL(url).pathname.split('/').filter(Boolean)[0] || '';
  } catch {
    return null;
  }
  return handle ? `https://t.me/s/${handle}` : null;
}

// Returns a verdict for a page that already proves the link is alive or dead,
// or null when the page is a public Contact page that needs confirmation.
export function classifyProfile(url, page) {
  const kind = classifyKind(url);
  if (kind === 'folder') {
    return { status: STATUS.OK, reason: 'folder' };
  }
  if (kind === 'invite') {
    const genericInvite =
      /^Join group chat on Telegram$/i.test(page.title) ||
      /^Telegram: Join Group Chat$/i.test(page.titleTag);
    if (genericInvite && !page.hasCount) {
      return { status: STATUS.BROKEN, reason: 'invalid/expired invite link' };
    }
    return { status: STATUS.OK, reason: 'private invite' };
  }
  if (page.isView) {
    return { status: STATUS.OK, reason: page.hasCount ? 'public' : 'public (preview-limited)' };
  }
  if (page.isContact) {
    return null;
  }
  return { status: STATUS.UNVERIFIED, reason: 'unexpected page' };
}
