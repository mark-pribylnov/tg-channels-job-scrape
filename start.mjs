#!/usr/bin/env node
// Telegram channel -> AI-ready dataset.
// One command: fetch posts and save Markdown cards.
// Reads the public web preview (t.me/s/<channel>) — no API keys, no dependencies.
//
// Usage:
//   node start.mjs <channel> [count|all] [--out DIR] [--delay MS] [--fresh]
//
//   node start.mjs workvc
//   node start.mjs workvc 300
//   node start.mjs workvc all
//   node start.mjs https://t.me/jobsdevby 200
//
// Output (one file per channel per run, dated):
//   results/<channel>_<YYYY-MM-DD>.md      <- the file to give to an AI
// If a file for today already exists, the run adds _HHMM so nothing is lost.
// A single result stays a flat file; once a channel has two or more runs,
// they all move into results/<channel>/.
//
// Long runs: every page is appended to results/.partial/<channel>.* on disk.
// Ctrl+C stops after the current page, writes a _partial snapshot and exits;
// running the same command again resumes from the saved cursor. --fresh
// discards the saved progress and starts over.

import { mkdir, writeFile, access, appendFile, readFile, readdir, unlink, rmdir, stat, rename } from 'node:fs/promises';
import { join, resolve, dirname, basename, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { channelRefFromInput, inviteFolderKey, loadNotReadYet, notReadYetIndex } from './scripts/invites.mjs';
import { classifyPost, jobCounts } from './scripts/job-filter.mjs';
import { login as telegramLogin, loginQr as telegramLoginQr } from './scripts/telegram-client.mjs';
import { NO_CREDENTIALS, NO_SESSION, cachePath, connect, createClientApi, credentials, hasSession, readCache, writeCache } from './scripts/telegram-client.mjs';
import { createInviteSource, createPublicGroupSource } from './scripts/telegram-source.mjs';
import { buildEndBanner, runGate, servicesRegistryExists } from './scripts/service-gate.mjs';
import { checkChannelHealth } from './scripts/check-channels-health.mjs';
import { decodeEntities, expandPostLinks, toPlainText } from './scripts/post-links.mjs';

const DEFAULT_DELAY = 800;
const POST_LINKS_CACHE = join('.cache', 'post-links');
const HEADERS = {
  'user-agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ONE_MODE_ERROR = 'Используйте один режим: либо канал, либо --list channels.json [сколько].';
const CHANNEL_RE = /^[a-z0-9_]{4,}$/i;
const SHARE_LINK_RE = /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/share(?:[/?#]|$)/i;
const BAD_SHAPE = 'Файл списка должен быть массивом ссылок t.me/<канал> или объектом с полем channels.';

function usage() {
  return `Качает посты Telegram-канала — публичного, публичной группы без веб-превью или закрытого — и делает файл, готовый для ИИ.
Один канал — Markdown-файл. Список каналов — папка Markdown-файлов для агента.

  node start.mjs <канал> [сколько|all] [--out папка] [--delay мс] [--fresh]
  node start.mjs <канал> --days 90 | --since 2026-09-13 [--out папка]
  node start.mjs --list <файл> [сколько] [--days N | --since ГГГГ-ММ-ДД] [--role роли]
  node start.mjs --all [сколько] [--days N | --since ГГГГ-ММ-ДД] [--role роли]
  node start.mjs --all [сколько] [--days N | --since ГГГГ-ММ-ДД] [--role роли] --no-results

  <канал>   @name, name, t.me/name, t.me/s/name или полная ссылка
  [сколько] число последних постов (по умолчанию 100) или "all" — все посты одного канала
  <файл>    JSON-список: массив ссылок или групп {role|source, channels}.
            channels.json уже лежит в репозитории; channels.example.json — образец формата.
            sources хранит происхождение каналов для scripts/extract-telegram-links.mjs;
            start.mjs это поле не читает. Принимается только JSON; .txt не читаются.

Примеры:
  node start.mjs workvc
  node start.mjs workvc 300
  node start.mjs workvc all
  node start.mjs progjob --since 2026-09-13
  node start.mjs --list channels.json
  node start.mjs --list channels.json 200 --out dumps
  node start.mjs --all --days 90
  node start.mjs --all --role backend,qa
  node start.mjs --role backend --days 90
  node start.mjs hcareers_jobs 100 --links
  node start.mjs --list channels.json 100 --links --links-fresh
  node start.mjs careerspace --job-flags
  node start.mjs --list channels.json --jobs-only
  node start.mjs --role frontend,junior --days 30 --jobs-only --no-service-check
  node start.mjs front_end_jobs --days 30 --jobs-only

Один канал (один файл):
  results/<канал>_<ГГГГ-ММ-ДД>.md      — главный файл для ИИ
  Если файлов у канала больше одного, все они лежат в results/<канал>/.

Список каналов (только Markdown, новая папка на каждый запуск):
  results/<ГГГГ-ММ-ДД_ЧЧММ>/<канал>.md
  После скачивания скрипт сам собирает таблицы вакансий в той же папке:
  results/<ГГГГ-ММ-ДД_ЧЧММ>/0_RESULTS.json, 0_RESULTS.csv, 0_RESULTS.xlsx, 0_RESULTS.md и 0_RESULTS.log.
  Он печатает «Собираю таблицы вакансий…», «читаю посты…», «отбираю вакансии…»,
  «создаю 0_RESULTS.json», «создаю таблицу для Google Sheets (0_RESULTS.csv)»,
  «создаю таблицу 0_RESULTS.xlsx», «создаю таблицу 0_RESULTS.md» и «готово: N строк → папка».
  0_RESULTS.xlsx — та же таблица на трёх вкладках («Вакансии», «Не вакансии», «Резюме»)
  с готовыми фильтрами по столбцам для Google Sheets: на каждой вкладке свой фильтр,
  можно оставить только Фронтенд / Frontend, middle, Удалённо.
  Ход отбора с датой и временем пишется в 0_RESULTS.log. Прерванный запуск таблицы не собирает.
  Отключить сбор таблиц: --no-results.
  Ошибочный канал не останавливает остальные. В конце печатается папка для агента.
  Используйте один режим: либо канал, либо --list. "all" для списка не принимается.
  --all означает все каналы из channels.json; с именем канала его не пишут —
  для всего архива одного канала: node start.mjs <канал> all.

Закрытые каналы (ссылка-приглашение t.me/+…, telegram.me/+…, t.me/joinchat/…):
  Закрытые каналы читаются с вашего аккаунта (MTProto); вход нужен один раз.
  node start.mjs --login
  node start.mjs --login-qr
  node start.mjs "https://t.me/+pK3bY69vzClkZDdi" 100
  node start.mjs "https://t.me/+pK3bY69vzClkZDdi" --days 7
  node start.mjs --all --join --days 7
  Для входа нужны TG_API_ID и TG_API_HASH из my.telegram.org; их можно
  сохранить один раз как переменные окружения Windows — см. README,
  раздел «Закрытые каналы».
  --login спрашивает телефон и код; --login-qr показывает QR-код, который вы
  сканируете в уже вошедшем в Telegram устройстве (Настройки → Устройства →
  Подключить устройство) — код по телефону вообще не нужен, если он не приходит.
  Сессия хранится вне репозитория: %LOCALAPPDATA%\auto-job-search\telegram.session,
  другой путь — переменная TG_SESSION_PATH.
  --join — единственная опция, которая меняет ваш аккаунт: она вступает в канал.
  Группы не вступаю: «это группа — не вступаю».
  Причины вместо постов: «нет сессии — node start.mjs --login»,
  «не участник — добавьте --join или вступите вручную»,
  «заявка отправлена, нужно одобрение админа»,
  «Telegram просит подождать N с».
  В --list/--all ссылка без сессии пропускается, код выхода остаётся 0.
  Файлы такие же: results/invite_<id канала>/, в карточке — ссылка t.me/c/<id>/<номер>.

Публичные группы без веб-превью (@front_end_jobs, t.me/front_end_jobs):
  Сначала пробуется веб-превью; если постов нет и есть вход, группа читается
  с вашего аккаунта по MTProto, без вступления. Ключи TG_API_ID/TG_API_HASH и
  сессия те же, что для закрытых каналов: один раз node start.mjs --login-qr
  (или --login).
  node start.mjs --role frontend,junior --days 30 --jobs-only --no-service-check
  node start.mjs front_end_jobs --days 30 --jobs-only
  Без входа группа пропускается: "@front_end_jobs — нет веб-превью; возможно,
  это публичная группа. Нужен вход: node start.mjs --login-qr (или --login),
  затем повторите запуск." В --list/--all это не ошибка, код выхода 0.
  Файл называется по имени группы, ссылки — t.me/<имя>/<номер>, в заголовке —
  # Источник: публичная группа (MTProto). Закрытые группы и вступление не поддерживаются.

--role выбирает группы {role, channels} из списка. Значение — слаг роли
через запятую, регистр не важен; опцию можно повторить. Без --list берётся
channels.json. Неизвестная роль — ошибка со списком доступных. В плоском
массиве ссылок и старом формате {source, channels} ролей нет. --role работает
только в режиме списка: для одного канала запускайте node start.mjs <канал> без
этой опции.

Роли: gamedev, qa, business-analysis, data-ai, frontend, backend, mobile,
devops, security, design, product, project, leadership, hr, marketing, content,
web3, onec-bitrix, embedded, junior, relocation, career-services, general-it,
other.

Опции:
  --list FILE   файл со списком каналов
  --login       войти в Telegram один раз и сохранить сессию для закрытых
                каналов по ссылке-приглашению (нужны TG_API_ID и TG_API_HASH)
  --login-qr    войти по QR-коду: показать код, который вы сканируете в уже
                вошедшем в Telegram устройстве (когда код по телефону не приходит)
  --join        вступить в закрытый канал, если аккаунт ещё не участник:
                единственная опция, которая меняет ваш аккаунт
  --all         все каналы из channels.json (то же, что --list channels.json)
  --role РОЛИ   только эти роли из списка: backend,qa,frontend (без --list — channels.json)
  --days N      все посты за последние N суток (период от момента запуска)
  --since ГГГГ-ММ-ДД  все посты с этой даты (00:00 UTC)
  --limit N     число последних постов (то же, что [сколько])
  --job-flags   добавить в каждый пост is_job, job_score и сигналы
  --jobs-only   то же и разделить файл на «Вакансии» и «Остальные посты»
  --out DIR     папка для файлов (по умолчанию results). Для списка это родитель новой папки.
  --delay MS    пауза между запросами страниц (по умолчанию ${DEFAULT_DELAY} мс)
  --fresh       начать заново, не продолжая с сохранённого места
  --no-service-check  не проверять сервисы и каналы перед запуском и не печатать баннер
  --no-results  не собирать таблицы 0_RESULTS.* после списка каналов
  --links       скачать текст вакансий по внешним ссылкам из постов
  --links-fresh перекачать ссылки заново, не брать из кеша (только с --links)
  --help        эта справка

Автоматическая свежесть каналов (channels.json):
  node scripts/check-channels-health.mjs [--limit N] [--force]
  node scripts/mark-channel.mjs <ссылка> --keep
  node scripts/mark-channel.mjs <ссылка> --drop --reason "почему"
  Проверяет каналы старше 30 дней (до 15 за запуск), после двух ошибок
  с разницей не меньше 24 часов пишет предложение в CHANNELS-TO-CHECK.md.
  UNVERIFIED (например, общая страница Contact) ошибкой не считается.
  Канал не удаляется автоматически: удаляет только человек командой --drop.

--job-flags и --jobs-only не выбрасывают посты: полный текст остаётся в файле.
--jobs-only ставит вакансии первыми, остальные посты — во вторую секцию.
Без флагов файл и вывод не меняются. С флагами печатается сводка
«Вакансии: X, остальные: Y». Резюме, кейсы и реклама сервиса не считаются
вакансиями: это вето, а не просто минус баллы. Правила и порог —
docs/manuals/job-filter.md.

--days/--since взаимоисключающие: не сочетаются друг с другом, с числом постов,
"all" и --limit. Они заменяют число постов — выберите что-то одно.
Если в выбранном периоде постов нет, печатается "@канал — нет постов за <период>."
и запуск продолжается. Если пусто во всех каналах списка, после "Готово:"
печатается одна строка "Итог: ... постов не было ни в одном из N каналов."

Ссылки-вакансии (--links):
  В постах-подборках вакансии часто стоят ссылками на другие сайты, и текста
  вакансии в самом посте нет. --links скачивает страницу по такой ссылке —
  один переход, без перехода по ссылкам внутри страницы — и дописывает в
  карточку раздел «Ссылки-вакансии»: заголовок, итоговый url, компанию, город
  и очищенный текст страницы до 20 000 символов.
  Скачиваются ссылки на конкретные вакансии (hh.ru/vacancy/…, h.careers/job/…
  и другие известные сайты); t.me, сокращатели ссылок, профили соцсетей и
  страницы поиска пропускаются. Ссылки скачиваются по очереди с паузой --delay;
  число ссылок в посте не ограничено.
  Скачанное кешируется в .cache/post-links/ (папка вне git): повторный запуск
  берёт страницы из кеша и ничего не скачивает, отказ сайта (403/404, не HTML)
  тоже запоминается и печатается с причиной. --links-fresh перекачивает всё
  заново и работает только вместе с --links. Ошибка одной ссылки не роняет
  канал и не меняет код выхода. Без --links файлы не меняются.

Проверка сервисов (data/services.json):
  Сайты и боты старше 30 дней проверяются сами, раз в 180 дней нужно ваше
  подтверждение; список ждущих — SERVICES-TO-CHECK.md, отключает --no-service-check.
  Проверка идёт перед каждым запуском и печатает свой ход: заголовок «Проверка
  сервисов и каналов перед запуском», строки «зачем: …» (проверяем, что сайты,
  боты и каналы ещё живы, чтобы не тратить запуск на мёртвые источники) и
  «почему подтверждает человек: …»
  (автоматика видит только ответ страницы, поэтому раз в 180 дней нужно ваше
  подтверждение), строку на каждый сайт, канал и бота («проверяю сайт …»,
  «проверяю канал …») и итог «Проверка завершена: …».
  Для сервиса записываются связанный канал (linkedChannel), дата последнего поста
  (lastPostAt), число постов за месяц (postsPerMonth) и роль; задать роль вручную:
  node scripts/mark-service.mjs <id> --role <slug>. Контакты админа и рекламы каналом
  не считаются, если в той же фразе нет слова «канал». После --ok вопросы из связанного
  канала не возвращаются, пока не получено превью, скачанное позже даты подтверждения.

Прерывание и продолжение:
  Ctrl+C останавливает скрипт после текущей страницы и запоминает прогресс.
  Повтор той же команды продолжает прерванный канал. Для списка готовые каналы
  скачиваются снова в новую папку. --fresh начинает каналы этого режима заново.
  Прерванный запуск с --days/--since продолжает тот же период; если поменять период,
  канал начнётся заново.

В каждом посте сохраняется полный текст (источник истины) + подсказки
(должность, компания, зарплата, локация), просмотры, реакции, медиа,
контакты и ссылки. С --job-flags добавляются is_job, job_score и сигналы. Публичные каналы читаются через веб-превью t.me/s/<канал>.
Закрытые каналы без имени (только ссылка-приглашение) читаются с вашего
аккаунта после node start.mjs --login. Группы и чаты не читаются.`;
}

function normalizeChannel(input) {
  let s = String(input).trim();
  s = s.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  s = s.replace(/^(t\.me|telegram\.me|telegram\.dog)\//i, '');
  s = s.replace(/[?#].*$/, '');
  s = s.replace(/^s\//i, '');
  s = s.replace(/^@/, '');
  s = s.replace(/\/.*$/, '');
  return s.trim();
}

function readChannelList(text, options = {}) {
  const channels = [];
  const failures = [];
  const skipped = [];
  const ignored = [];
  const seen = new Map();
  const notReadYet = options.notReadYet instanceof Map ? options.notReadYet : new Map();
  const body = String(text).replace(/^\uFEFF/, '');
  const wanted = (options.roles ?? [])
    .map((role) => String(role).trim().toLowerCase())
    .filter(Boolean);
  const available = new Map();
  let sawRole = false;

  let data;
  try {
    data = JSON.parse(body);
  } catch (err) {
    throw new Error(`Файл списка должен быть корректным JSON: ${err.message}`);
  }

  const entries = [];
  const collect = (item) => {
    if (typeof item === 'string') {
      if (!wanted.length) entries.push(item);
    } else if (item && typeof item === 'object' && Array.isArray(item.channels)) {
      const role = typeof item.role === 'string' ? item.role.trim() : '';
      if (role) {
        sawRole = true;
        if (!available.has(role.toLowerCase())) available.set(role.toLowerCase(), role);
      }
      if (wanted.length && (!role || !wanted.includes(role.toLowerCase()))) return;
      entries.push(...item.channels);
    } else if (!wanted.length) {
      entries.push(item);
    }
  };

  if (Array.isArray(data)) {
    for (const item of data) collect(item);
  } else if (data && typeof data === 'object' && Array.isArray(data.channels)) {
    collect(data);
  } else {
    throw new Error(BAD_SHAPE);
  }

  if (wanted.length) {
    if (!sawRole) {
      throw new Error('В файле списка нет групп с полем role. --role работает только со списком вида {role, channels}.');
    }
    const unknown = wanted.filter((role) => !available.has(role));
    if (unknown.length) {
      const label = unknown.length === 1
        ? `Неизвестная роль: ${unknown[0]}.`
        : `Неизвестные роли: ${unknown.join(', ')}.`;
      throw new Error(`${label} Доступные роли: ${[...available.values()].join(', ')}.`);
    }
  }


  for (const entry of entries) {
    if (typeof entry !== 'string') {
      failures.push({
        raw: JSON.stringify(entry),
        reason: 'Элемент списка должен быть строкой-ссылкой на канал.',
      });
      continue;
    }
    const raw = entry.trim();
    if (!raw) continue;
    if (SHARE_LINK_RE.test(raw)) {
      ignored.push({ raw, reason: 'ссылка «Поделиться», не канал' });
      continue;
    }
    const ref = channelRefFromInput(raw, notReadYet);
    if (!ref) {
      failures.push({ raw, reason: `Не похоже на имя канала: "${raw}". Пример: workvc` });
      continue;
    }
    if (ref.kind === 'invite' && ref.group) {
      ignored.push({ raw, reason: 'группа — не вступаю (evidence/invites-not-read-yet.json)' });
      continue;
    }
    const name = ref.kind === 'invite' ? ref.url : ref.handle;
    const key = `${ref.kind}:${(ref.kind === 'invite' ? ref.hash : ref.handle).toLowerCase()}`;
    if (seen.has(key)) {
      skipped.push({ raw, kind: ref.kind, name: seen.get(key) });
      continue;
    }
    seen.set(key, name);
    channels.push(
      ref.kind === 'invite'
        ? { kind: 'invite', hash: ref.hash, url: ref.url, raw }
        : { kind: 'public', name: ref.handle, raw },
    );
  }

  return { channels, failures, skipped, ignored };
}

function parseDays(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new Error('--days требует целое число дней больше нуля. Пример: --days 90');
  }
  const days = Number(value);
  if (!Number.isInteger(days) || days <= 0) {
    throw new Error('--days требует целое число дней больше нуля. Пример: --days 90');
  }
  return days;
}

function parseSince(value) {
  const since = String(value);
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(since) ? Date.parse(`${since}T00:00:00Z`) : NaN;
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== since) {
    throw new Error('--since требует дату в формате ГГГГ-ММ-ДД. Пример: --since 2026-09-13');
  }
  return since;
}

// Russian plural form for "день": 1 день, 2 дня, 5 дней, 21 день, 11 дней.
function pluralWord(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function daysWord(n) {
  return pluralWord(n, 'день', 'дня', 'дней');
}

function postsWord(n) {
  return pluralWord(n, 'пост', 'поста', 'постов');
}

function resolveWindow({ days, since }, nowMs = Date.now()) {
  if (days !== null && days !== undefined) {
    return {
      key: `days:${days}`,
      cutoffMs: nowMs - days * 86400000,
      label: `последние ${days} ${daysWord(days)}`,
      phrase: `за последние ${days} ${daysWord(days)}`,
    };
  }
  if (since !== null && since !== undefined) {
    return {
      key: `since:${since}`,
      cutoffMs: Date.parse(`${since}T00:00:00Z`),
      label: `с ${since}`,
      phrase: `с ${since}`,
    };
  }
  return null;
}

function parseArgs(argv) {
  const out = {
    channel: '',
    count: null,
    all: false,
    days: null,
    since: null,
    allChannels: false,
    outDir: 'results',
    delay: DEFAULT_DELAY,
    help: false,
    fresh: false,
    links: false,
    linksFresh: false,
    login: false,
    loginQr: false,
    join: false,
    listPath: null,
    roles: [],
    jobFlags: false,
    jobsOnly: false,
    noServiceCheck: false,
    noResults: false,
  };
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--all') out.allChannels = true;
    else if (a === '--days') out.days = parseDays(argv[++i]);
    else if (a === '--since') out.since = parseSince(argv[++i]);
    else if (a === '--fresh') out.fresh = true;
    else if (a === '--links') out.links = true;
    else if (a === '--links-fresh') out.linksFresh = true;
    else if (a === '--login') out.login = true;
    else if (a === '--login-qr') out.loginQr = true;
    else if (a === '--join') out.join = true;
    else if (a === '--job-flags') out.jobFlags = true;
    else if (a === '--jobs-only') out.jobsOnly = true;
    else if (a === '--no-service-check') out.noServiceCheck = true;
    else if (a === '--no-results') out.noResults = true;
    else if (a === '--limit') out.count = Number(argv[++i]);
    else if (a === '--list') {
      const path = argv[++i];
      if (!path || path.startsWith('-')) throw new Error('--list требует путь к JSON-файлу со списком каналов.');
      if (!/\.json$/i.test(path)) {
        throw new Error(`--list принимает только JSON-файл (.json): ${path}`);
      }
      out.listPath = path;
    } else if (a === '--out' || a === '-o') out.outDir = argv[++i] ?? '';
    else if (a === '--delay') out.delay = Number(argv[++i]);
    else if (a === '--role') {
      const value = argv[++i];
      if (!value || value.startsWith('-')) throw new Error('--role требует название роли. Пример: --role backend,qa');
      const roles = value.split(',').map((role) => role.trim().toLowerCase()).filter(Boolean);
      if (roles.length === 0) throw new Error('--role требует название роли. Пример: --role backend,qa');
      out.roles.push(...roles);
    } else if (a.startsWith('-')) throw new Error(`Неизвестная опция: ${a}`);
    else positional.push(a);
  }

  out.roles = [...new Set(out.roles)];
  if (out.jobsOnly) out.jobFlags = true;

  if (out.linksFresh && !out.links) {
    throw new Error('--links-fresh работает только вместе с --links.');
  }

  if (out.allChannels) {
    if (out.listPath) throw new Error('--all уже означает все каналы из channels.json; --list не нужен.');
    out.listPath = 'channels.json';
    if (positional.length > 1) throw new Error(ONE_MODE_ERROR);
    if (positional.length === 1) {
      if (!/^\d+$/.test(positional[0])) {
        throw new Error('--all означает все каналы из channels.json. Для всего архива одного канала: node start.mjs <канал> all.');
      }
      out.count = Number(positional[0]);
    }
  } else if (out.listPath) {
    if (out.all || positional.length > 1) throw new Error(ONE_MODE_ERROR);
    if (positional.length === 1) {
      if (!/^\d+$/.test(positional[0])) throw new Error(ONE_MODE_ERROR);
      out.count = Number(positional[0]);
    }
  } else if (out.roles.length) {
    if (positional.length > 1) throw new Error(ONE_MODE_ERROR);
    if (positional.length === 1) {
      if (!/^\d+$/.test(positional[0])) {
        throw new Error('--role выбирает роли из списка каналов. Для одного канала роли не нужны: node start.mjs <канал>.');
      }
      out.count = Number(positional[0]);
    }
    out.listPath = 'channels.json';
    out.allChannels = true;
  } else {
    out.channel = positional[0] ?? '';
    const second = positional[1];
    if (second !== undefined) {
      if (/^(all|все)$/i.test(second)) out.all = true;
      else out.count = Number(second);
    }
  }

  if (out.days !== null && out.since !== null) throw new Error('Выберите один период: --days или --since.');
  if ((out.days !== null || out.since !== null) && (out.all || out.count !== null)) {
    throw new Error('--days/--since заменяют число постов: уберите число или all.');
  }

  if (out.count !== null && (!Number.isFinite(out.count) || out.count <= 0)) {
    throw new Error('Количество постов должно быть положительным числом (или "all").');
  }
  if (!Number.isFinite(out.delay) || out.delay < 0) {
    throw new Error('--delay должен быть числом миллисекунд.');
  }
  if (!out.outDir) throw new Error('--out не может быть пустым.');
  return out;
}

// ---------- HTML -> data ----------

// The public preview carries the channel bio next to the posts: one HTML we
// already have. Pinned messages are not marked there, so this reads the bio
// only; a pin is added to the services registry by hand.
function parseChannelMeta(html) {
  const title = decodeEntities(html.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? '');
  const bioHtml = html.match(/<div class="tgme_channel_info_description">([\s\S]*?)<\/div>/)?.[1] ?? '';
  return { title, description: toPlainText(bioHtml) };
}

// results/.cache/channels.json is the bio the run saw, shared by later mining.
// It is a merge, never an overwrite: a failed page must not erase a bio that an
// earlier run captured.
async function saveChannelMeta(outDir, channel, { title = '', description = '' } = {}) {
  const file = join(outDir, '.cache', 'channels.json');
  let saved = {};
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed;
  } catch {
    saved = {};
  }
  const key = `https://t.me/${channel}`;
  const previous = saved[key] ?? {};
  saved[key] = {
    ...previous,
    title: title || previous.title || '',
    description: description || previous.description || '',
    savedAt: new Date().toISOString(),
  };
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(saved, null, 2)}\n`);
}

function parsePosts(html) {
  const posts = [];
  for (const block of html.split('js-widget_message_wrap').slice(1)) {
    const id = block.match(/data-post="[^"/]+\/(\d+)"/)?.[1];
    if (!id) continue;

    const iso = block.match(/<time datetime="([^"]+)"/)?.[1] ?? '';
    const raw = block.match(/js-message_text[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '';
    const text = toPlainText(raw);

    const views = block.match(/tgme_widget_message_views[^>]*>([^<]+)</)?.[1]?.trim() ?? '';

    const reactions = [...block.matchAll(/<span class="tgme_reaction">([\s\S]*?)<\/span>/g)]
      .map((m) => toPlainText(m[1]))
      .map((t) => {
        const mm = t.match(/^([\s\S]*?)(\d[\d.,]*[KkMm]?)$/);
        return mm ? { emoji: mm[1].trim(), count: mm[2] } : null;
      })
      .filter(Boolean);

    const media = ['photo', 'video', 'document', 'voice', 'audio', 'sticker', 'poll', 'location']
      .filter((kind) => block.includes(`tgme_widget_message_${kind}`));

    const links = [...new Set(
      [...raw.matchAll(/href="([^"]+)"/g)]
        .map((m) => decodeEntities(m[1]))
        .filter((h) => /^(https?:|tg:)/i.test(h)),
    )];

    // Anchor text per href, so link selection can tell «Откликнуться» from
    // «Читать». `links` keeps its shape and order.
    const linkTexts = {};
    for (const m of raw.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const href = decodeEntities(m[1]);
      if (/^(https?:|tg:)/i.test(href) && !(href in linkTexts)) {
        linkTexts[href] = toPlainText(m[2]).trim();
      }
    }

    posts.push({ id: Number(id), iso, text, views, reactions, media, links, linkTexts });
  }
  return posts;
}

async function fetchPage(url) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, redirect: 'follow' });
      if (res.status === 429) {
        const wait = Number(res.headers.get('retry-after')) * 1000 || 5000 * attempt;
        console.log(`  Telegram ответил 429, ждём ${Math.round(wait / 1000)} с...`);
        await sleep(wait);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      if (attempt === 5) throw err;
      await sleep(1500 * attempt);
    }
  }
}

// ---------- hints ----------

const stripEmoji = (s) =>
  s
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D\u20E3]/gu, '')
    .replace(/^[\s:•▪►▶*·-]+/u, '')
    .replace(/\s+/g, ' ')
    .trim();

const isLocationLine = (l) =>
  /^(Удал[её]нка|Гибрид|Офис|Москва|Санкт-Петербург|Минск|Ессентуки)/i.test(l.trim());

const looksLikeSalary = (l) =>
  /(?:^|[,:(]\s*)(?:от|до|около|~)?\s*[\d$€£₽]/iu.test(l.trim());

const isSectionLine = (l) =>
  /^(?:🗞|💬|📩|⚖️|📌|❗|➖|•)/u.test(l.trim()) ||
  /(Что делать|Какие требования|Куда откликаться|Какие условия)/iu.test(l.trim());

// Explicit "Label: value" fields used by many channels (e.g. workayte).
// A label may start a line or be chained after other text on the same line.
const RE_LOCATION_LABEL = /(?:^|[\s.;,])(?:Локация|Город|Местоположение|Регион|Формат(?:\s+работы)?|Локация\s+работы)\s*[:：]\s*(.*)$/iu;
const RE_SALARY_LABEL = /(?:^|[\s.;,])(?:З\/?п|ЗП|Зарплата|Зарплатная\s+вилка|Оклад|Вознаграждение|Компенсация|Salary)\s*[:：]\s*(.*)$/iu;
const RE_COMPANY_LABEL = /(?:^|[\s.;,])(?:Компания|Работодатель|Company)\s*[:：]\s*(.*)$/iu;
const RE_TITLE_LABEL = /(?:^|[\s.;,])(?:Вакансия|Должность|Позиция|Title|Position)\s*[:：]\s*(.*)$/iu;

const RE_ANY_LABEL =
  /^\s*(?:Локация|Город|Местоположение|Регион|Формат(?:\s+работы)?|Локация\s+работы|З\/?п|ЗП|Зарплата|Зарплатная\s+вилка|Оклад|Вознаграждение|Компенсация|Salary|Компания|Работодатель|Company|Вакансия|Должность|Позиция|Title|Position|Контакты?|Занятость|График(?:\s+работы)?|Требования|Обязанности|Условия(?:\s+работы)?|Задачи|Мы|Предлагаем|От\s+Вас|Что\s+нужно|Что\s+мы|Кого\s+ищем|О\s+компании|О\s+проекте|Стек|Технологии|Требуется|Ищем|Нужен)\s*[:：]/iu;

const RE_TITLE_PREFIX = /^\s*(?:Вакансия|Должность|Позиция|Title|Position)\s*[:：]\s*/iu;
const RE_LABEL_ONLY = /^\s*(?:Вакансия|Должность|Позиция|Title|Position)\s*[:：]?\s*$/iu;

// A label that starts the next field inside the same value string.
const RE_NEXT_LABEL =
  /[\s,;]*(?:Локация|Город|Местоположение|Регион|Формат(?:\s+работы)?|Локация\s+работы|З\/?п|ЗП|Зарплата|Зарплатная\s+вилка|Оклад|Вознаграждение|Компенсация|Salary|Компания|Работодатель|Company|Контакты?|Занятость|График(?:\s+работы)?|Требования|Обязанности|Условия(?:\s+работы)?)\s*[:：].*$/iu;

const hasText = (s) => /[\p{L}\p{N}]/u.test(s);
const stripTitleLabel = (s) => s.replace(RE_TITLE_PREFIX, '').trim();
// Drop whole hashtag tokens; keep real words like "C#".
const stripHashtags = (s) =>
  s
    .split(/\s+/)
    .filter((tok) => tok && !/^[#＃]/u.test(tok))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
// Remove the '#' marker but keep hashtag words (for hashtag-only titles).
const unhash = (s) =>
  s
    .split(/\s+/)
    .map((tok) => tok.replace(/^[#＃]/u, ''))
    .filter((tok) => hasText(tok))
    .join(' ')
    .replace(/[,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function findLabel(lines, re) {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (!m) continue;
    const v = (m[1] || '').trim();
    if (v) return v;
    // Value on the next non-empty line, e.g. "Зарплата:\nот 150 000".
    for (let j = i + 1; j < lines.length; j++) {
      const n = lines[j].trim();
      if (n) return n;
    }
  }
  return '';
}

function cleanTitle(text) {
  let s = stripEmoji(text);
  s = s.split(/\s*—\s*/)[0];
  s = s.replace(/\s*\|\s*(?:от\s*)?[\d$€£₽].*$/u, '');
  s = s.replace(/\s*\|\s*(?:ЗП|зарплата|оклад).*$/iu, '');
  s = s.replace(/\s+/g, ' ').replace(/[.;,\s]+$/, '').trim();
  return s;
}

function cleanLocation(line) {
  if (!line) return '';
  let s = line.trim().replace(/^[•▪\-–—\s]+/u, '');
  s = s.split('.')[0];
  s = s.replace(/,\s*(?:от|до|около|~)?\s*[\d$€£₽].*$/u, '');
  s = s.replace(/,\s*(?:ЗП|зарплата|оклад).*$/iu, '');
  s = s.replace(/\s+/g, ' ').replace(/[,;]+$/, '').trim();
  return s;
}

// For "Label: value" fields: turn "#a #b" into "a, b", drop a trailing new field.
function cleanLabelValue(v) {
  let s = v.replace(/\s*[#＃]\s*/gu, ', ');
  s = s.replace(/(?:\s*,\s*)+/g, ', ').trim();
  s = s.replace(/^,\s*|,\s*$/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(RE_NEXT_LABEL, '').trim();
  s = s.replace(/^\s*г\.\s*/iu, '');          // "г. Москва" -> "Москва"
  s = s.replace(/\s*\.\s+.*$/u, '');          // "Москва. Возможна удалёнка" -> "Москва"
  s = s.replace(/[.;,\s]+$/u, '').trim();
  return s;
}

function cleanSalaryValue(v) {
  let s = v.replace(/\s+/g, ' ').replace(/^[•▪\-–—\s]+/u, '').trim();
  s = s.replace(RE_NEXT_LABEL, '').trim();    // "обсуждается Формат работы: ..." -> "обсуждается"
  s = s.replace(/[.;,\s]+$/u, '').trim();
  return s;
}

function extractSalary(lines) {
  const top = lines.filter((l) => l.trim()).slice(0, 6).join(' ');
  const m = top.match(
    /(?:от|до|около|~)?\s*\d[\d\s.,–—-]*\d\s*(?:₽|руб\.?|р\.?(?=\s|[,)]|$)|тыс\.?\s*(?:руб\.?|р\.?|₽)?|[kк](?=\s|[,.)]|$)|[$€])/iu,
  );
  if (m) return m[0].replace(/\s+/g, ' ').replace(/[.,\s]+$/, '').trim();
  if (/(?:ЗП|зарплата|оклад)\s*(?:обсужда\w*|по результатам|договорн\w*|сдел\w*)/iu.test(top)) return 'обсуждается';
  return '';
}

function blocksOf(lines) {
  const blocks = [];
  let cur = [];
  for (const raw of lines) {
    const t = raw.trim();
    if (t) cur.push(t);
    else if (cur.length) { blocks.push(cur); cur = []; }
  }
  if (cur.length) blocks.push(cur);
  return blocks;
}

const stripLeadingPhrases = (s) =>
  s.replace(/^(?:в\s+(?:нашу\s+)?команду|в\s+компанию|на\s+(?:роль|позицию|вакансию))\s+/iu, '').trim();

function analyze(text) {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => l.trim());

  // First block of text = probable title; stop at the first field label.
  let titleParagraph = '';
  if (i !== -1) {
    const parts = [];
    for (let k = i; k < lines.length; k++) {
      const l = lines[k].trim();
      if (!l) break;
      if (parts.length > 0 && (RE_ANY_LABEL.test(l) || isLocationLine(l) || looksLikeSalary(l) || isSectionLine(l))) break;
      parts.push(l);
    }
    titleParagraph = parts.join(' ');
  }

  // ----- title -----
  const titleLabelRaw = findLabel(lines, RE_TITLE_LABEL);
  const titleLabel = stripHashtags(cleanTitle(titleLabelRaw));
  const firstPara = stripHashtags(cleanTitle(titleParagraph));
  const firstLineIsLabel = i !== -1 && RE_ANY_LABEL.test(lines[i].trim());

  let title = '';
  if (titleLabel && !RE_LABEL_ONLY.test(titleLabel) && hasText(titleLabel)) {
    title = titleLabel;
  } else if (firstPara && !RE_LABEL_ONLY.test(firstPara) && !firstLineIsLabel && hasText(firstPara)) {
    title = firstPara;
  } else {
    // "Требуется: ..." / "Ищем ..." at the start of a line.
    for (const l of lines.slice(0, 15)) {
      const m = l.trim().match(/^(?:Требуется|Ищем|Ищу|Ищет|Ищут|Нужен|Ищется|Приглашаем)(?=\s|[:：]|$)\s*[:：]?\s*(.+)$/iu);
      if (m) {
        const t = stripHashtags(cleanTitle(m[1]));
        if (hasText(t)) { title = t; break; }
      }
    }
    // Same words in the middle of a line ("... в поисках \"Back-end разработчика\"").
    if (!title) {
      const m = text.match(/(?:требуется|ищем|ищу|ищет|ищут|в\s+поисках|приглашаем)\s+["«']?([^"»'\n.]{3,80})/iu);
      if (m) {
        const t = stripHashtags(cleanTitle(m[1]));
        if (hasText(t)) title = t;
      }
    }
    // First meaningful line of the following paragraphs (title after hashtags).
    if (!title) {
      for (const block of blocksOf(lines).slice(0, 4)) {
        const line = block[0];
        if (RE_ANY_LABEL.test(line) || isSectionLine(line)) continue;
        const t = stripHashtags(cleanTitle(line));
        if (hasText(t)) { title = t; break; }
      }
    }
    if (!title) title = unhash(stripTitleLabel(titleLabelRaw || titleParagraph));
  }
  title = stripLeadingPhrases(title);
  title = title.replace(/\s+/g, ' ').replace(/[.;,\s]+$/, '').trim();

  // ----- company -----
  let company = cleanLabelValue(findLabel(lines, RE_COMPANY_LABEL));
  if (!company) {
    const dashParts = titleParagraph.split(/\s+—\s*/);
    if (dashParts.length > 1) {
      company = stripEmoji(dashParts.slice(1).join(' — ')).replace(/[.;,\s]+$/, '').trim();
    }
  }

  // ----- location -----
  let location = cleanLabelValue(findLabel(lines, RE_LOCATION_LABEL));
  if (!location) {
    const locationLine = lines.map((l) => l.trim()).find((l) => isLocationLine(l));
    location = cleanLocation(locationLine);
  }

  // ----- salary -----
  let salary = cleanSalaryValue(findLabel(lines, RE_SALARY_LABEL));
  if (!salary) salary = extractSalary(lines);

  return { title, company, salary, location };
}

function extractContacts(text) {
  const emails = [...new Set(text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])];
  const mentions = [
    ...new Set((text.match(/(?<![\w.])@[A-Za-z][A-Za-z0-9_]{4,31}/g) || [])),
  ];
  const phones = [
    ...new Set([
      ...(text.match(/\+\d[\d\s()-]{8,}\d/g) || []),
      ...(text.match(/\b8\s?\(\d{2,4}\)[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g) || []),
      ...(text.match(/\b8[\s-]\d{3}[\s-]\d{3}[\s-]\d{2}[\s-]\d{2}\b/g) || []),
    ]),
  ].map((p) => p.trim());

  return { phones, emails, mentions };
}

// ---------- rendering ----------

function fmtDate(iso) {
  if (!iso) return '??';
  return new Date(iso).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

function renderLinkedSection(entries) {
  const blocks = entries.map((entry, idx) => {
    const n = idx + 1;
    if (!entry.ok) {
      const reason = entry.reason || entry.status || 'не скачана';
      return `**Ссылка ${n}:** не скачана — ${reason}\n- url: ${entry.url}\n~~~~text\n${reason}\n~~~~`;
    }
    const meta = [`- url: ${entry.url}`];
    if (entry.finalUrl && entry.finalUrl !== entry.url) meta.push(`- итоговый url: ${entry.finalUrl}`);
    if (entry.company) meta.push(`- компания: ${entry.company}`);
    if (entry.location) meta.push(`- город: ${entry.location}`);
    const head = `**Ссылка ${n}: ${entry.title || 'без названия'}**`;
    return `${head}\n${meta.join('\n')}\n~~~~text\n${entry.text || '(текст не извлечён)'}\n~~~~`;
  });
  return `\n\n**Ссылки-вакансии:**\n\n${blocks.join('\n\n')}`;
}

function buildMarkdown({ channel, title, posts, mode, ref, hiddenPrehistory = false, links = false, jobFlags = false, jobsOnly = false, publicGroup = false }) {
  const isInvite = ref?.kind === 'invite';
  const withFlags = Boolean(jobFlags || jobsOnly);
  const counts = jobCounts(posts);

  const card = (p, idx, level) => {
    const lines = [
      `${level} ${idx + 1}. ${fmtDate(p.iso)} | #${p.id}`,
      `- url: ${p.url}`,
    ];
    if (p.views) lines.push(`- просмотры: ${p.views}`);
    if (p.reactions.length)
      lines.push(`- реакции: ${p.reactions.map((r) => `${r.emoji}${r.count}`).join(', ')}`);
    lines.push(`- медиа: ${p.media.length ? p.media.join(', ') : 'нет'}`);

    if (withFlags) {
      lines.push(`- is_job: ${p.job?.isJob ? 'да' : 'нет'}`);
      lines.push(`- job_score: ${p.job?.score ?? 0}`);
      lines.push(`- сигналы: ${p.job?.signals?.length ? p.job.signals.join(', ') : 'нет'}`);
    }

    if (p.hints.title) lines.push(`- подсказка.должность: ${p.hints.title}`);
    if (p.hints.company) lines.push(`- подсказка.компания: ${p.hints.company}`);
    lines.push(`- подсказка.зарплата: ${p.hints.salary || 'не указана'}`);
    lines.push(`- подсказка.локация: ${p.hints.location || 'не указана'}`);

    const contacts = [
      ...p.contacts.phones,
      ...p.contacts.emails,
      ...p.contacts.mentions,
    ];
    if (contacts.length) lines.push(`- контакты: ${contacts.join(', ')}`);
    if (p.links.length) lines.push(`- ссылки: ${p.links.join(', ')}`);

    const body = p.text || '(нет текста — только медиа/стикер)';
    const linked = links && p.linked?.length ? renderLinkedSection(p.linked) : '';
    return `${lines.join('\n')}\n\n**Текст (дословно):**\n~~~~text\n${body}\n~~~~${linked}`;
  };

  let cards;
  if (jobsOnly) {
    const jobs = posts.filter((p) => p.job?.isJob);
    const other = posts.filter((p) => !p.job?.isJob);
    const section = (heading, block) => (block ? `${heading}\n\n${block}` : heading);
    cards = [
      section(
        `## Вакансии (${jobs.length})`,
        jobs.map((p, idx) => card(p, idx, '###')).join('\n\n---\n\n'),
      ),
      section(
        `## Остальные посты (${other.length})`,
        other.map((p, idx) => card(p, jobs.length + idx, '###')).join('\n\n---\n\n'),
      ),
    ].join('\n\n---\n\n');
  } else {
    cards = posts.map((p, idx) => card(p, idx, '##')).join('\n\n---\n\n');
  }

  const head = [
    ...(isInvite
      ? [
          `# ${title || 'Закрытый канал'}`,
          '# Источник: закрытый канал (MTProto)',
          `# Ссылка: t.me/c/${ref.channelId}`,
          ...(hiddenPrehistory
            ? ['# Внимание: история до вступления скрыта — видно только то, что доступно аккаунту']
            : []),
        ]
      : [
          `# t.me/${channel}${title ? ` — ${title}` : ''}`,
          `# Ссылка: https://t.me/${channel}`,
          ...(publicGroup ? ['# Источник: публичная группа (MTProto)'] : []),
        ]),
    `# Дата парсинга: ${fmtDate(new Date().toISOString())}`,
    `# Постов: ${posts.length} (${mode})`,
    `# Диапазон: ${fmtDate(posts[0].iso)} → ${fmtDate(posts.at(-1).iso)}`,
    ...(withFlags ? [`# Вакансии: ${counts.jobs} из ${posts.length}`] : []),
    '',
    '## Как читать этот файл',
    '- «Текст (дословно)» — полный текст поста, источник истины.',
    '- «подсказка.*» — автоматический разбор, может ошибаться; проверяй по тексту.',
    '- «контакты» и «ссылки» вытащены из поста, могут дублировать текст.',
    '- Дата в заголовке карточки — время публикации (UTC).',
    ...(links
      ? ['- «Ссылки-вакансии» — текст страницы по ссылке из поста, скачанный один раз.']
      : []),
    ...(withFlags
      ? [
          '- «is_job» — автоматическая оценка: вакансия или нет; проверяй по тексту.',
          '- «job_score» и «сигналы» — почему фильтр так решил.',
        ]
      : []),
    '',
    '---',
    '',
  ].join('\n');

  return `${head}${cards}\n`;
}

// ---------- main ----------

const exists = (p) => access(p).then(() => true).catch(() => false);
const rmQuiet = (p) => unlink(p).catch(() => {});

async function clearCheckpoint(paths) {
  await rmQuiet(paths.posts);
  await rmQuiet(paths.state);
}

const noPreviewMessage = (channel) =>
  `Нет доступа: у @${channel} нет веб-превью. Возможно, это публичная группа — ` +
  'войдите: node start.mjs --login-qr (или --login), затем повторите команду.';

const noPreviewSkip = (channel) =>
  `@${channel} — нет веб-превью; возможно, это публичная группа. ` +
  'Нужен вход: node start.mjs --login-qr (или --login), затем повторите запуск.';

function skippedPublicGroup(singleReason, batchReason) {
  const err = new Error(singleReason);
  err.skipInBatch = batchReason;
  return err;
}

// Public groups are read only with a real account. The check is made before
// connecting, so a run without keys or a session stays completely offline.
async function openPublicGroupForRun(handle, getApi, env = process.env) {
  if (!hasSession(env)) {
    throw skippedPublicGroup(noPreviewMessage(handle), noPreviewSkip(handle));
  }
  if (!credentials(env)) {
    throw skippedPublicGroup(NO_CREDENTIALS, NO_CREDENTIALS);
  }
  const api = await getApi();
  return createPublicGroupSource({ api, handle });
}

function postUrl(ref, postId) {
  if (ref && typeof ref === 'object' && ref.kind === 'invite') {
    return `https://t.me/c/${ref.channelId}/${postId}`;
  }
  const handle = ref && typeof ref === 'object' ? ref.handle : ref;
  return `https://t.me/${handle}/${postId}`;
}

function decorate(rawPosts, ref) {
  return rawPosts.map((p) => {
    const hints = analyze(p.text);
    return {
      ...p,
      url: postUrl(ref, p.id),
      hints,
      contacts: extractContacts(p.text),
      job: classifyPost({ text: p.text, links: p.links, hints }),
    };
  });
}

async function writeOutputs(base, { channel, title, posts, mode, ref, hiddenPrehistory, links = false, jobFlags, jobsOnly, publicGroup = false }) {
  await writeFile(
    `${base}.md`,
    buildMarkdown({ channel, title, posts, mode, ref, hiddenPrehistory, links, jobFlags, jobsOnly, publicGroup }),
    'utf8',
  );
}

// Date and time of the local clock: the owner looks for a run by the clock on
// the wall, not by UTC.
function localStamp(now) {
  const pad = (n) => String(n).padStart(2, '0');
  return {
    ymd: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    hm: `${pad(now.getHours())}${pad(now.getMinutes())}`,
  };
}

async function pickBase(outDir, channel, now, existsFn = exists) {
  const folder = join(outDir, channel);
  const taken = async (name) =>
    (await existsFn(join(outDir, `${name}.md`))) ||
    (await existsFn(join(folder, `${name}.md`)));
  const { ymd, hm } = localStamp(now);
  const plain = `${channel}_${ymd}`;
  let name = plain;
  if (await taken(name)) {
    name = `${channel}_${ymd}_${hm}`;
    for (let n = 2; await taken(name); n++) name = `${channel}_${ymd}_${hm}_${n}`;
  }
  return join(outDir, name);
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function channelFileRe(channel) {
  return new RegExp(
    `^${escapeRe(channel)}_\\d{4}-\\d{2}-\\d{2}(?:_\\d{4}(?:_\\d+)?)?(?:_partial)?\\.md$`,
  );
}

async function findChannelResults(outDir, channel) {
  const re = channelFileRe(channel);
  let entries;
  try {
    entries = await readdir(outDir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isFile() && re.test(entry.name))
    .map((entry) => join(outDir, entry.name));
}

async function organizeChannelResults(outDir, channel) {
  const folder = join(outDir, channel);
  const files = await findChannelResults(outDir, channel);
  if (files.length < 2 && !(await exists(folder))) return { folder: null, moved: [] };
  await mkdir(folder, { recursive: true });
  const moved = [];
  for (const file of files) {
    const target = join(folder, basename(file));
    await rename(file, target);
    moved.push(target);
  }
  return { folder, moved };
}

async function pickRunFolder(parent, now, existsFn = exists) {
  const { ymd, hm } = localStamp(now);
  const base = join(parent, `${ymd}_${hm}`);
  if (!(await existsFn(base))) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = join(parent, `${ymd}_${hm}_${n}`);
    if (!(await existsFn(candidate))) return candidate;
  }
  throw new Error(`Нет свободной папки для запуска: ${base}`);
}

async function removePartials(outDir, channel) {
  for (const dir of [outDir, join(outDir, channel)]) {
    try {
      for (const f of await readdir(dir)) {
        if (f.startsWith(`${channel}_`) && f.includes('_partial.')) await rmQuiet(join(dir, f));
      }
    } catch {
      // dir may not exist yet
    }
  }
}

// Progress checkpoint: hidden folder, one set of files per channel.
function checkpointPaths(outDir, channel, kind = 'single') {
  const dir = join(outDir, '.partial');
  const suffix = kind === 'batch' ? '.batch' : '';
  return {
    dir,
    posts: join(dir, `${channel}${suffix}.posts.jsonl`),
    state: join(dir, `${channel}${suffix}.state.json`),
  };
}

async function loadCheckpoint(paths) {
  if (!(await exists(paths.posts)) || !(await exists(paths.state))) return null;
  try {
    const state = JSON.parse(await readFile(paths.state, 'utf8'));
    const text = await readFile(paths.posts, 'utf8');
    const posts = [];
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        const p = JSON.parse(line);
        if (p && Number.isFinite(p.id)) posts.push(p);
      } catch {
        // ignore a torn last line
      }
    }
    return { state, posts };
  } catch {
    return null;
  }
}

async function appendCheckpointPosts(paths, posts) {
  if (!posts.length) return;
  await mkdir(paths.dir, { recursive: true });
  await appendFile(paths.posts, posts.map((p) => JSON.stringify(p)).join('\n') + '\n', 'utf8');
}

async function saveCheckpointState(paths, state) {
  await mkdir(paths.dir, { recursive: true });
  await writeFile(paths.state, JSON.stringify(state, null, 2), 'utf8');
}

// Ctrl+C stops after the current page so that page is not lost. A second
// Ctrl+C exits immediately; every page is already on disk by then.
let stopping = false;
function handleSignal() {
  if (stopping) {
    console.log('\nВторой Ctrl+C — выхожу сразу (скачанные страницы уже сохранены).');
    process.exit(130);
  }
  stopping = true;
  console.log('\nОстанавливаюсь после текущей страницы... (Ctrl+C ещё раз — выйти сразу)');
}

async function writeMarkdownFile(filePath, payload) {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, buildMarkdown(payload), 'utf8');
}

