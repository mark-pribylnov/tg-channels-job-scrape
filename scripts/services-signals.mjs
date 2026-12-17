// Rules for what counts as a service worth putting in SERVICES.md. One file, no
// imports: scripts/find-services.mjs writes candidates, docs/manuals/services-directory.ru.md
// repeats these rules for a human reader, and this module is the source of truth.

// A URL inside a post is a candidate only when the post talks about a service.
// `бот` needs a word boundary on the left, otherwise «работа» matches.
export const SERVICE_PHRASES = /(разместить|размещени|опублик|(?<![\p{L}])бот|сервис|платформ|отклик|резюме|подписк|бесплатн)/iu;

// Short links are dropped, not followed (BL-6 owns link expansion). Socials and
// Telegram are places a service is announced, not services themselves.
export const EXCLUDED_HOSTS = [
  'clck.ru', 'bit.ly', 'goo.gl', 'tinyurl.com', 'cutt.ly', 'u.habr.com',
  'vk.com', 'instagram.com', 'youtube.com', 'youtu.be', 'facebook.com',
  'x.com', 'twitter.com', 'linkedin.com', 't.me', 'telegram.me', 'telegram.dog',
  // applicant tracking systems: they host applications to one employer, not services
  'apply.workable.com', 'jobs.lever.co', 'boards.greenhouse.io', 'job-boards.greenhouse.io',
  'jobs.ashbyhq.com', 'hire.withgoogle.com', 'apply.homerun.co', 'jobs.smartrecruiters.com',
  'recruitee.com', 'teamtailor.com',
];

// A link to one vacancy or one application is not a service, the same rule the
// spec states for hh.ru vacancy/employer links. Deep /career/, /job/ and /blog/
// pages name one employer's opening or one article, not a service.
const PER_VACANCY_RE = /\/(?:jobs?|careers?|vacanc(?:y|ies)|employment)\//i;
const PER_JOB_ID_RE = /\/[^/]*\d{4,}[^/]*$/;
const WORKABLE_JOB_RE = /\/j\/[A-Z0-9]{6,}$/i;
const ARTICLE_RE = /\/(?:blog|news|article|articles|posts)\//i;

const CATEGORY_RULES = [
  ['resume', /резюме|сопроводительн|(?<![\p{L}])cv(?![a-z])/iu],
  ['salary', /зарплат|оклад|(?<![\p{L}])salary(?![a-z])/iu],
  ['interview', /собеседован|интервью|(?<![\p{L}])interview(?![a-z])/iu],
  ['relocation', /релокац|переезд|виз[аыу]|(?<![\p{L}])relocat/iu],
  ['community', /ментор|карьерн|сообществ|консультац|(?<![\p{L}])community/iu],
  ['ai-search', /искусственн|нейросет|автоотклик|(?<![\p{L}])ии(?![а-я])|(?<![\p{L}])ai(?![a-z])/iu],
];
const POSTING_RE = /размещ|опублик/i;
const BOARDS_RE = /доск[аи]|агрегатор|ваканси|подборк/i;

