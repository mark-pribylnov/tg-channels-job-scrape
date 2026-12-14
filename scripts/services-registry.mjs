// The services registry: load, validate, and (Task 6) render SERVICES.md.
// data/services.json is the machine source of truth; SERVICES.md is generated
// from it, so nothing here may depend on the current date.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { normalizeServiceUrl } from './services-signals.mjs';

export const REGISTRY_PATH = fileURLToPath(new URL('../data/services.json', import.meta.url));

export const CATEGORY_ORDER = [
  'boards',
  'ai-search',
  'resume',
  'salary',
  'interview',
  'community',
  'relocation',
  'posting',
  'other',
];

export const STATUSES = ['candidate', 'verified', 'rejected', 'stale', 'dead'];

// The same nine categories the seed registry carries; used to build a skeleton
// registry when find-services runs before data/services.json exists.
export const CATEGORIES = [
  { id: 'boards', label: 'Доски и агрегаторы вакансий' },
  { id: 'ai-search', label: 'Поиск вакансий с ИИ и автоотклик' },
  { id: 'resume', label: 'Резюме: проверка и составление' },
  { id: 'salary', label: 'Зарплаты' },
  { id: 'interview', label: 'Подготовка к собеседованиям' },
  { id: 'community', label: 'Карьерные сообщества и менторинг' },
  { id: 'relocation', label: 'Релокация и визы' },
  { id: 'posting', label: 'Размещение вакансий' },
  { id: 'other', label: 'Другое' },
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const BOT_URL_RE = /^https:\/\/t\.me\/[A-Za-z][A-Za-z0-9_]{1,28}[Bb][Oo][Tt]$/;
const BOT_METHODS = new Set(['session', 'agent', 'hand']);
const CAN_POST = new Set(['resume', 'vacancy', 'both', 'none', 'unknown']);
const FOUND_IN_RES = [
  /^bio$/,
  /^post #\d+$/,
  /^pinned \(manual\)$/,
  /^chat \(manual\)$/,
  /^file \(manual\)$/,
];

// Render SERVICES.md from the registry. Deterministic by design: only
// checked/autoChecked dates appear, so the same registry gives the same bytes
// and `build --check` can gate a stale file.
function renderCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();
}