// One line per channel plus one line per failed link. A link failure is a
// note, not a channel failure: it never reaches the batch `failures` list.
function printLinksSummary(channelLabel, stats) {
  if (!stats) return;
  console.log(
    `Ссылки-вакансии ${channelLabel}: ${stats.selected} отобрано, ${stats.cached} из кеша, ` +
      `${stats.fetched} скачано, ${stats.failed} ошибок.`,
  );
  for (const failure of stats.failures) {
    console.log(`  не скачано: ${failure.url} — ${failure.reason}`);
  }
}

function printBatchSummary({ succeeded, failures, runFolder, skipped, ignored = [], interrupted }) {
  if (interrupted) console.log('\nОстановлено пользователем.');
  console.log(`Готово: ${succeeded} каналов, ${failures.length} с ошибкой.`);
  if (runFolder) console.log(`Папка: ${runFolder}`);
  for (const skip of skipped) console.log(`Пропущен повтор ${skip.kind === 'invite' ? skip.name : `@${skip.name}`} (${skip.raw}).`);
  for (const item of ignored) console.log(`Пропущено (${item.reason}): ${item.raw}`);
  if (failures.length) {
    console.log('Ошибки:');
    for (const failure of failures) {
      console.log(`  ${failure.raw}: ${failure.reason.replace(/\s*\n\s*/g, ' ')}`);
    }
  }
}

