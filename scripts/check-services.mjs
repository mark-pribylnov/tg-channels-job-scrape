// Automatic health check for services: the routine maintenance the human must
// not do. A successful page bumps autoChecked; a hard 404/410/451 twice at
// least 24h apart means dead; anything else goes to the human list.
import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGISTRY_PATH, loadRegistry, renderServices, validateRegistry } from './services-registry.mjs';
import {
  LINKED_CACHE_PATH, CACHE_TTL_DAYS, extractLinkedChannel, fetchChannelPreview, defaultPreviewFetch, guessRole,
} from './services-linked-channel.mjs';
import { createSessionBotProbe } from './bot-probe.mjs';

export const AUTO_TTL_DAYS = 30;
export const HUMAN_TTL_DAYS = 180;
export const BOT_TTL_DAYS = AUTO_TTL_DAYS;
const BOT_ELIGIBLE = new Set(['candidate', 'verified', 'stale']);
const RESUME_RE = /резюме|resume|\bcv\b/i;
const VACANCY_RE = /ваканс|vacanc|\bjobs?\b|работа/i;
const HARD_STATUSES = new Set([404, 410, 451]);
const SOFT_404_RE = /(^|\s)(404|not found|domain for sale|for sale|parked)(\s|$)/i;
const TELEGRAM_CONTACT_RE = /^Telegram:\s*Contact @/i;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const DAY_MS = 86400000;
const isoDate = (date) => new Date(date).toISOString().slice(0, 10);
const daysSince = (dateString, now) => {
  const then = Date.parse(`${dateString}T00:00:00Z`);
  if (!Number.isFinite(then)) return Infinity;
  return Math.floor((now.getTime() - then) / 86400000);
};
// Mirrors isFreshCache in services-linked-channel.mjs: a cached preview younger
// than CACHE_TTL_DAYS days wins; missing/malformed entries are never fresh.
const isFreshCachedPreview = (cached, now) => {
  if (!cached || typeof cached !== 'object' || typeof cached.ok !== 'boolean') return false;
  const fetchedMs = Date.parse(cached.fetchedAt);
  const nowMs = new Date(now).getTime();
  if (!Number.isFinite(fetchedMs) || !Number.isFinite(nowMs)) return false;
  return nowMs - fetchedMs < CACHE_TTL_DAYS * DAY_MS;
};

export async function defaultFetchText(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': UA, 'accept-language': 'ru,en;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.timeout(10000),
  });
  const html = await response.text();
  return { status: response.status, finalUrl: response.url || url, html };
}

function pageText(html, pattern) {
  return String(html ?? '').match(pattern)?.[1]?.trim() ?? '';
}

function inspectHtml(kind, html) {
  const title = pageText(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const description = pageText(html, /<meta\s+name="description"\s+content="([^"]*)"/i);
  // what is one sentence capped at 200 chars (validateRegistry); a long meta
  // description must not fail the whole registry after a successful check.
  const what = description.length > 200 ? `${description.slice(0, 199)}…` : description;
  if (!title) return { ok: false, title, description: what, reason: 'страница открылась, но заголовок пустой' };
  if (kind === 'bot' && TELEGRAM_CONTACT_RE.test(title)) {
    return { ok: false, title, description: what, reason: 'страница бота выглядит как общая заглушка Telegram: Contact @' };
  }
  if (kind !== 'bot' && SOFT_404_RE.test(title)) {
    return { ok: false, title, description: what, reason: `страница открылась, но похожа на 404 или заглушку: «${title}»` };
  }
  return { ok: true, title, description: what };
}

const handleFromUrl = (url) => String(url ?? '').match(/^https:\/\/t\.me\/([A-Za-z0-9_]+)/)?.[1] ?? '';

function postingAbility(text) {
  const value = String(text ?? '');
  const resume = RESUME_RE.test(value);
  const vacancy = VACANCY_RE.test(value);
  if (resume && vacancy) return 'both';
  if (resume) return 'resume';
  if (vacancy) return 'vacancy';
  return 'none';
}