function renderSource(source) {
  const foundIn = String(source?.foundIn ?? '');
  const channel = source?.channel;
  const channelText = channel ? `[@${channel}](https://t.me/${channel})` : '';
  if (foundIn === 'bio') return channel ? `${channelText}, bio` : 'вручную, bio';
  const post = foundIn.match(/^post #(\d+)$/);
  if (post) {
    if (!channel) return `пост #${post[1]}`;
    const url = `https://t.me/${channel}/${post[1]}`;
    return `${channelText}, [пост: ${url}](${url})`;
  }
  if (foundIn === 'pinned (manual)') return 'вручную, закреп';
  if (foundIn === 'chat (manual)') return 'вручную, чат';
  if (foundIn === 'file (manual)') return 'вручную, файл';
  return channel ? `${channelText}, ${foundIn}` : `вручную, ${foundIn}`;
}

export function renderServices(data) {
  const services = Array.isArray(data?.services) ? data.services : [];
  const categories = Array.isArray(data?.categories) ? data.categories : [];
  const roles = Array.isArray(data?.roles) ? data.roles : [];
  const roleLabels = new Map();
  for (const role of roles) {
    if (role && typeof role.id === 'string' && typeof role.label === 'string' && !roleLabels.has(role.id)) {
      roleLabels.set(role.id, role.label);
    }
  }
  const renderRole = (service) => {
    const label = typeof service.role === 'string' ? roleLabels.get(service.role) : '';
    return renderCell(label && label.trim() ? label : '—');
  };
  const verified = services.filter((service) => service.status === 'verified');
  const closed = services.filter((service) => service.status === 'stale' || service.status === 'dead');
  const byId = (a, b) => a.id.localeCompare(b.id);

  const lines = [
    '# Сервисы для поиска работы',
    '',
    'Здесь собраны сервисы, которые помогают искать работу и откликаться: сайты и Telegram-боты.',
    'Вакансии и каналы живут в `channels.json`; это отдельный справочник.',
    '',
    '- «сайт» открывается в браузере, «бот» — ссылка ведёт в Telegram.',
    '- «Проверено человеком» — когда человек последний раз подтвердил, что сервис делает то, что',
    '  написано. «Автопроверка» — когда сайт или бот последний раз ответил. Даты обновляются сами,',
    '  кроме ручной проверки раз в 180 дней.',
    '- Список пополняется вручную один раз; дальше за ним следит `scripts/check-services.mjs`.',
    '',
    '## Как добавить',
    '',
    '1. `node scripts/find-services.mjs` — найти кандидатов.',
    '2. `node scripts/check-services.mjs` — проверить страницы и заполнить названия.',
    '3. `node scripts/mark-service.mjs <id> --ok` — подтвердить запись.',
    '4. `node scripts/build-services.mjs` — пересобрать этот файл.',
    '',
    'Закреплённые сообщения в публичном превью Telegram не помечены, поэтому сервис из закрепа',
    'добавляется вручную с `foundIn: "pinned (manual)"`.',
  ];

  for (const category of categories) {
    const rows = verified.filter((service) => service.category === category.id).sort(byId);
    if (rows.length === 0) continue;
    lines.push('', `## ${category.label}`, '');
    lines.push('| Сервис | Что делает | Роль | Источник | Проверено человеком | Автопроверка |');
    lines.push('|---|---|---|---|---|---|');
    for (const service of rows) {
      const kind = service.kind === 'bot' ? 'бот' : 'сайт';
      const sources = (service.sources ?? []).map(renderSource).join('; ');
      lines.push(`| [${renderCell(service.name)}](${service.url}) · ${kind} | ${renderCell(service.what)} | ${renderRole(service)} | ${renderCell(sources)} | ${service.checked || ''} | ${service.autoChecked || ''} |`);
    }
  }

  if (closed.length) {
    lines.push('', '## Устаревшие и закрытые', '');
    lines.push('| Сервис | Статус | Причина | Проверено человеком |');
    lines.push('|---|---|---|---|');
    for (const service of [...closed].sort(byId)) {
      const kind = service.kind === 'bot' ? 'бот' : 'сайт';
      const status = service.status === 'dead' ? 'закрыт' : 'устарел';
      lines.push(`| [${renderCell(service.name)}](${service.url}) · ${kind} | ${status} | ${renderCell(service.statusReason)} | ${service.checked || ''} |`);
    }
  }

  lines.push('', 'Машинный список: [data/services.json](data/services.json).', '');
  return lines.join('\n');
}

export async function loadRegistry(file = REGISTRY_PATH) {
  return JSON.parse(await readFile(file, 'utf8'));
}

export function validateRegistry(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['registry: expected an object'];
  if (data.version !== 1) errors.push(`registry: version must be 1, got ${data.version}`);

  const categories = Array.isArray(data.categories) ? data.categories : [];
  const categoryIds = new Set();
  for (const category of categories) {
    if (!category || typeof category.id !== 'string' || !category.id) {
      errors.push('registry: category without id');
      continue;
    }
    if (categoryIds.has(category.id)) errors.push(`duplicate category id: ${category.id}`);
    categoryIds.add(category.id);
  }

  const roleIds = new Set();
  if (data.roles !== undefined) {
    if (!Array.isArray(data.roles)) {
      errors.push('registry: roles must be an array');
    } else {
      for (const role of data.roles) {
        if (!role || typeof role !== 'object' || Array.isArray(role) || typeof role.id !== 'string' || !role.id.trim()) {
          errors.push('registry: role must be an object with a non-empty string id and label');
          continue;
        }
        if (roleIds.has(role.id)) errors.push(`duplicate role id: ${role.id}`);
        else roleIds.add(role.id);
        if (typeof role.label !== 'string' || !role.label.trim()) {
          errors.push(`role ${role.id}: label must be a non-empty string`);
        }
      }
    }
  }

  const services = Array.isArray(data.services) ? data.services : [];
  const ids = new Set();
  const urls = new Set();

  for (const service of services) {
    const id = service && typeof service.id === 'string' ? service.id : '(no id)';
    const fail = (message) => errors.push(`${id}: ${message}`);

    if (!service || typeof service !== 'object') {
      errors.push('registry: service must be an object');
      continue;
    }
    if (!ID_RE.test(id)) fail('id must match ^[a-z0-9][a-z0-9-]*$');
    if (ids.has(id)) fail('duplicate id');
    ids.add(id);

    if (service.kind !== 'website' && service.kind !== 'bot') fail('kind must be website or bot');
    if (typeof service.url !== 'string' || !service.url.startsWith('https://')) {
      fail('url must be an absolute https:// URL');
    } else if (service.kind === 'bot') {
      if (!BOT_URL_RE.test(service.url)) fail('bot url must be https://t.me/<handle>');
    }
    const normalized = normalizeServiceUrl(service.url);
    if (normalized) {
      const urlKey = `${service.kind}:${normalized.toLowerCase()}`;
      if (urls.has(urlKey)) fail('duplicate url');
      urls.add(urlKey);
    }

    if (service.category !== undefined && !categoryIds.has(service.category)) {
      fail(`unknown category ${service.category}`);
    }

    if (service.linkedChannel !== undefined && typeof service.linkedChannel !== 'string') {
      fail('linkedChannel must be a string');
    }
    if (service.lastPostAt !== undefined && (typeof service.lastPostAt !== 'string' || (service.lastPostAt !== '' && !DATE_RE.test(service.lastPostAt)))) {
      fail('lastPostAt must be empty or YYYY-MM-DD');
    }
    if (service.postsPerMonth !== undefined && service.postsPerMonth !== null && (!Number.isInteger(service.postsPerMonth) || service.postsPerMonth < 0)) {
      fail('postsPerMonth must be null or a non-negative integer');
    }
    if (service.role !== undefined) {
      if (typeof service.role !== 'string') fail('role must be a string');
      else if (service.role !== '' && !roleIds.has(service.role)) fail(`unknown role ${service.role}`);
    }

    const needsWhat = ['verified', 'stale', 'dead'].includes(service.status);
    if (typeof service.what !== 'string') fail('what must be a string');
    else {
      if (service.what.length > 200) fail('what must be at most 200 characters');
      if (needsWhat && !service.what.trim()) fail('what must not be empty');
    }

    if (!Array.isArray(service.sources) || service.sources.length === 0) {
      fail('sources: at least one source is required');
    } else {
      for (const source of service.sources) {
        if (!source || typeof source.foundIn !== 'string' || !FOUND_IN_RES.some((re) => re.test(source.foundIn))) {
          fail(`source has an unknown foundIn: ${source?.foundIn}`);
        }
        if (source && source.channel !== null && source.channel !== undefined && typeof source.channel !== 'string') {
          fail('source channel must be a string or null');
        }
      }
    }

    if (typeof service.checked !== 'string' || (service.checked !== '' && !DATE_RE.test(service.checked))) {
      fail('checked must be empty or YYYY-MM-DD');
    } else if (service.checked === '' && ['verified', 'stale', 'dead'].includes(service.status)) {
      fail('checked is required for verified, stale and dead');
    }

    if (typeof service.autoChecked !== 'string' || (service.autoChecked !== '' && !DATE_RE.test(service.autoChecked))) {
      fail('autoChecked must be empty or YYYY-MM-DD');
    }

    if (!STATUSES.includes(service.status)) {
      fail(`status must be one of ${STATUSES.join(', ')}`);
    } else if (['rejected', 'stale', 'dead'].includes(service.status)) {
      if (typeof service.statusReason !== 'string' || !service.statusReason.trim()) {
        fail('statusReason is required for rejected, stale and dead');
      }
    }

    if (service.price && (typeof service.price !== 'string' || !/\(\d{4}-\d{2}-\d{2}\)$/.test(service.price))) {
      fail('price date is missing: a non-empty price must end with (YYYY-MM-DD)');
    }

    // A bot check is optional; older entries have no botCheck at all. Unknown
    // keys are tolerated so a future field cannot freeze the whole registry.
    if (service.botCheck !== undefined) {
      const check = service.botCheck;
      if (!check || typeof check !== 'object' || Array.isArray(check)) {
        fail('botCheck must be an object');
      } else {
        for (const key of ['at', 'replyAt']) {
          if (check[key] !== undefined && (typeof check[key] !== 'string' || (check[key] !== '' && !DATE_RE.test(check[key])))) {
            fail(`botCheck.${key} must be empty or YYYY-MM-DD`);
          }
        }
        if (check.answered !== undefined && check.answered !== null && typeof check.answered !== 'boolean') {
          fail('botCheck.answered must be a boolean or null');
        }
        if (check.method !== undefined && !BOT_METHODS.has(check.method)) {
          fail('botCheck.method must be one of session, agent, hand');
        }
        if (check.canPost !== undefined && !CAN_POST.has(check.canPost)) {
          fail('botCheck.canPost must be one of resume, vacancy, both, none, unknown');
        }
        for (const key of ['reply', 'reason']) {
          if (check[key] !== undefined && (typeof check[key] !== 'string' || check[key].length > 200)) {
            fail(`botCheck.${key} must be a string of at most 200 characters`);
          }
        }
      }
    }
  }

  return errors;
}