// The label shown in 0_RESULTS.json and the tables: a path relative to the
// working directory when the run folder is inside it, else the full path.
function runFolderLabel(runFolder) {
  const rel = relative(process.cwd(), runFolder);
  if (rel && !rel.startsWith('..')) return rel.split(sep).join('/');
  return runFolder;
}

// Builds the vacancy selection (0_RESULTS.json, 0_RESULTS.csv, 0_RESULTS.xlsx,
// 0_RESULTS.md and 0_RESULTS.log) for a finished batch run. A selection error is
// printed and never changes the download run's exit code.
async function buildResultsForRun(runFolder, { log = (line) => console.log(line) } = {}) {
  if (!runFolder) return null;
  try {
    const { buildResults } = await import('./scripts/build-results.mjs');
    return await buildResults({
      folder: runFolder,
      sourceLabel: runFolderLabel(runFolder),
      outDir: runFolder,
      heading: 'Собираю таблицы вакансий…',
      log,
    });
  } catch (err) {
    log(`Таблицы не собраны: ${String(err.message || err).replace(/\s*\n\s*/g, ' ')}`);
    return null;
  }
}

async function scrapeChannel({ ref = { kind: 'public' }, channel, limit, all = false, window = null, outDir, delay, fresh, checkpointKind = 'single' }, deps = {}) {
  const fetchPageFn = deps.fetchPage ?? fetchPage;
  const isInvite = ref.kind === 'invite';
  const numericLimit = window || all ? Infinity : limit;
  const mode = window ? window.label : all ? 'весь архив' : `последние ${numericLimit}`;
  const requestedKey = window ? window.key : all ? 'all' : `count:${limit}`;
  const baseUrl = `https://t.me/s/${channel}`;
  const paths = checkpointPaths(outDir, channel, checkpointKind);
  const started = Date.now();
  const channelLabel = isInvite ? channel : `@${channel}`;

  // One page source for three kinds: the public preview keeps fetchPage +
  // parsePosts + data-before; an invite and a public group ask an MTProto
  // source for a page. The source can be swapped only before any checkpoint
  // is written, so a run never mixes two histories.
  let groupPage = null;
  let publicGroup = false;

  const groupPageData = (page) => ({
    title: page.title ?? '',
    description: '',
    posts: page.posts,
    cursor: page.nextBefore,
    end: page.end === true,
    hiddenPrehistory: page.hiddenPrehistory === true,
  });

  async function switchToGroup() {
    if (!deps.openPublicGroup || isInvite || ref.kind !== 'public') return false;
    groupPage = (await deps.openPublicGroup(channel)).page;
    publicGroup = true;
    return true;
  }

  async function readPage(before) {
    if (groupPage) return groupPageData(await groupPage(before ?? null));
    if (isInvite) {
      const page = await deps.inviteSource.page(before ?? null);
      return {
        title: page.title ?? '',
        description: '',
        posts: page.posts,
        cursor: page.nextBefore,
        end: page.end === true,
        hiddenPrehistory: page.hiddenPrehistory === true,
      };
    }
    const html = await fetchPageFn(before ? `${baseUrl}?before=${before}` : baseUrl);
    const meta = parseChannelMeta(html);
    return {
      title: meta.title,
      description: meta.description,
      posts: parsePosts(html),
      cursor: html.match(/data-before="(\d+)"/)?.[1],
      end: false,
    };
  }

  let checkpoint = null;
  if (fresh) await clearCheckpoint(paths);
  else checkpoint = await loadCheckpoint(paths);

  if (checkpoint && checkpoint.state.windowKey && checkpoint.state.windowKey !== requestedKey) {
    const previousLabel = checkpoint.state.windowLabel || checkpoint.state.windowKey;
    await clearCheckpoint(paths);
    checkpoint = null;
    console.log(`Сохранённый прогресс относится к другому периоду (${previousLabel}) — начинаю заново.`);
  }

  let cutoffMs = window ? window.cutoffMs : null;
  if (checkpoint?.state?.cutoffMs != null) {
    if (window && cutoffMs !== checkpoint.state.cutoffMs) {
      console.log(`Продолжаю период, начатый раньше: ${checkpoint.state.windowLabel || mode}.`);
    }
    cutoffMs = checkpoint.state.cutoffMs;
  }

  const seen = new Map();
  let title = '';
  let description = '';
  let nextBefore = null;
  let hiddenPrehistory = false;
  let hiddenNoticePrinted = false;

  if (checkpoint) {
    for (const post of checkpoint.posts) seen.set(post.id, post);
    title = checkpoint.state.title || '';
    nextBefore = checkpoint.state.nextBefore ?? null;
    console.log(`Найден сохранённый прогресс ${channelLabel}: ${seen.size} ${postsWord(seen.size)} уже скачано. Продолжаю...`);
  }

  if (checkpoint?.state?.source === 'public-group') await switchToGroup();

  let channelLinePrinted = false;
  const printChannelLine = () => {
    if (channelLinePrinted) return;
    console.log(`Канал: ${channelLabel} | ${mode}${publicGroup ? ' (публичная группа, MTProto)' : ''}`);
    channelLinePrinted = true;
  };
  // A fresh public handle prints only after the first page tells us whether
  // the source is the preview or an MTProto group.
  if (publicGroup || isInvite || checkpoint || !deps.openPublicGroup) printChannelLine();

  if (checkpoint && nextBefore && seen.size < numericLimit) {
    try {
      const newestPage = await readPage(null);
      if (!title) title = newestPage.title;
      if (!description && newestPage.description) description = newestPage.description;
      const newest = newestPage.posts.filter((post) => !seen.has(post.id));
      for (const post of newest) seen.set(post.id, post);
      if (newest.length) {
        await appendCheckpointPosts(paths, newest);
        console.log(`  Добавлено ${newest.length} новых постов, опубликованных после остановки.`);
      }
    } catch {
      // network hiccup: the checkpoint is still usable
    }
  }

  let pages = 0;
  let prevCursor = null;
  const stopAfterPages = Number(process.env.START_STOP_AFTER_PAGES || 0) || 0;

  while (seen.size < numericLimit && !stopping) {
    let pageData;
    try {
      pageData = await readPage(nextBefore);
    } catch (err) {
      if (publicGroup) throw err;
      if (pages === 0 && !checkpoint) throw new Error(`Не удалось открыть ${isInvite ? channelLabel : baseUrl}: ${err.message}`);
      console.log(`  Ошибка на странице ${pages + 1} (${err.message}), сохраняю что есть.`);
      break;
    }

    // A public group has no web preview. Open the MTProto source only after
    // the preview has proved empty, before any checkpoint is written.
    if (pages === 0 && pageData.posts.length === 0 && !checkpoint && !isInvite && !publicGroup && deps.openPublicGroup) {
      await switchToGroup();
      pageData = await readPage(null);
    }
    printChannelLine();

    const pagePosts = pageData.posts;
    pages++;
    if (!title && pageData.title) title = pageData.title;
    if (!description && pageData.description) description = pageData.description;
    if (pageData.hiddenPrehistory) {
      hiddenPrehistory = true;
      if (!hiddenNoticePrinted) {
        console.log('история до вступления скрыта — видно только то, что доступно аккаунту');
        hiddenNoticePrinted = true;
      }
    }
    if (pages === 1 && pagePosts.length === 0 && !checkpoint && !isInvite && !publicGroup) {
      throw new Error(noPreviewMessage(channel));
    }

    const freshPosts = pagePosts.filter((post) => !seen.has(post.id));
    for (const post of freshPosts) seen.set(post.id, post);

    const cursor = pageData.cursor;
    if (cursor) nextBefore = cursor;

    await appendCheckpointPosts(paths, freshPosts);
    await saveCheckpointState(paths, {
      channel,
      title,
      nextBefore,
      count: seen.size,
      mode,
      windowKey: requestedKey,
      cutoffMs,
      windowLabel: mode,
      ...(publicGroup ? { source: 'public-group' } : {}),
      startedAt: checkpoint?.state.startedAt ?? new Date(started).toISOString(),
      updatedAt: new Date().toISOString(),
    });

    if (stopAfterPages && pages >= stopAfterPages) stopping = true;

    const newestTs = pagePosts.reduce((max, post) => {
      if (!post.iso) return max;
      const t = Date.parse(post.iso);
      return Number.isFinite(t) && t > max ? t : max;
    }, -Infinity);
    if (cutoffMs !== null && newestTs !== -Infinity && newestTs < cutoffMs) {
      break;
    }

    const oldest = seen.size ? [...seen.values()].reduce((min, post) => (post.id < min.id ? post : min)) : null;
    console.log(
      `Страница ${pages}: +${freshPosts.length} (всего ${seen.size})` +
        (oldest ? `, скачаны посты начиная с ${fmtDate(oldest.iso)}` : '') +
        (cursor ? '' : ' — конец архива'),
    );

    if (seen.size >= numericLimit || pagePosts.length === 0 || !cursor || pageData.end || cursor === prevCursor) break;
    prevCursor = cursor;
    if (delay > 0 && !stopping) await sleep(delay);
  }

  const allPosts = [...seen.values()].sort((a, b) => a.id - b.id);
  let raw;
  if (cutoffMs !== null) {
    raw = allPosts.filter((p) => !p.iso || Date.parse(p.iso) >= cutoffMs);
  } else {
    raw = numericLimit === Infinity ? allPosts : allPosts.slice(-numericLimit);
  }
  const undatedCount = raw.filter((p) => !p.iso).length;
  if (raw.length === 0) {
    if (cutoffMs === null) throw new Error(`Не удалось прочитать ни одного сообщения ${channelLabel}.`);
    return { stopped: false, title, description, posts: [], mode, paths, undatedCount: 0, empty: true, ref, hiddenPrehistory, publicGroup };
  }

  return { stopped: stopping, title, description, posts: decorate(raw, ref), mode, paths, undatedCount, empty: false, ref, hiddenPrehistory, publicGroup };
}