export async function checkServices({
  registry,
  cache = {},
  linkedCache = {},
  fetchText = defaultFetchText,
  previewFetch = defaultPreviewFetch,
  botProbe = null,
  now = new Date(),
  limit = 15,
  force = false,
  log = () => {},
} = {}) {
  const today = isoDate(now);
  const next = structuredClone(registry);
  const nextCache = structuredClone(cache ?? {});
  const nextLinkedCache = structuredClone(linkedCache ?? {});
  const linkedOutcomes = new Map();
  const needsHuman = [];
  let failed = 0;
  let linkedChecked = 0;

  const isAllowed = (service) => force || (service.status !== 'dead' && service.status !== 'rejected');
  const isDue = (service) => force || !service.autoChecked || daysSince(service.autoChecked, now) >= AUTO_TTL_DAYS;

  const queue = next.services.filter((service) => isAllowed(service) && isDue(service)).slice(0, Math.max(0, limit));
  const outcomes = new Map();

  async function inspect(service) {
    const key = service.url;
    const previous = nextCache[key] ?? { failures: [] };
    log(`проверяю сайт ${service.url}`);
    try {
      const page = await fetchText(service.url);
      const hard = HARD_STATUSES.has(page.status);
      const html = page.html ?? '';

      if (hard) {
        const failures = [...(previous.failures ?? []), { at: today, reason: `HTTP ${page.status}` }];
        nextCache[key] = { ...previous, ok: false, status: page.status, finalUrl: page.finalUrl, failures, lastError: `HTTP ${page.status}` };
        const confirmed = failures.length >= 2 && Date.parse(`${failures[0].at}T00:00:00Z`) <= now.getTime() - 86400000;
        return { hard, confirmed, status: page.status, failures, reason: `не открылась: HTTP ${page.status}` };
      }

      if (page.status < 200 || page.status >= 300) {
        nextCache[key] = { ...previous, ok: false, status: page.status, finalUrl: page.finalUrl, lastError: `HTTP ${page.status}` };
        return { hard, confirmed: false, status: page.status, reason: `не открылась: HTTP ${page.status}` };
      }

      const inspected = inspectHtml(service.kind, html);
      if (!inspected.ok) {
        nextCache[key] = { ...previous, ok: false, status: page.status, finalUrl: page.finalUrl, title: inspected.title, description: inspected.description, lastError: inspected.reason };
        return { hard, confirmed: false, status: page.status, reason: inspected.reason, inspected };
      }

      nextCache[key] = {
        ok: true,
        status: page.status,
        finalUrl: page.finalUrl,
        title: inspected.title,
        description: inspected.description,
        failures: [],
        lastError: null,
        checkedAt: today,
      };
      return { hard, confirmed: false, status: page.status, inspected, reason: null };
    } catch (error) {
      nextCache[key] = { ...previous, ok: false, lastError: error.message };
      return { hard: false, confirmed: false, reason: `не удалось открыть: ${error.message}` };
    }
  }

  // One-hop linked channel previews: only allowed services that actually link a
  // channel are considered. A fresh cached preview is reused with no network;
  // services whose preview is missing or stale (or all, under --force) form the
  // due queue, capped by the same --limit as URL checks so the cap rotates
  // across runs instead of permanently cutting off later services. Fetches run
  // through a bounded 3-worker pool. Every failure is recorded, never fatal and
  // never a `dead` verdict.
  const linkedHandles = new Map();
  for (const service of next.services) {
    if (!isAllowed(service)) continue;
    const handle = extractLinkedChannel(service);
    if (handle) linkedHandles.set(service.id, handle);
  }
  const allowedLinked = next.services.filter((service) => linkedHandles.has(service.id));
  const isDueLinked = (service) => force || !isFreshCachedPreview(nextLinkedCache[linkedHandles.get(service.id)], now);
  const linkedQueue = allowedLinked.filter(isDueLinked).slice(0, Math.max(0, limit));

  // Fresh cache entries are free: process them from cache without fetching so
  // their fields and human reasons stay current even when the due queue is busy.
  if (!force) {
    for (const service of allowedLinked.filter((item) => !isDueLinked(item))) {
      const handle = linkedHandles.get(service.id);
      const preview = { ...nextLinkedCache[handle] };
      nextLinkedCache[handle] = preview;
      linkedOutcomes.set(service.id, { handle, preview });
    }
  }

  async function inspectLinked(service) {
    const handle = linkedHandles.get(service.id);
    linkedChecked++;
    log(`проверяю канал сервиса @${handle}`);
    const preview = await fetchChannelPreview(handle, previewFetch, now, null);
    nextLinkedCache[handle] = preview;
    linkedOutcomes.set(service.id, { handle, preview });
  }

  await Promise.all([
    Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (queue.length) {
        const service = queue.shift();
        outcomes.set(service.id, await inspect(service));
      }
    })),
    Promise.all(Array.from({ length: Math.min(3, linkedQueue.length) }, async () => {
      while (linkedQueue.length) {
        const service = linkedQueue.shift();
        await inspectLinked(service);
      }
    })),
  ]);

  // Bots are messaged from the user's account, so they are probed one at a
  // time, only when eligible and only when due. A missing probe (tests, a run
  // with no session) keeps the old card-only behavior byte for byte.
  const botOutcomes = new Map();
  if (botProbe) {
    let probedBots = 0;
    const maxBots = Math.max(0, limit);
    for (const service of next.services) {
      if (probedBots >= maxBots) break;
      if (service.kind !== 'bot' || !BOT_ELIGIBLE.has(service.status)) continue;
      if (daysSince(service.botCheck?.at, now) < BOT_TTL_DAYS) continue;
      // A bot whose card check already confirmed death is not messaged again.
      const card = outcomes.get(service.id);
      if (card?.hard && card.confirmed && ['verified', 'stale'].includes(service.status)) continue;
      const handle = handleFromUrl(service.url);
      // Telegram bot usernames always end in "bot"; anything else may be a
      // person or a group, so /start must never be sent to it.
      if (!/bot$/i.test(handle)) {
        botOutcomes.set(service.id, {
          answered: null, method: 'session', reason: 'ссылка не похожа на бота — /start не отправлялся',
        });
        continue;
      }
      probedBots++;
      log(`проверяю бота @${handle}`);
      try {
        botOutcomes.set(service.id, await botProbe(handle));
      } catch (error) {
        botOutcomes.set(service.id, { answered: null, method: 'session', reason: error.message });
      }
    }
  }

  for (const service of next.services) {
    const outcome = outcomes.get(service.id);
    const linked = linkedOutcomes.get(service.id);
    const reasons = [];
    const wasPublic = ['verified', 'stale'].includes(service.status);

    if (wasPublic && daysSince(service.checked, now) >= HUMAN_TTL_DAYS) {
      reasons.push(`больше ${HUMAN_TTL_DAYS} дней с ручной проверки`);
    }

    if (outcome) {
      if (outcome.hard && outcome.confirmed && wasPublic) {
        service.status = 'dead';
        service.statusReason = `автопроверка: ${outcome.reason} (2 проверки)`;
      }

      if (outcome.inspected?.ok) {
        service.autoChecked = today;
        if (!service.name && outcome.inspected.title) service.name = outcome.inspected.title;
        if (!service.what && outcome.inspected.description) service.what = outcome.inspected.description;
      } else {
        failed++;
        if (wasPublic && !outcome.confirmed && outcome.reason) reasons.push(outcome.reason);
      }
    }

    if (linked) {
      const { handle, preview } = linked;
      // A human confirmation holds until a preview fetched after that date is
      // observed: reasons rebuilt from an older or same-day cached preview must
      // not put a confirmed entry back on the human list.
      const confirmedAt = typeof service.checked === 'string' ? service.checked : '';
      const fetchedAt = typeof preview.fetchedAt === 'string' ? preview.fetchedAt : '';
      const observedAfterConfirmation = !confirmedAt || (fetchedAt !== '' && fetchedAt > confirmedAt);
      if (preview.ok) {
        service.linkedChannel = handle;
        service.lastPostAt = typeof preview.lastPostAt === 'string' ? preview.lastPostAt : '';
        service.postsPerMonth = Number.isInteger(preview.postsPerMonth) ? preview.postsPerMonth : null;
        if (!service.role) {
          const guessed = guessRole(
            [service.name, service.what, preview.title, preview.description].filter(Boolean).join(' '),
          );
          if (guessed) service.role = guessed;
        }
        if (!service.role && observedAfterConfirmation) {
          reasons.push(`роль не определена: node scripts/mark-service.mjs ${service.id} --role <slug>`);
        }
        if (service.lastPostAt) {
          const days = daysSince(service.lastPostAt, now);
          if (Number.isFinite(days) && days > 30 && observedAfterConfirmation) {
            reasons.push(`канал молчит ${days} дней (@${handle})`);
          }
          if (Number.isFinite(days) && days > 180 && wasPublic && service.status !== 'dead' && observedAfterConfirmation) {
            service.status = 'stale';
            service.statusReason = `канал сервиса молчит ${days} дней`;
          }
        }
      } else if (observedAfterConfirmation) {
        reasons.push(`канал @${handle}: ${preview.reason}`);
      }
    }

    const bot = botOutcomes.get(service.id);
    let rowBotCheck = service.botCheck ?? null;
    if (bot) {
      if (bot.answered !== true && bot.answered !== false) {
        // No answer about the bot itself (missing session, bad handle): keep
        // the entry due so the next run retries, and never overwrite its old
        // botCheck.
        rowBotCheck = {
          at: '',
          answered: null,
          method: bot.method ?? 'session',
          reply: '',
          replyAt: '',
          canPost: 'unknown',
          reason: String(bot.reason ?? '').slice(0, 200),
        };
        if (bot.reason) reasons.push(String(bot.reason));
      } else {
        const check = {
          at: today,
          answered: bot.answered,
          method: bot.method ?? 'session',
          reply: String(bot.reply ?? '').slice(0, 200),
          replyAt: bot.replyAt ?? '',
          canPost: bot.answered && bot.reply ? postingAbility(bot.reply) : 'unknown',
          reason: '',
        };
        if (check.reply && !service.what) service.what = check.reply;
        if (!bot.answered && bot.reason) {
          check.reason = String(bot.reason).slice(0, 200);
          const needsAgent = !String(service.what ?? '').trim() && !check.reply;
          if (needsAgent) {
            check.method = 'agent';
            reasons.push(`${bot.reason}; пустое описание — нужна оценка агентом`);
          } else {
            reasons.push(bot.reason);
            if (wasPublic && service.status !== 'dead') {
              service.status = 'stale';
              service.statusReason = `автопроверка: ${bot.reason}`;
            }
          }
        }
        service.botCheck = check;
        rowBotCheck = check;
      }
    }

    if (reasons.length) {
      needsHuman.push({
        id: service.id,
        url: service.url,
        kind: service.kind,
        status: service.status,
        checked: service.checked,
        autoChecked: service.autoChecked,
        reason: reasons.join('; '),
        what: service.what,
        botCheck: rowBotCheck,
      });
    }
  }

  return { registry: next, cache: nextCache, linkedCache: nextLinkedCache, needsHuman, checked: outcomes.size, linkedChecked, failed };
}

