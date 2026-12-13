// Option parser, page parser, profile rules and orchestration for
// scripts/check-channels.mjs.
// No network, no filesystem and no process state: arguments, fetch and sleep
// are injected.

export const STATUS = Object.freeze({
  OK: 'OK',
  BROKEN: 'BROKEN',
  UNVERIFIED: 'UNVERIFIED',
});

// Reads the same flags the CLI has always accepted. A flag with no value after
// it (last argument) falls back to the default instead of crashing.
export function parseCliOptions(argv = []) {
  const has = (name) => argv.includes(name);
  const value = (name, fallback) => {
    if (!has(name)) return fallback;
    const next = argv[argv.indexOf(name) + 1];
    return next === undefined ? fallback : next;
  };
  return {
    out: value('--out', null),
    limit: has('--limit') ? Number(value('--limit', '0')) : 0,
    concurrency: Math.max(1, Number(value('--concurrency', '1'))),
    delay: Math.max(0, Number(value('--delay', '800'))),
    url: value('--url', null),
  };
}

// A single-URL run must not overwrite the shared evidence file with one row.
export function validateCliOptions(options = {}) {
  if (options.url && !options.out) {
    return '--url требует --out <tmp>: иначе общий evidence/channels_check.json перезапишется одной строкой';
  }
  return null;
}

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

const TELEGRAM_HOSTS = new Set(['t.me', 'telegram.me', 'telegram.dog']);

// Fetch results are only trusted from Telegram itself: a redirect elsewhere is
// an error page, not a dead channel.
function isTelegramHost(finalUrl) {
  try {
    const host = new URL(finalUrl).hostname.replace(/^www\./i, '').toLowerCase();
    return TELEGRAM_HOSTS.has(host);
  } catch {
    return false;
  }
}

function buildRow(url, { httpStatus, finalUrl, page, status, reason, contactCheck }) {
  const row = {
    url,
    checked_url: url,
    http_status: httpStatus ?? 0,
    final_url: finalUrl || url,
    status,
    reason,
    title: page ? page.title : '',
    extra: page && page.extra ? page.extra : null,
  };
  if (page && page.description) row.description = page.description;
  if (page && page.action) row.action = page.action;
  if (page && page.pageTitle) row.page_title = page.pageTitle;
  if (contactCheck) row.contact_check = contactCheck;
  return row;
}

// Retries a thrown request and an unresolved Contact page, then classifies the
// last page so a permanently missing username is still reported.
async function getProfileWithRetry(url, { getPage, sleep, retryCount, retryDelay }) {
  const attempts = Math.max(1, Number(retryCount) || 0);
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const last = attempt + 1 >= attempts;
    const wait = () => sleep(retryDelay * (attempt + 1));
    let fetched;
    try {
      fetched = await getPage(url);
    } catch (error) {
      if (last) return { error };
      await wait();
      continue;
    }
    const page = readPage(fetched.html || '');
    const verdict = classifyProfile(url, page);
    const retryable =
      verdict === null ||
      (classifyKind(url) === 'invite' && verdict.reason === 'invalid/expired invite link');
    if (retryable && !last) {
      await wait();
      continue;
    }
    return { fetched, page, verdict };
  }
  return { error: new Error('no attempt was made') };
}

// Confirms a Contact page against the public feed. The feed is the only page
// that shows whether the handle exists; a failure to read it proves nothing.
async function probePreview(url, { getPage, sleep, previewDelay }) {
  const target = previewUrl(url);
  if (!target) return 'error';
  await sleep(previewDelay);
  let fetched;
  try {
    fetched = await getPage(target);
  } catch {
    return 'error';
  }
  const httpStatus = fetched.httpStatus ?? 0;
  if (httpStatus < 200 || httpStatus >= 300) return 'error';
  if (!isTelegramHost(fetched.finalUrl || target)) return 'error';
  const page = readPage(fetched.html || '');
  if (page.isView || page.isPreview) return 'alive';
  if (page.isContact) return 'missing';
  return 'error';
}