// Resolve one invite entry into a stable folder key and a scrape ref. The
// readable reasons follow the spec table; the caller decides skip vs failure.
async function resolveInviteEntry(entry, { api = null, join = false, cache = null } = {}) {
  if (!api) throw new Error(NO_SESSION);
  // The cache is what keeps invite_<id> stable, and it is the fallback when
  // the invite itself was revoked but the account is still a member.
  const cached = cache?.[entry.hash];
  if (cached?.id != null) {
    return {
      channel: inviteFolderKey(cached.id),
      ref: { kind: 'invite', channelId: cached.id, title: cached.title },
    };
  }
  const info = await api.inspectInvite(entry.hash);
  if (info.type === 'group') throw new Error('это группа — не вступаю');
  if (info.type !== 'already') {
    if (!join) throw new Error('не участник — добавьте --join или вступите вручную');
    const result = await api.joinInvite(entry.hash);
    if (result?.status === 'request') throw new Error('заявка отправлена, нужно одобрение админа');
  }
  const channel = await api.resolveChannel({ hash: entry.hash, cache });
  return {
    channel: inviteFolderKey(channel.id),
    ref: { kind: 'invite', channelId: channel.id, title: channel.title },
  };
}

async function runBatch(args, deps = {}) {
  const scrape = deps.scrapeChannel ?? scrapeChannel;
  const expand = deps.expandPostLinks ?? expandPostLinks;
  const statFn = deps.stat ?? stat;
  const now = deps.now ?? Date.now;
  const window = resolveWindow(args, now());

  let listStat = null;
  try {
    listStat = await statFn(args.listPath);
  } catch {
    if (args.allChannels) {
      throw new Error('Файл channels.json не найден. Скопируйте channels.example.json в channels.json или укажите --list <файл>.');
    }
    throw new Error(`Файл списка не найден: ${args.listPath}`);
  }
  if (!listStat.isFile()) throw new Error(`--list должен быть файлом: ${args.listPath}`);

  const text = await readFile(args.listPath, 'utf8');
  const parsed = readChannelList(text, {
    roles: args.roles,
    notReadYet: args.notReadYet instanceof Map ? args.notReadYet : new Map(),
  });
  if (parsed.channels.length === 0) {
    printBatchSummary({
      succeeded: 0,
      failures: parsed.failures,
      runFolder: null,
      skipped: parsed.skipped,
      ignored: parsed.ignored,
      interrupted: false,
    });
    throw new Error('В списке нет каналов.');
  }

  if (args.roles?.length) {
    console.log(`Роли: ${args.roles.join(', ')} — каналов: ${parsed.channels.length}`);
  }

  const limit = args.count ?? 100;
  const failures = [...parsed.failures];
  let succeeded = 0;
  let emptyCount = 0;
  let runFolder = null;

  // The MTProto client is opened at most once per batch, and only when a
  // session and credentials exist. `deps.inviteApi` lets tests inject one.
  const env = deps.env ?? process.env;
  let inviteApi = deps.inviteApi ?? null;
  const cacheFile = cachePath(env);
  const ownCache = deps.inviteCache === undefined;
  const inviteCache = deps.inviteCache ?? readCache(cacheFile);
  async function inviteClient() {
    if (deps.inviteApi !== undefined) return deps.inviteApi;
    if (!hasSession(env) || !credentials(env)) return null;
    if (!inviteApi) inviteApi = createClientApi(await connect({ env }));
    return inviteApi;
  }
  const openPublicGroup = deps.openPublicGroup ?? ((handle) => openPublicGroupForRun(handle, inviteClient, env));

  async function runEntries() {
  for (let i = 0; i < parsed.channels.length; i++) {
    if (stopping) {
      printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, ignored: parsed.ignored, interrupted: true });
      return { exitCode: 130, succeeded, failures, skipped: parsed.skipped, ignored: parsed.ignored, runFolder, interrupted: true, empty: emptyCount };
    }

    const item = parsed.channels[i];
    let name = item.name;
    let ref = { kind: 'public', handle: item.name };
    let sourceDeps = {};
    if (item.kind === 'invite') {
      const api = await inviteClient();
      // Waiting invites never break a default --all exit code: no session and
      // no credentials are skips, only channel-specific problems fail.
      if (!api) {
        const reason = hasSession(env) ? NO_CREDENTIALS : NO_SESSION;
        parsed.ignored.push({ raw: item.raw, reason });
        continue;
      }
      try {
        const resolved = await resolveInviteEntry(item, { api, join: args.join, cache: inviteCache });
        name = resolved.channel;
        ref = resolved.ref;
        if (ownCache) writeCache(cacheFile, inviteCache);
        sourceDeps = {
          inviteSource: createInviteSource({
            api,
            hash: item.hash,
            channelId: resolved.ref.channelId,
            join: args.join,
            cache: inviteCache,
          }),
        };
      } catch (err) {
        // A dead session fails every following invite the same way.
        if (/сессия недействительна/.test(String(err.message))) {
          printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, ignored: parsed.ignored, interrupted: true });
          throw err;
        }
        if (err.message === NO_SESSION || err.message === NO_CREDENTIALS || /заявка отправлена/.test(err.message)) {
          parsed.ignored.push({ raw: item.raw, reason: err.message });
        } else {
          failures.push({ raw: item.raw, reason: err.message });
        }
        continue;
      }
    }
    console.log(`\n[${i + 1}/${parsed.channels.length}] ${ref.kind === 'invite' ? name : `@${name}`}`);
    const paths = checkpointPaths(args.outDir, name, 'batch');
    if (args.fresh) await clearCheckpoint(paths);

    try {
      const result = await scrape({
        channel: name,
        ref,
        limit,
        all: false,
        window,
        outDir: args.outDir,
        delay: args.delay,
        fresh: false,
        checkpointKind: 'batch',
      }, { ...sourceDeps, openPublicGroup });

      if (result.empty) {
        console.log(`  ${ref.kind === 'invite' ? name : `@${name}`} — нет постов ${window.phrase}.`);
        emptyCount++;
        succeeded++;
        await clearCheckpoint(paths);
        continue;
      }

      if (result.undatedCount > 0) {
        console.log(`Постов без даты: ${result.undatedCount} (оставлены, проверить период нельзя).`);
      }

      let posts = result.posts;
      let linksStats = null;
      if (args.links && !result.stopped) {
        const expanded = await expand(posts, {
          cacheDir: POST_LINKS_CACHE,
          delayMs: args.delay,
          fresh: args.linksFresh,
        });
        posts = expanded.posts;
        linksStats = expanded.stats;
      }

      if (!runFolder) runFolder = await pickRunFolder(args.outDir, new Date());
      const mode = result.stopped
        ? window
          ? `частично: ${posts.length} постов, остановлено пользователем`
          : `частично: ${posts.length} из ${limit}, остановлено пользователем`
        : result.mode;
      await writeMarkdownFile(join(runFolder, `${name}.md`), {
        channel: name,
        title: result.title,
        posts,
        mode,
        ref,
        hiddenPrehistory: result.hiddenPrehistory,
        publicGroup: result.publicGroup,
        links: args.links,
        jobFlags: args.jobFlags,
        jobsOnly: args.jobsOnly,
      });
      if (ref.kind !== 'invite') {
        await saveChannelMeta(args.outDir, name, { title: result.title, description: result.description });
      }
      succeeded++;
      printLinksSummary(ref.kind === 'invite' ? name : `@${name}`, linksStats);

      if (args.jobFlags || args.jobsOnly) {
        const counts = jobCounts(result.posts);
        console.log(`  ${ref.kind === 'invite' ? name : `@${name}`} — вакансии: ${counts.jobs}, остальные: ${counts.other}.`);
      }

      if (result.stopped) {
        printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, ignored: parsed.ignored, interrupted: true });
        return { exitCode: 130, succeeded, failures, skipped: parsed.skipped, ignored: parsed.ignored, runFolder, interrupted: true, empty: emptyCount };
      }

      await clearCheckpoint(paths);
    } catch (err) {
      if (err.skipInBatch) {
        parsed.ignored.push({ raw: item.raw ?? name, reason: err.skipInBatch });
        continue;
      }
      console.error(`  ${name}: ${String(err.message).replace(/\s*\n\s*/g, ' ')}`);
      failures.push({ raw: name, reason: err.message });
      // A dead session fails every following channel the same way: stop
      // instead of burning the account's limits.
      if (/сессия недействительна/.test(String(err.message))) {
        printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, ignored: parsed.ignored, interrupted: true });
        throw new Error('сессия недействительна — выполните node start.mjs --login');
      }
      if (stopping) {
        printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, ignored: parsed.ignored, interrupted: true });
        return { exitCode: 130, succeeded, failures, skipped: parsed.skipped, ignored: parsed.ignored, runFolder, interrupted: true, empty: emptyCount };
      }
    }
  }
  return null;
  }

  // One client per batch, and it is always closed: teleproto's socket keeps
  // Node alive, so a forgotten disconnect looks like a frozen run.
  try {
    const early = await runEntries();
    if (early) return early;
  } finally {
    if (typeof inviteApi?.disconnect === 'function') {
      await inviteApi.disconnect().catch(() => {});
    }
  }

  const exitCode = failures.length ? 1 : 0;
  printBatchSummary({ succeeded, failures, runFolder, skipped: parsed.skipped, ignored: parsed.ignored, interrupted: false });
  if (emptyCount > 0 && emptyCount === succeeded && failures.length === 0) {
    console.log(`Итог: ${window.phrase} постов не было ни в одном из ${succeeded} каналов.`);
  }
  return { exitCode, succeeded, failures, skipped: parsed.skipped, ignored: parsed.ignored, runFolder, interrupted: false, empty: emptyCount };
}