const BOT_METHOD_VALUES = new Set(['session', 'agent', 'hand']);

function recordMethod(entry, method, date) {
  if (!entry.botCheck && entry.kind !== 'bot' && method === 'hand') return;
  entry.botCheck = { at: date, answered: null, ...(entry.botCheck ?? {}), method };
}

export function markService(registry, id, { verdict = '', reason = '', role = '', today = new Date(), method = 'hand' } = {}) {
  const next = structuredClone(registry);
  const entry = next.services.find((service) => service.id === id);
  if (!entry) throw new Error(`нет сервиса с id ${id}`);
  if (!BOT_METHOD_VALUES.has(method)) {
    throw new Error(`метод проверки должен быть session, agent или hand, получено: ${method}`);
  }
  const date = isoDate(today);
  const roleSlug = typeof role === 'string' ? role.trim() : '';

  if (role && typeof role !== 'string') throw new Error(`роль должна быть строкой: ${role}`);
  if (!verdict && !roleSlug) {
    throw new Error('укажите --ok, --dead, --stale или --role');
  }
  if (roleSlug) {
    const roles = Array.isArray(registry.roles) ? registry.roles : [];
    const known = new Set(roles.map((item) => item?.id));
    if (!known.has(roleSlug)) {
      throw new Error(`неизвестная роль: ${roleSlug} (нет в registry.roles)`);
    }
    entry.role = roleSlug;
  }

  if (verdict === 'ok') {
    if (entry.status === 'candidate') {
      if (!String(entry.what ?? '').trim()) {
        throw new Error('у кандидата пустое what: добавь одну строку описания в data/services.json и повтори --ok');
      }
      entry.status = 'verified';
    }
    if (entry.status === 'dead' || entry.status === 'stale') entry.status = 'verified';
    entry.checked = date;
    entry.autoChecked = date;
    entry.statusReason = null;
    recordMethod(entry, method, date);
    return { registry: next, entry };
  }
  if (verdict === 'dead' || verdict === 'stale') {
    if (!String(reason).trim()) throw new Error(`для вывода ${verdict} нужен --reason`);
    entry.status = verdict;
    entry.statusReason = String(reason).trim();
    recordMethod(entry, method, date);
    return { registry: next, entry };
  }
  if (!verdict) return { registry: next, entry };
  throw new Error(`вердикт должен быть ok, dead или stale, получено: ${verdict}`);
}

