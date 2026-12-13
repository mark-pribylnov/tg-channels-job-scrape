// Post link expansion: work out which outbound links of a post point at a
// concrete vacancy and keep the page text they lead to.
//
// This module is dependency-free on purpose: built-in fetch, node:crypto and
// node:fs/promises only. Selection and extraction are pure functions; fetching
// is isolated in followPostLinks / expandPostLinks.

// ---------- HTML -> text helpers (shared with start.mjs) ----------

export function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function toPlainText(html) {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div)>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------- which links ----------

export const MAX_LINKS_PER_POST = 20;

// Hosts where a link is never a vacancy: Telegram itself, shorteners, social
// profiles and video. Matched against the hostname or a subdomain of it.
export const SKIP_HOSTS = [
  't.me',
  'telegram.me',
  'telegram.dog',
  'clck.ru',
  'bit.ly',
  'tinyurl.com',
  'goo.gl',
  'is.gd',
  't.co',
  'vk.cc',
  'lnkd.in',
  'cutt.ly',
  'shorturl.at',
  'u.to',
  'ya.cc',
  'vk.com',
  'ok.ru',
  'instagram.com',
  'facebook.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'youtu.be',
  'tiktok.com',
  'threads.net',
];

// LinkedIn profile and company pages are social links too; its /jobs/view/…
// pages are vacancies and stay whitelisted below.
const SKIP_PATHS = [/^\/in(\/|$)/i, /^\/company(\/|$)/i];
const LINKEDIN_HOST = /(^|\.)linkedin\.com$/i;