const NOT_READ_YET_FILE = fileURLToPath(new URL('./evidence/invites-not-read-yet.json', import.meta.url));

// The hand-maintained unread-invite list: it marks which invites are groups
// (never joined) and which are merely waiting for a reader.
function unreadInvites() {
  return notReadYetIndex(loadNotReadYet(NOT_READ_YET_FILE));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.loginQr) {
    console.log('Отсканируйте QR-код в Telegram: Настройки → Устройства → Подключить устройство.');
    const { sessionPath: saved } = await telegramLoginQr({ env: process.env });
    console.log(`Сессия сохранена: ${saved}`);
    return;
  }

  if (args.login) {
    const { sessionPath: saved } = await telegramLogin({ env: process.env });
    console.log(`Сессия сохранена: ${saved}`);
    return;
  }

  if (args.help || (!args.channel && !args.listPath)) {
    console.log(usage());
    process.exit(args.help ? 0 : 1);
  }

  process.on('SIGINT', handleSignal);
  process.on('SIGTERM', handleSignal);

  // The services and channels gate: check what the scrape does not need,
  // interrupt before the work starts if a human decision is overdue, repeat a
  // short banner at the end. --no-service-check is for unattended runs.
  let gate = { needsHuman: [], channelNeeds: [], action: 'continue' };
  if (!args.noServiceCheck && (await servicesRegistryExists())) {
    gate = await runGate({ checkChannels: checkChannelHealth });
    if (gate.action === 'show') {
      console.log(`Список: SERVICES-TO-CHECK.md`);
      console.log(`Список каналов: CHANNELS-TO-CHECK.md`);
      return;
    }
  }
  const endBanner = () => {
    if (gate.needsHuman.length || gate.channelNeeds?.length) {
      console.log(`\n${buildEndBanner(gate.needsHuman, { channelNeeds: gate.channelNeeds })}`);
    }
  };

  if (args.listPath) {
    const result = await runBatch({ ...args, notReadYet: unreadInvites() });
    process.exitCode = result.exitCode;
    if (!args.noResults && result.runFolder && !result.interrupted) {
      await buildResultsForRun(result.runFolder);
    }
    endBanner();
    return;
  }

  const inputRef = channelRefFromInput(args.channel);
  if (!inputRef) {
    throw new Error(`Не похоже на имя канала: "${args.channel}". Пример: workvc`);
  }
  let channel = inputRef.kind === 'public' ? inputRef.handle : '';
  let ref = inputRef;
  let sourceDeps = {};
  let api = null;

  if (inputRef.kind === 'invite') {
    if (!hasSession(process.env)) throw new Error(NO_SESSION);
    if (!credentials(process.env)) throw new Error(NO_CREDENTIALS);
    api = createClientApi(await connect({ env: process.env }));
    const cacheFile = cachePath(process.env);
    const cache = readCache(cacheFile);
    let resolved;
    try {
      resolved = await resolveInviteEntry(
        { hash: inputRef.hash, url: inputRef.url },
        { api, join: args.join, cache },
      );
    } catch (err) {
      if (/заявка отправлена/.test(err.message)) {
        console.log(err.message);
        return;
      }
      throw err;
    }
    writeCache(cacheFile, cache);
    channel = resolved.channel;
    ref = resolved.ref;
    sourceDeps = {
      inviteSource: createInviteSource({
        api,
        hash: inputRef.hash,
        channelId: resolved.ref.channelId,
        join: args.join,
        cache,
      }),
    };
  }

  // A public group only needs a client if the web preview turns out empty.
  // Keeping this lazy means ordinary channels stay completely offline.
  let publicApi = null;
  async function getPublicApi() {
    if (!publicApi) publicApi = createClientApi(await connect({ env: process.env }));
    return publicApi;
  }
  const openPublicGroup = (handle) => openPublicGroupForRun(handle, getPublicApi, process.env);

  // The client is closed on every path (success, empty period, interrupt,
  // error): its socket keeps Node alive and a forgotten disconnect looks like
  // a frozen run.
  try {
    await runSingle(args, { channel, ref, sourceDeps: { ...sourceDeps, openPublicGroup } });
  } finally {
    if (typeof api?.disconnect === 'function') {
      await api.disconnect().catch(() => {});
    }
    if (typeof publicApi?.disconnect === 'function') {
      await publicApi.disconnect().catch(() => {});
    }
  }
  endBanner();
}