// The developer must not have to guess that an agent is needed. This one text
// is printed by the report, the CLI and the pre-run gate for agent rows.
export function agentActionFor(item) {
  if (!item || item.botCheck?.method !== 'agent') return null;
  const reply = item.botCheck.reply
    ? `Первый ответ бота: «${item.botCheck.reply}». `
    : 'Бот не ответил на /start. ';
  return `ДЕЙСТВИЕ ТРЕБУЕТСЯ: оценить бота ${item.id} с агентом. `
    + `Открой проект с агентом и дай ему промпт: «${reply}Прочитай карточку ${item.url} и реши, `
    + `стоит ли держать сервис ${item.id} в каталоге и какова его тематика. Если да — добавь описание `
    + `в what для ${item.id} в data/services.json и выполни: `
    + `node scripts/mark-service.mjs ${item.id} --ok --method agent. `
    + `Если нет — node scripts/mark-service.mjs ${item.id} --dead --reason "…" --method agent».`;
}

export function renderCheckReport(needsHuman) {
  const rows = [...needsHuman].sort((a, b) => a.id.localeCompare(b.id));
  const lines = [
    '# Сервисы, которые ждут человека',
    '',
    'Файл создан `scripts/check-services.mjs`; он локальный и не коммитится.',
    'Откройте ссылку, сравните с описанием и ответьте одной командой.',
    '',
  ];
  for (const item of rows) {
    lines.push(`## ${item.id}`);
    lines.push('');
    lines.push(`- Ссылка: ${item.url}`);
    lines.push(`- Тип: ${item.kind === 'bot' ? 'бот' : 'сайт'}`);
    lines.push(`- Почему: ${item.reason}`);
    if (item.what) lines.push(`- Что делает: ${item.what}`);
    if (item.botCheck) {
      if (item.botCheck.reply) {
        lines.push(`- Ответ бота${item.botCheck.replyAt ? ` (${item.botCheck.replyAt})` : ''}: ${item.botCheck.reply}`);
      }
      if (item.botCheck.method) lines.push(`- Способ проверки: ${item.botCheck.method}`);
      if (item.botCheck.canPost && item.botCheck.canPost !== 'unknown') lines.push(`- Размещение: ${item.botCheck.canPost}`);
    }
    lines.push(`- Проверено человеком: ${item.checked || 'ещё нет'}; автопроверка: ${item.autoChecked || 'ещё не было'}`);
    lines.push('');
    lines.push(`Если всё в порядке: \`node scripts/mark-service.mjs ${item.id} --ok\``);
    lines.push(`Если закрылся: \`node scripts/mark-service.mjs ${item.id} --dead --reason "…"\``);
    const action = agentActionFor(item);
    if (action) lines.push('', action);
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

// Persist the automatic dates and the local report. Called by the CLI and by
// the pre-run gate; the caller decides whether the registry is written.
export async function saveCheckState({ registry, cache, linkedCache }, { registryPath = REGISTRY_PATH, cachePath = '.cache/services-health.json', reportPath = 'SERVICES-TO-CHECK.md', servicesPath, needsHuman = [], linkedCachePath = LINKED_CACHE_PATH } = {}) {
  await mkdir(dirname(resolve(registryPath)), { recursive: true });
  await writeFile(resolve(registryPath), `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
  await mkdir(dirname(resolve(cachePath)), { recursive: true });
  await writeFile(resolve(cachePath), `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
  if (linkedCache !== undefined) {
    await mkdir(dirname(resolve(linkedCachePath)), { recursive: true });
    await writeFile(resolve(linkedCachePath), `${JSON.stringify(linkedCache, null, 2)}\n`, 'utf8');
  }
  await mkdir(dirname(resolve(reportPath)), { recursive: true });
  if (needsHuman.length) {
    await writeFile(resolve(reportPath), renderCheckReport(needsHuman), 'utf8');
  } else {
    await unlink(resolve(reportPath)).catch(() => {});
  }
  // The auto-check owns autoChecked, and autoChecked is rendered: rebuild the
  // generated file here, otherwise a routine run leaves SERVICES.md stale.
  if (servicesPath) {
    await mkdir(dirname(resolve(servicesPath)), { recursive: true });
    await writeFile(resolve(servicesPath), renderServices(registry), 'utf8');
  }
}

function parseArgs(argv) {
  const out = {
    registry: REGISTRY_PATH,
    cache: '.cache/services-health.json',
    report: 'SERVICES-TO-CHECK.md',
    limit: 15,
    force: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('-')) throw new Error(`${arg} требует значение`);
      return next;
    };
    if (arg === '--registry') out.registry = value();
    else if (arg === '--cache') out.cache = value();
    else if (arg === '--report') out.report = value();
    else if (arg === '--limit') out.limit = Number(value());
    else if (arg === '--force') out.force = true;
    else throw new Error(`Неизвестная опция: ${arg}`);
  }
  if (!Number.isFinite(out.limit) || out.limit < 0) throw new Error('--limit должен быть неотрицательным числом');
  return out;
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return {};
  }
}