// Host + path pairs that always mean a concrete vacancy. A path regex matches
// url.pathname; the host regex matches the hostname, subdomains included.
export const WHITELIST = [
  { host: /(^|\.)hh\.ru$/i, path: /^\/vacancy\/\d+(?:\/|$)/i },
  { host: /(^|\.)h\.careers$/i, path: /^\/job\/[^/]+/i },
  { host: /(^|\.)career\.habr\.com$/i, path: /^\/vacancies\/\d+/i },
  { host: /(^|\.)jobs\.lever\.co$/i, path: /^\/[^/]+\/[^/]+/i },
  { host: /(^|\.)(boards|job-boards)\.greenhouse\.io$/i, path: /^\/[^/]+\/jobs\/\d+/i },
  { host: /(^|\.)jobs\.ashbyhq\.com$/i, path: /^\/[^/]+\/[^/]+/i },
  { host: /(^|\.)apply\.workable\.com$/i, path: /^\/(?:[^/]+\/)?j\/[^/]+/i },
  { host: /(^|\.)jobs\.smartrecruiters\.com$/i, path: /^\/[^/]+\/[^/]+/i },
  { host: /(^|\.)teamtailor\.com$/i, path: /^\/jobs\/[^/]+/i },
  { host: /(^|\.)recruitee\.com$/i, path: /^\/o\/[^/]+/i },
  { host: /(^|\.)linkedin\.com$/i, path: /^\/jobs\/view\/\d+/i },
  { host: /(^|\.)indeed\.com$/i, path: /^\/viewjob$/i },
  { host: /(^|\.)glassdoor\.[a-z.]+$/i, path: /^\/job-listing\//i },
  { host: /(^|\.)youngjunior\.ru$/i, path: /^\/[^/]+\/jobs\/[^/]+/i },
  { host: /(^|\.)budu\.jobs$/i, path: /^\/vacancy\//i },
  { host: /(^|\.)getmatch\.ru$/i, path: /^\/vacancies\/[^/]+/i },
  { host: /(^|\.)geekjob\.ru$/i, path: /^\/vacancy\/[^/]+/i },
  { host: /(^|\.)rabota\.ru$/i, path: /^\/vacancy\/[^/]+/i },
  { host: /(^|\.)zarplata\.ru$/i, path: /^\/vacancy\/[^/]+/i },
  { host: /(^|\.)superjob\.ru$/i, path: /^\/vakansii\//i },
];

// A board index or search page: a path with no concrete id.
export const INDEX_PATH =
  /(?:^|\/)(?:jobs?|vacanc(?:y|ies)|careers?|search|jobsearch)\/?$/i;

const JOB_WORDS =
  /vacanc|vacancy|job|career|position|opening|apply|hiring|vakans|rabota|вакан|работ/i;
const HOST_WORDS = /(^|[.-])(career|jobs?|hr|talent|apply)([.-]|$)/i;
const ANCHOR_WORDS = /вакан|работ|ищем|отклик|job|vacan|career|apply|hiring|позици|должност/i;
const POST_WORDS =
  /ваканс|ищем|в поиске|найм|отклик|\bjob\b|vacancy|hiring|apply|зарплат|salary|требовани|обязанност/i;

// Query parameters that never identify a vacancy: tracking and search state.
const DROP_PARAMS = new Set(['from', 'hhtmFrom', 'yclid', 'gclid', 'fbclid', 'query']);

// One canonical spelling per page, so the same link with different tracking
// parameters is fetched and cached once.
export function canonicalUrl(raw) {
  const source = String(raw);
  let url;
  try {
    url = new URL(decodeEntities(source));
  } catch {
    return source;
  }
  url.hash = '';
  for (const name of [...url.searchParams.keys()]) {
    if (name.toLowerCase().startsWith('utm_') || DROP_PARAMS.has(name)) {
      url.searchParams.delete(name);
    }
  }
  return url.toString().replace(/\?$/, '');
}

function isSkippedHost(hostname, pathname) {
  const host = hostname.toLowerCase();
  if (SKIP_HOSTS.some((skip) => host === skip || host.endsWith(`.${skip}`))) return true;
  if (LINKEDIN_HOST.test(host) && SKIP_PATHS.some((re) => re.test(pathname))) return true;
  return false;
}

function whitelisted(hostname, pathname) {
  const host = hostname.toLowerCase();
  return WHITELIST.find((rule) => rule.host.test(host) && rule.path.test(pathname)) ?? null;
}

// Unknown host: follow only when the link itself and its surroundings look
// like a job. +2 path, +1 host, +1 anchor, +1 post text.
export function linkScore(url, anchor = '', postText = '') {
  let score = 0;
  if (JOB_WORDS.test(url.pathname)) score += 2;
  if (HOST_WORDS.test(url.hostname)) score += 1;
  if (ANCHOR_WORDS.test(anchor)) score += 1;
  if (POST_WORDS.test(postText)) score += 1;
  return score;
}

export function selectVacancyLinks(post) {
  const postText = post?.text ?? '';
  const linkTexts = post?.linkTexts ?? {};
  const links = [];
  const seen = new Set();
  let skipped = 0;

  for (const raw of post?.links ?? []) {
    if (typeof raw !== 'string' || !/^https?:\/\//i.test(raw)) {
      skipped++;
      continue;
    }
    let url;
    try {
      url = new URL(decodeEntities(raw));
    } catch {
      skipped++;
      continue;
    }
    if (isSkippedHost(url.hostname, url.pathname) || INDEX_PATH.test(url.pathname)) {
      skipped++;
      continue;
    }
    const canonical = canonicalUrl(raw);
    if (seen.has(canonical)) {
      skipped++;
      continue;
    }
    const anchor = String(linkTexts[raw] ?? '').trim();
    const rule = whitelisted(url.hostname, url.pathname);
    if (!rule && linkScore(url, anchor, postText) < 3) {
      skipped++;
      continue;
    }
    if (links.length >= MAX_LINKS_PER_POST) {
      skipped++;
      continue;
    }
    seen.add(canonical);
    links.push({ url: raw, canonical, anchor, reason: rule ? 'whitelist' : 'score' });
  }

  return { links, skipped };
}

// ---------- page text ----------

export const MAX_TEXT_CHARS = 20000;

function* flattenJsonLd(value) {
  if (Array.isArray(value)) {
    for (const item of value) yield* flattenJsonLd(item);
    return;
  }
  if (!value || typeof value !== 'object') return;
  yield value;
  if (value['@graph']) yield* flattenJsonLd(value['@graph']);
}

function isJobPosting(node) {
  const type = node?.['@type'];
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => typeof t === 'string' && t.toLowerCase() === 'jobposting');
}

function findJobPosting(html) {
  for (const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let parsed;
    try {
      parsed = JSON.parse(m[1]);
    } catch {
      continue;
    }
    for (const node of flattenJsonLd(parsed)) {
      if (isJobPosting(node)) return node;
    }
  }
  return null;
}

function locationText(jobLocation) {
  const places = Array.isArray(jobLocation) ? jobLocation : jobLocation ? [jobLocation] : [];
  const parts = [];
  for (const place of places) {
    const address = place?.address ?? place;
    if (!address || typeof address !== 'object') continue;
    for (const key of ['addressLocality', 'addressRegion', 'addressCountry']) {
      const value = address[key];
      const text = typeof value === 'string' ? value : value?.name;
      const clean = typeof text === 'string' ? text.trim() : '';
      if (clean && !parts.includes(clean)) parts.push(clean);
    }
  }
  return parts.join(', ');
}

const NOISY_BLOCKS = /<(script|style|noscript|nav|header|footer|aside|form|svg|iframe)\b[\s\S]*?<\/\1>/gi;

// First region that holds the vacancy body; `body` last, so the site chrome
// loses to `main`/`article` when a page has both.
const REGIONS = [
  /<main\b[^>]*>([\s\S]*?)<\/main>/i,
  /<article\b[^>]*>([\s\S]*?)<\/article>/i,
  /<[a-z][^>]*\brole=["']main["'][^>]*>([\s\S]*?)<\/[a-z]+>/i,
  /<[a-z][^>]*\bclass=["'][^"']*\bvacancy-description\b[^"']*["'][^>]*>([\s\S]*?)<\/[a-z]+>/i,
  /<[a-z][^>]*\bdata-qa=["']vacancy-description["'][^>]*>([\s\S]*?)<\/[a-z]+>/i,
  /<body\b[^>]*>([\s\S]*?)<\/body>/i,
];

function pageTitle(html) {
  const og = html.match(
    /<meta\b[^>]*(?:property|name)=["']og:title["'][^>]*content=["']([^"']*)["']/i,
  ) ?? html.match(/<meta\b[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']og:title["']/i);
  if (og) return decodeEntities(og[1]).trim();

  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!title) return '';
  return toPlainText(title[1]).replace(/\s+\|\s+[^|]*$/, '').trim();
}

export function extractJobPage(html, { maxChars = MAX_TEXT_CHARS } = {}) {
  const source = String(html ?? '');
  const posting = findJobPosting(source);

  let title = '';
  let company = '';
  let location = '';
  let text = '';

  if (posting) {
    title = String(posting.title ?? '').trim();
    const org = posting.hiringOrganization;
    company = String((Array.isArray(org) ? org[0]?.name : org?.name) ?? '').trim();
    location = locationText(posting.jobLocation);
    text = toPlainText(String(posting.description ?? ''));
  } else {
    for (const re of REGIONS) {
      const m = source.match(re);
      if (!m) continue;
      const candidate = toPlainText(m[1].replace(NOISY_BLOCKS, ' '));
      if (candidate) {
        text = candidate;
        break;
      }
    }
  }

  if (!title) title = pageTitle(source);

  let truncated = false;
  if (text.length > maxChars) {
    text = `${text.slice(0, maxChars)}\n\n[…обрезано: показаны первые ${maxChars} символов]`;
    truncated = true;
  }

  return { title, company, location, text, truncated };
}