async function runSingle(args, { channel, ref, sourceDeps }) {
  const limit = args.all ? Infinity : args.count ?? 100;
  const started = Date.now();
  const window = resolveWindow(args, Date.now());
  const result = await scrapeChannel({
    ref,
    channel,
    limit,
    all: args.all,
    window,
    outDir: args.outDir,
    delay: args.delay,
    fresh: args.fresh,
    checkpointKind: 'single',
  }, sourceDeps);

  const channelLabel = ref.kind === 'invite' ? channel : `@${channel}`;

  if (result.empty) {
    console.log(`${channelLabel} — нет постов ${window.phrase}.`);
    await clearCheckpoint(result.paths);
    await rmdir(result.paths.dir).catch(() => {});
    return;
  }

  if (result.undatedCount > 0) {
    console.log(`Постов без даты: ${result.undatedCount} (оставлены, проверить период нельзя).`);
  }

  let posts = result.posts;
  let linksStats = null;

  const now = new Date();
  await mkdir(args.outDir, { recursive: true });

  // An interrupted run writes the partial card first: expanding links here
  // would make Ctrl+C wait through up to 20 x 15 s of downloads.
  if (result.stopped) {
    const { ymd } = localStamp(now);
    const partialBase = join(args.outDir, `${channel}_${ymd}_partial`);
    await writeOutputs(partialBase, {
      channel,
      title: result.title,
      posts,
      ref,
      hiddenPrehistory: result.hiddenPrehistory,
      publicGroup: result.publicGroup,
      jobFlags: args.jobFlags,
      jobsOnly: args.jobsOnly,
      mode: window
        ? `частично: ${posts.length} постов, остановлено пользователем`
        : `частично: ${posts.length} из ${args.all ? 'всех' : limit}, остановлено пользователем`,
    });
    if (args.jobFlags || args.jobsOnly) {
      const counts = jobCounts(result.posts);
      console.log(`\nВакансии: ${counts.jobs}, остальные: ${counts.other} (из ${result.posts.length}).`);
    }
    const organized = await organizeChannelResults(args.outDir, channel);
    const partialPath = organized.folder
      ? join(organized.folder, `${basename(partialBase)}.md`)
      : `${partialBase}.md`;
    console.log(`\nОстановлено. Уже скачано ${posts.length} постов.`);
    console.log(`Промежуточный результат: ${partialPath}`);
    console.log('Продолжить с того же места: запустите ту же команду снова.');
    console.log('Начать канал заново: добавьте --fresh.');
    process.exitCode = 130;
    return;
  }

  if (args.links) {
    const expanded = await expandPostLinks(posts, {
      cacheDir: POST_LINKS_CACHE,
      delayMs: args.delay,
      fresh: args.linksFresh,
    });
    posts = expanded.posts;
    linksStats = expanded.stats;
  }

  const base = await pickBase(args.outDir, channel, now);
  await writeOutputs(base, {
    channel,
    title: result.title,
    posts,
    ref,
    hiddenPrehistory: result.hiddenPrehistory,
    publicGroup: result.publicGroup,
    links: args.links,
    mode: result.mode,
    jobFlags: args.jobFlags,
    jobsOnly: args.jobsOnly,
  });
  if (ref.kind !== 'invite') {
    await saveChannelMeta(args.outDir, channel, { title: result.title, description: result.description });
  }
  if (args.jobFlags || args.jobsOnly) {
    const counts = jobCounts(result.posts);
    console.log(`\nВакансии: ${counts.jobs}, остальные: ${counts.other} (из ${result.posts.length}).`);
  }
  await clearCheckpoint(result.paths);
  await rmdir(result.paths.dir).catch(() => {});
  await removePartials(args.outDir, channel);
  const organized = await organizeChannelResults(args.outDir, channel);
  const filePath = organized.folder
    ? join(organized.folder, `${basename(base)}.md`)
    : `${base}.md`;

  const vacancies = posts.filter((p) => p.hints.title && (p.hints.location || p.hints.salary)).length;
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  const oldBreakdown =
    args.jobFlags || args.jobsOnly ? '' : `, вакансий (по разбору): ${vacancies}`;
  console.log(`\nГотово за ${seconds} c: ${posts.length} постов${oldBreakdown}`);
  console.log(`Диапазон: ${fmtDate(posts[0].iso)} → ${fmtDate(posts.at(-1).iso)}`);
  console.log(`\nФайл:\n  ${filePath}      <- давать ИИ`);
  printLinksSummary(channelLabel, linksStats);
}

export {
  analyze,
  buildMarkdown,
  decorate,
  extractContacts,
  normalizeChannel,
  CHANNEL_RE,
  noPreviewMessage,
  parseArgs,
  resolveWindow,
  readChannelList,
  ONE_MODE_ERROR,
  parsePosts,
  pickRunFolder,
  pickBase,
  removePartials,
  findChannelResults,
  organizeChannelResults,
  checkpointPaths,
  clearCheckpoint,
  appendCheckpointPosts,
  saveCheckpointState,
  scrapeChannel,
  parseChannelMeta,
  saveChannelMeta,
  resolveInviteEntry,
  runBatch,
  buildResultsForRun,
  writeOutputs,
  usage,
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`\nОшибка: ${err.message}`);
    process.exit(1);
  });
}