export async function main(argv = process.argv.slice(2), deps = {}) {
  const args = parseArgs(argv);
  const registryPath = resolve(args.registry);
  const registry = await loadRegistry(registryPath);
  const cache = await readJson(resolve(args.cache));
  const linkedCache = await readJson(resolve(LINKED_CACHE_PATH));

  // Tests pass botProbe directly; the CLI creates the one session probe and
  // must always close it, even when the check throws, or Node stays open.
  let botProbe = deps.botProbe ?? null;
  let close = async () => {};
  if (deps.botProbe === undefined) {
    const factory = deps.createProbe ?? createSessionBotProbe;
    const handle = await factory();
    botProbe = handle.probe;
    close = handle.close;
  }
  let result;
  try {
    result = await checkServices({
      registry, cache, linkedCache, limit: args.limit, force: args.force,
      botProbe, now: deps.now, log: (line) => console.log(`  ${line}`),
    });
  } finally {
    await close();
  }

  const errors = validateRegistry(result.registry);
  if (errors.length) {
    for (const error of errors) console.error(`  ${error}`);
    throw new Error(`реестр не прошёл проверку: ${errors.length}`);
  }

  // The committed file lives at the repo root; a custom --registry keeps its
  // run isolated and does not touch the repo's SERVICES.md.
  const atDefault = registryPath === resolve(REGISTRY_PATH);
  await saveCheckState(result, {
    registryPath,
    cachePath: args.cache,
    reportPath: args.report,
    needsHuman: result.needsHuman,
    servicesPath: atDefault ? fileURLToPath(new URL('../SERVICES.md', import.meta.url)) : undefined,
  });

  console.log(`проверено: ${result.checked}, с ошибкой: ${result.failed}, ждут человека: ${result.needsHuman.length}`);
  for (const item of result.needsHuman) {
    console.log(`  ${item.id}: ${item.reason}`);
    const action = agentActionFor(item);
    if (action) console.log(action);
  }
  if (result.needsHuman.length) console.log(`Список: ${args.report}`);
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Ошибка: ${error.message}`);
    process.exit(1);
  });
}