export async function checkChannel(
  url,
  { getPage, sleep, retryCount = 4, retryDelay = 1200, previewDelay = 1200 } = {},
) {
  const result = await getProfileWithRetry(url, { getPage, sleep, retryCount, retryDelay });

  if (result.error) {
    return buildRow(url, {
      httpStatus: 0,
      finalUrl: url,
      page: null,
      status: STATUS.UNVERIFIED,
      reason: `fetch failed: ${result.error.message}`,
    });
  }

  const { fetched, page, verdict } = result;
  const httpStatus = fetched.httpStatus ?? 0;
  const finalUrl = fetched.finalUrl || url;

  if (httpStatus < 200 || httpStatus >= 300) {
    return buildRow(url, {
      httpStatus,
      finalUrl,
      page,
      status: STATUS.UNVERIFIED,
      reason: `http ${httpStatus}`,
    });
  }
  if (!isTelegramHost(finalUrl)) {
    return buildRow(url, {
      httpStatus,
      finalUrl,
      page,
      status: STATUS.UNVERIFIED,
      reason: 'unexpected page',
    });
  }
  if (verdict) {
    return buildRow(url, {
      httpStatus,
      finalUrl,
      page,
      status: verdict.status,
      reason: verdict.reason,
    });
  }

  const preview = await probePreview(url, { getPage, sleep, previewDelay });
  const contactCheck = { preview, recheck: null };
  if (preview === 'alive') {
    return buildRow(url, {
      httpStatus,
      finalUrl,
      page,
      status: STATUS.OK,
      reason: 'public (contact page, preview confirms)',
      contactCheck,
    });
  }
  if (preview === 'missing') {
    return buildRow(url, {
      httpStatus,
      finalUrl,
      page,
      status: STATUS.BROKEN,
      reason: 'username does not exist',
      contactCheck,
    });
  }
  return buildRow(url, {
    httpStatus,
    finalUrl,
    page,
    status: STATUS.UNVERIFIED,
    reason: 'unverified-contact',
    contactCheck,
  });
}

const RECHECK_CONTACT = {
  [STATUS.OK]: 'alive',
  [STATUS.BROKEN]: 'missing',
  [STATUS.UNVERIFIED]: 'error',
};

// Rechecks everything that is not OK once more before the result is written.
// A row keeps its first source and URL; only the verdict fields move.
export async function recheckRows(
  rows,
  { getPage, sleep, recheckDelay = 5000, betweenDelay = 1000, log = () => {} } = {},
) {
  const suspects = rows.filter(
    (row) => row.status === STATUS.BROKEN || row.status === STATUS.UNVERIFIED,
  );
  if (suspects.length === 0) return;

  await sleep(recheckDelay);
  for (let index = 0; index < suspects.length; index += 1) {
    const row = suspects[index];
    const again = await checkChannel(row.url, { getPage, sleep });
    const hadContact = row.contact_check !== undefined;

    for (const field of [
      'status',
      'title',
      'extra',
      'http_status',
      'final_url',
      'description',
      'action',
      'page_title',
    ]) {
      if (again[field] === undefined) delete row[field];
      else row[field] = again[field];
    }
    if (hadContact) {
      row.contact_check = {
        preview: row.contact_check.preview,
        recheck: RECHECK_CONTACT[again.status] || 'error',
      };
    }
    row.reason =
      hadContact && again.status === STATUS.OK
        ? 'public (contact page, recheck confirms)'
        : again.reason;
    row.recheck = { status: again.status, reason: again.reason };
    log(`RECHECK ${row.status} ${row.url} | ${row.reason}`);
    if (index + 1 < suspects.length) await sleep(betweenDelay);
  }
}

export function summarize(rows) {
  const summary = {
    total: rows.length,
    ok: 0,
    broken: 0,
    unverified: 0,
    rechecked: 0,
    recheckedOk: 0,
    recheckedBroken: 0,
    recheckedUnverified: 0,
  };
  for (const row of rows) {
    if (row.status === STATUS.OK) summary.ok += 1;
    else if (row.status === STATUS.BROKEN) summary.broken += 1;
    else if (row.status === STATUS.UNVERIFIED) summary.unverified += 1;
    if (row.recheck) {
      summary.rechecked += 1;
      if (row.recheck.status === STATUS.OK) summary.recheckedOk += 1;
      else if (row.recheck.status === STATUS.BROKEN) summary.recheckedBroken += 1;
      else if (row.recheck.status === STATUS.UNVERIFIED) summary.recheckedUnverified += 1;
    }
  }
  return summary;
}