const URL_RE = /https?:\/\/[^\s<>"'`]+/giu;
const MENTION_RE = /@([A-Za-z][A-Za-z0-9_]{3,31})/g;

// Canonical form used for dedupe: https, lowercase host, no `www.`, no query,
// no hash, no trailing slash.
export function normalizeServiceUrl(raw) {
  let url;
  try {
    url = new URL(String(raw ?? '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (!host) return null;
  const port = url.port && url.port !== '80' && url.port !== '443' ? `:${url.port}` : '';
  return `https://${host}${port}${url.pathname.replace(/\/+$/, '')}`;
}

export function isExcludedServiceUrl(url) {
  const normalized = normalizeServiceUrl(url);
  if (!normalized) return true;
  const parsed = new URL(normalized);
  const host = parsed.hostname;
  if (host === 'hh.ru') return /^\/(vacancy|employer)\b/i.test(parsed.pathname);
  if (PER_VACANCY_RE.test(parsed.pathname)) return true;
  if (PER_JOB_ID_RE.test(parsed.pathname)) return true;
  if (WORKABLE_JOB_RE.test(parsed.pathname)) return true;
  if (ARTICLE_RE.test(parsed.pathname)) return true;
  if (/^(?:blog|news)\./i.test(host)) return true;
  return EXCLUDED_HOSTS.some((excluded) => host === excluded || host.endsWith(`.${excluded}`));
}

export function botHandle(value) {
  const text = String(value ?? '').trim();
  const fromUrl = text.match(/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})\/?(?:[?#].*)?$/i);
  const handle = fromUrl?.[1] ?? text.match(/^@?([A-Za-z][A-Za-z0-9_]{3,31})$/)?.[1];
  if (!handle || !/bot$/i.test(handle)) return null;
  return handle;
}

export function serviceKey({ kind, url }) {
  if (kind === 'bot') {
    const handle = botHandle(url);
    if (!handle) throw new Error(`не похоже на бота: ${url}`);
    return `bot:${handle.toLowerCase()}`;
  }
  const normalized = normalizeServiceUrl(url);
  if (!normalized) throw new Error(`некорректная ссылка сервиса: ${url}`);
  return `web:${normalized.replace(/^https:\/\//, '')}`;
}

export function slugifyServiceId(key) {
  return String(key)
    .toLowerCase()
    .replace(/^web:/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function guessCategory(text, kind = 'website') {
  const source = String(text ?? '');
  if (kind === 'bot' && POSTING_RE.test(source)) return 'posting';
  for (const [id, re] of CATEGORY_RULES) if (re.test(source)) return id;
  if (POSTING_RE.test(source)) return 'posting';
  if (BOARDS_RE.test(source)) return 'boards';
  return 'other';
}

const UKRAINIAN_RE = /[іїєґІЇЄҐ]/;
const EDUCATION_RE = /(?<![\p{L}])(?:курс\p{L}*|course\p{L}*|обучени\p{L}*|изучени\p{L}*|навчан\p{L}*|вивчен\p{L}*|educat\p{L}*|академ\p{L}*|academ\p{L}*|school\p{L}*|школ\p{L}*|университет\p{L}*|university|колледж\p{L}*|college|урок\p{L}*|lesson\p{L}*|tutorial\p{L}*|тренинг\p{L}*|вебинар\p{L}*|лекци\p{L}*|учебн\p{L}*|dictionar\p{L}*|словар\p{L}*|nederlands\p{L}*|leren|learn(?:ing)?[-_ ]?english|english[-_ ]?grammar|english[-_ ]?(?:language[-_ ]?)?(?:lessons?|courses?|classes?|grammar|pronunciation|practice|tutor|school|club)|english[-_ ]?for[-_ ]\p{L}+|english[-_ ]speaking[-_ ](?:club|practice|lessons?|courses?|classes?)|business[-_ ]english|pronunciation|(?:language|язык\p{L}*|мов\p{L}*)[-_ ]?(?:learning|exchange|обмен|обмін))(?![\p{L}])/iu;
const LANGUAGE_LEARNING_RE = /(?<![\p{L}])(?:(?:изуча\p{L}*|выуч\p{L}*|уч\p{L}*|прокач\p{L}*|подтян\p{L}*|навчан\p{L}*|вивчен\p{L}*|learn(?:ing)?|study(?:ing)?|practic\p{L}*|improve\p{L}*)\s+(?:\p{L}+\s+){0,2}(?:английск\p{L}*|англійськ\p{L}*|english|немецк\p{L}*|deutsch|german|spanish|испанск\p{L}*|французск\p{L}*|français|french|nederlands|dutch|italian|итальянск\p{L}*|portuguese|португальск\p{L}*|polish|польск\p{L}*|chinese|китайск\p{L}*|japanese|японск\p{L}*|korean|корейск\p{L}*|arabic|арабск\p{L}*|turkish|турецк\p{L}*|russian|русск\p{L}*|ukrainian|украинск\p{L}*|українськ\p{L}*|languages?|язык\p{L}*|языков\p{L}*|мов\p{L}*)|(?:foreign|иностранн\p{L}*)\s+(?:languages?|язык\p{L}*)|(?:языков\p{L}*|мовн\p{L}*)\s+(?:обмен|обмін))/iu;
const KEEP_EDUCATION_RE = /собеседован\p{L}*|интервью|(?<![\p{L}])interview(?:s|ing)?(?![\p{L}])|(?:карьерн\p{L}*|career)\s+(?:обучени\p{L}*|образован\p{L}*|развити\p{L}*|рост\p{L}*|education|development|growth|coaching|mentoring)/iu;
const MACHINE_LEARNING_RE = /машинн\p{L}*\s+обучени\p{L}*|machine\s+learning/giu;

export function detectServiceLanguage(text) {
  const source = String(text ?? '');
  if (UKRAINIAN_RE.test(source)) return 'uk';
  const withoutUrls = source
    .replace(/https?:\/\/\S+/giu, ' ')
    .replace(/(?:t\.me|telegram\.me)\/\S+/giu, ' ')
    .replace(/@[A-Za-z][A-Za-z0-9_]{3,31}/g, ' ');
  const cyrillic = withoutUrls.match(/[\u0400-\u04FF]/g)?.length ?? 0;
  const latin = withoutUrls.match(/[A-Za-z]/g)?.length ?? 0;
  if (cyrillic === 0 && latin >= 4) return 'en';
  return 'ru';
}

export function isEducationalExcluded(text) {
  const source = String(text ?? '');
  if (KEEP_EDUCATION_RE.test(source)) return false;
  const withoutMl = source.replace(MACHINE_LEARNING_RE, ' ');
  return EDUCATION_RE.test(withoutMl) || LANGUAGE_LEARNING_RE.test(withoutMl);
}

export function isProposableService({ text = '', language = '' } = {}) {
  if (language === 'uk') return false;
  return !isEducationalExcluded(text);
}

export function isProposableEntry(service) {
  const text = [
    service?.name ?? '',
    ...(service?.sources ?? []).map((source) => source?.snippet ?? ''),
  ].join(' ');
  // Old rows were stored with language: "ru" even when their text is Ukrainian,
  // and data/services.json is not rewritten. Trust only an explicit "uk";
  // otherwise re-check the language from the name and snippets.
  const language = service?.language === 'uk' ? 'uk' : detectServiceLanguage(text);
  return isProposableService({ text, language });
}

export function snippetAround(text, needle, max = 200) {
  const source = String(text ?? '');
  const wanted = String(needle ?? '');
  const line = wanted ? source.split('\n').find((entry) => entry.includes(wanted)) : undefined;
  const flat = (line ?? source).replace(/\s+/g, ' ').trim();
  if (!line) return flat.length > 160 ? `${flat.slice(0, 160)}…` : flat;
  if (flat.length <= max) return flat;
  const at = flat.indexOf(wanted);
  const start = Math.max(0, Math.min(at - 60, flat.length - max));
  return `${flat.slice(start, start + max - 1)}…`;
}

function trimUrl(raw) {
  return raw.replace(/[),.;:!?»"'`]+$/u, '');
}

export function extractCandidates({ channel, description = '', posts = [], isJobPost = () => false }) {
  const own = String(channel ?? '').toLowerCase();
  const byKey = new Map();

  function upsert({ key, kind, url, name, category, language, source }) {
    let entry = byKey.get(key);
    if (!entry) {
      entry = { key, kind, url, name, category, language, sources: [] };
      byKey.set(key, entry);
    }
    if (!entry.sources.some((s) => s.foundIn === source.foundIn && s.channel === source.channel)) {
      entry.sources.push(source);
    }
    return entry;
  }

  function addUrl(raw, foundIn, text) {
    const clean = trimUrl(raw);
    // A t.me link to a bot is a bot entry, not a website: «разместить
    // вакансию: https://t.me/jobs_bot» must mine like an @handle.
    const handle = botHandle(clean);
    if (handle) {
      addBot(handle, foundIn, text);
      return;
    }
    const normalized = normalizeServiceUrl(clean);
    if (!normalized || isExcludedServiceUrl(normalized)) return;
    const parsed = new URL(normalized);
    if (parsed.hostname === 't.me' && parsed.pathname.slice(1).toLowerCase() === own) return;
    const snippet = snippetAround(text, clean);
    const candidateText = `${parsed.hostname}${parsed.pathname} ${snippet}`;
    const language = detectServiceLanguage(candidateText);
    if (!isProposableService({ text: candidateText, language })) return;
    upsert({
      key: serviceKey({ kind: 'website', url: normalized }),
      kind: 'website',
      url: normalized,
      name: parsed.hostname,
      category: guessCategory(snippet),
      language,
      source: { channel: channel ?? null, foundIn, snippet },
    });
  }

  function addBot(handle, foundIn, text) {
    const canonical = botHandle(handle);
    if (!canonical || canonical.toLowerCase() === own) return;
    const snippet = snippetAround(text, `@${canonical}`);
    const candidateText = `${canonical} ${snippet}`;
    const language = detectServiceLanguage(candidateText);
    if (!isProposableService({ text: candidateText, language })) return;
    upsert({
      key: `bot:${canonical.toLowerCase()}`,
      kind: 'bot',
      url: `https://t.me/${canonical}`,
      name: `@${canonical}`,
      category: guessCategory(snippet, 'bot'),
      language,
      source: { channel: channel ?? null, foundIn, snippet },
    });
  }

  // Bio: every non-excluded URL and every @…bot handle is a candidate.
  for (const match of String(description ?? '').matchAll(URL_RE)) addUrl(match[0], 'bio', description);
  for (const match of String(description ?? '').matchAll(MENTION_RE)) {
    if (/bot$/i.test(match[1])) addBot(match[1], 'bio', description);
  }

  // Posts: a URL needs a service phrase AND a post that is not a vacancy — a
  // company link inside a vacancy is not a service. A bot handle is always a
  // candidate: «разместить вакансию: @bot» is exactly the posting service.
  for (const post of posts ?? []) {
    const foundIn = `post #${post.id}`;
    const text = String(post.text ?? '');
    if (!isJobPost(post) && SERVICE_PHRASES.test(text)) {
      for (const link of post.links ?? []) addUrl(link, foundIn, text);
      for (const match of text.matchAll(URL_RE)) addUrl(match[0], foundIn, text);
    }
    for (const match of text.matchAll(MENTION_RE)) {
      if (/bot$/i.test(match[1])) addBot(match[1], foundIn, text);
    }
  }

  return [...byKey.values()];
}

export function parseResultDump(markdown) {
  const text = String(markdown ?? '').replace(/\r\n/g, '\n');
  const channel = text.match(/^#\s+t\.me\/([A-Za-z0-9_]+)/m)?.[1] ?? '';
  const posts = [];
  for (const block of text.split(/^##\s+/m).slice(1)) {
    const head = block.split('\n', 1)[0] ?? '';
    const id = Number(head.match(/#(\d+)/)?.[1]);
    if (!Number.isFinite(id)) continue;
    const linksCell = block.match(/^-\s+ссылки:\s*(.*)$/m)?.[1]?.trim() ?? '';
    const links = !linksCell || linksCell === 'нет' ? [] : linksCell.split(',').map((s) => s.trim()).filter(Boolean);
    const body = block.match(/~~~~text\n([\s\S]*?)\n~~~~/)?.[1] ?? block.match(/```text\n([\s\S]*?)\n```/)?.[1] ?? '';
    posts.push({ id, links, text: body.trim() });
  }
  return { channel, posts };
}
