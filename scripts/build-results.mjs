#!/usr/bin/env node
// Turns a downloaded channel folder (Markdown dumps) into one sorted vacancy
// selection: 0_RESULTS.json, 0_RESULTS.csv (Google Sheets) and 0_RESULTS.md.
//
// Usage:
//   node scripts/build-results.mjs [папка] [--out папка] [--text слова]
//     [--role роли] [--grade грейд] [--format удалёнка|гибрид|офис]
//     [--city город] [--days N] [--help]

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { analyze } from '../start.mjs';
import { classifyPost } from './job-filter.mjs';
import {
  ROLE_LABELS,
  ROLE_ORDER,
  extractCity,
  extractExperience,
  extractFormats,
  extractGrade,
  extractRole,
  extractStack,
  isResume,
  parseSalary,
} from './vacancy-fields.mjs';

const CARD_HEADING = /^#{2,3} \d+\. (.+?) \| #(\d+)\s*$/;
const COLUMNS = ['Локация', 'Роль', 'Грейд', 'Опыт', 'Зарплата', 'Стек', 'Ссылка', 'Текст ссылки', 'Дата'];
const ROLE_INDEX = new Map(ROLE_ORDER.map((slug, index) => [slug, index]));

export function usage() {
  return `Использование:
  node scripts/build-results.mjs [папка] [параметры]

Читает Markdown-файлы каналов из папки (по умолчанию — последняя папка в
results/) и пишет в неё четыре файла:
  0_RESULTS.json  — отсортированная выборка вакансий (её можно отдать ИИ);
  0_RESULTS.csv   — таблица для Google Sheets;
  0_RESULTS.md    — та же таблица текстом;
  0_RESULTS.log   — ход отбора с датой и временем каждой строки.

После скачивания списка каналов (--all, --list, --role) эта же выборка
собирается сама: отдельная команда не нужна.

Поля строки: локация, роль, грейд, опыт, зарплата, стек, ссылка, текст
ссылки, дата (DD.MM.YYYY). Сортировка: сначала группы ролей (бэкенд, затем
фронтенд, ...), внутри группы — свежие сверху. Резюме и не-вакансии в
результат не попадают: скрипт печатает, сколько их исключено.

Под вакансиями в тех же файлах идут две секции для проверки скрипта:
«Не вакансии: реклама, новости и т.д. (N)» и «Резюме (N)» — те же столбцы,
свежие сверху, без фильтров. В 0_RESULTS.json они лежат в excluded.not_vacancies
и excluded.resumes, а в results — только вакансии.

Параметры:
  --out <папка>    куда писать файлы (по умолчанию — исходная папка)
  --text <слова>   все слова должны встретиться в тексте или заголовке
  --role <слаги>   роли через запятую: backend, frontend, mobile, qa, ...
  --grade <грейд>  junior, middle, senior, lead
  --format <вид>   удалёнка, гибрид или офис
  --city <город>   город в поле локации
  --days <N>       только посты не старше N дней от самого свежего поста
  --help           эта справка

Примеры:
  node scripts/build-results.mjs results/2026-12-16_1824
  node scripts/build-results.mjs results/2026-12-16_1824 --role backend --format удалёнка
  node scripts/build-results.mjs results/2026-12-16_1824 --text python --grade senior --days 7`;
}

export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${d.getUTCFullYear()}`;
}

function parseIso(dateText) {
  const m = String(dateText ?? '').match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) UTC$/);
  if (!m) return '';
  return new Date(`${m[1]}T${m[2]}:00.000Z`).toISOString();
}

export function parseChannelMarkdown(markdown, fallbackChannel = '') {
  const text = String(markdown ?? '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const header = text.match(/^#\s+t\.me\/([^\s—]+)/m);
  const channel = header ? header[1] : fallbackChannel;
  const lines = text.split('\n');
  const cards = [];

  for (let i = 0; i < lines.length; i++) {
    const heading = lines[i].match(CARD_HEADING);
    if (!heading) continue;
    const iso = parseIso(heading[1]);
    let end = i + 1;
    while (end < lines.length && !CARD_HEADING.test(lines[end])) end++;
    const block = lines.slice(i + 1, end).join('\n');
    const bodyMatch = block.match(/~~~~text\r?\n([\s\S]*?)\r?\n~~~~/);
    const meta = bodyMatch ? block.slice(0, bodyMatch.index) : block;
    const url = meta.match(/^- url:\s*(\S+)/m)?.[1] ?? '';
    const links = (meta.match(/^- ссылки:\s*(.+)$/m)?.[1] ?? '')
      .split(',')
      .map((link) => link.trim())
      .filter(Boolean);
    const contacts = (meta.match(/^- контакты:\s*(.+)$/m)?.[1] ?? '')
      .split(',')
      .map((contact) => contact.trim())
      .filter(Boolean);
    const body = bodyMatch ? bodyMatch[1] : '';
    if (!url || !body.trim()) continue;
    cards.push({ channel, id: Number(heading[2]), iso, url, text: body, links, contacts });
  }
  return cards;
}

export function buildRecord(card) {
  const text = card.text;
  const hints = analyze(text);
  const jobVerdict = classifyPost({
    text,
    links: card.links,
    hints: { ...hints, contacts: card.contacts },
  });
  if (isResume(text)) {
    return { resume: true, job: jobVerdict.isJob, record: null, row: makeRecord(card, hints, { fallbackTitle: true }) };
  }
  if (!jobVerdict.isJob) {
    return { resume: false, job: false, record: null, row: makeRecord(card, hints, { fallbackTitle: true }) };
  }
  return { resume: false, job: true, record: makeRecord(card, hints) };
}

// Same columns for vacancies and for the excluded posts shown below them.
// `fallbackTitle` lets a non-vacancy or resume use its first line as the title.
function makeRecord(card, hints, { fallbackTitle = false } = {}) {
  const text = card.text;
  const formats = extractFormats(
    [hints.location, text.split('\n').slice(0, 8).join('\n')].join('\n'),
  );
  let title = String(hints.title || '')
    .replace(/\s+(?:Удалённо|Удалёнка|Гибрид|Офис|Remote)\s*$/iu, '')
    .trim();
  if (!title && fallbackTitle) {
    title = String(text.split('\n').map((line) => line.trim()).find(Boolean) || '').slice(0, 120).trim();
  }
  const location = hints.location || (formats.includes('удалёнка') ? 'Удалённо' : '—');
  const role = extractRole(title, text);
  const salary = hints.salary || 'не указана';
  const parsedSalary = parseSalary(salary);
  return {
    channel: card.channel,
    date: formatDate(card.iso),
    posted_at: card.iso,
    title,
    company: hints.company || '',
    location,
    format: formats,
    city: extractCity(location),
    role,
    role_label: ROLE_LABELS[role] ?? ROLE_LABELS.other,
    grade: extractGrade(title),
    experience: extractExperience(text),
    salary,
    salary_from: parsedSalary.from,
    salary_to: parsedSalary.to,
    currency: parsedSalary.currency,
    stack: extractStack(text),
    link: card.url,
    link_text: title || card.url,
    links: card.links,
  };
}

const isExternal = (url) =>
  /^https?:\/\//i.test(url) && !/^https?:\/\/(?:t\.me|telegram\.me|telegram\.dog)\//i.test(url);

function externalLinks(text) {
  const body = String(text ?? '');
  const found = new Map();
  for (const m of body.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)) {
    if (isExternal(m[2])) found.set(m[2], m[1].trim());
  }
  for (const m of body.matchAll(/https?:\/\/[^\s<>"')]+/g)) {
    const url = m[0].replace(/[.,;:]+$/, '');
    if (!isExternal(url) || found.has(url)) continue;
    const line = body.split('\n').find((l) => l.includes(url)) ?? '';
    const label = line
      .replace(url, '')
      .replace(/^[\s•▪►▶*·-]+/u, '')
      .replace(/[\s:—–.,-]+$/u, '')
      .trim();
    found.set(url, label);
  }
  return [...found.entries()].map(([url, label]) => ({ url, label }));
}

export function expandRecord(card, record) {
  const links = externalLinks(card.text);
  const labeled = links.filter((item) => item.label);
  if (labeled.length < 2) return [record];
  return labeled.map(({ url, label }) => {
    const role = extractRole(label, '');
    return {
      ...record,
      link: url,
      link_text: label,
      title: label,
      role: role === 'other' ? record.role : role,
      role_label: ROLE_LABELS[role === 'other' ? record.role : role] ?? ROLE_LABELS.other,
      grade: extractGrade(label) || record.grade,
      stack: extractStack(label).length ? extractStack(label) : record.stack,
      links: [],
      digest: true,
    };
  });
}

export function sortRecords(records) {
  return records.slice().sort((a, b) => {
    const ra = ROLE_INDEX.has(a.role) ? ROLE_INDEX.get(a.role) : ROLE_ORDER.length;
    const rb = ROLE_INDEX.has(b.role) ? ROLE_INDEX.get(b.role) : ROLE_ORDER.length;
    if (ra !== rb) return ra - rb;
    const ta = Date.parse(a.posted_at || 0) || 0;
    const tb = Date.parse(b.posted_at || 0) || 0;
    if (ta !== tb) return tb - ta;
    return String(a.link).localeCompare(String(b.link));
  });
}

// Excluded sections (not vacancies, resumes) are newest first, ties by link.
export function sortExcluded(records) {
  return records.slice().sort((a, b) => {
    const ta = Date.parse(a.posted_at || 0) || 0;
    const tb = Date.parse(b.posted_at || 0) || 0;
    if (ta !== tb) return tb - ta;
    return String(a.link).localeCompare(String(b.link));
  });
}

export const NOT_VACANCIES_TITLE = 'Не вакансии: реклама, новости и т.д.';
export const RESUMES_TITLE = 'Резюме';

const emptyExcluded = () => ({ notVacancies: [], resumes: [] });

const tableCells = (record) => [
  record.location || '—',
  record.role_label,
  record.grade || '—',
  record.experience === 'не важен' ? '"не важен"' : record.experience,
  record.salary || 'не указана',
  (record.stack || []).join(', ') || '—',
  record.link,
  record.link_text || '',
  record.date,
];

export function toCsv(records, excluded = emptyExcluded()) {
  const cell = (value) => {
    const s = String(value ?? '');
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rowLine = (record) => tableCells(record).map(cell).join(',');
  const lines = [COLUMNS.join(','), ...records.map(rowLine)];
  const section = (title, list) => {
    lines.push('');
    lines.push([title, ...Array(COLUMNS.length - 1).fill('')].map(cell).join(','));
    lines.push(...list.map(rowLine));
  };
  section(`${NOT_VACANCIES_TITLE} (${excluded.notVacancies.length})`, excluded.notVacancies);
  section(`${RESUMES_TITLE} (${excluded.resumes.length})`, excluded.resumes);
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function toMarkdown(records, source = '', excluded = emptyExcluded()) {
  const escape = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const rows = records.map((record) => {
    const cells = tableCells(record);
    const linkText = escape(record.link_text || record.link);
    cells[6] = `[${linkText}](${record.link})`;
    cells[7] = escape(record.link_text || '');
    return `| ${cells.map(escape).join(' | ')} |`;
  });
  const head = `| ${COLUMNS.join(' | ')} |`;
  const sep = `| ${COLUMNS.map(() => '---').join(' | ')} |`;
  const section = (title, list) => [
    '',
    `## ${title} (${list.length})`,
    '',
    head,
    sep,
    ...list.map((record) => {
      const cells = tableCells(record);
      const linkText = escape(record.link_text || record.link);
      cells[6] = `[${linkText}](${record.link})`;
      cells[7] = escape(record.link_text || '');
      return `| ${cells.map(escape).join(' | ')} |`;
    }),
  ];
  const intro = [
    source ? `Папка: ${source}` : '',
    `вакансий: ${records.length}`,
    `не вакансий: ${excluded.notVacancies.length}`,
    `резюме: ${excluded.resumes.length}`,
  ].filter(Boolean).join(' · ');
  return [
    '# RESULTS',
    '',
    intro,
    '',
    head,
    sep,
    ...rows,
    ...section(NOT_VACANCIES_TITLE, excluded.notVacancies),
    ...section(RESUMES_TITLE, excluded.resumes),
    '',
  ].join('\n');
}

async function latestResultsFolder(root) {
  const resultsDir = join(root, 'results');
  if (!existsSync(resultsDir)) return '';
  const entries = await readdir(resultsDir, { withFileTypes: true });
  const folders = entries
    .filter((entry) => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}_\d{4}$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  for (const name of folders) {
    const dir = join(resultsDir, name);
    const files = await readdir(dir);
    if (files.some((file) => file.endsWith('.md'))) return dir;
  }
  return '';
}

function parseArgs(argv) {
  const options = {
    folder: '',
    out: '',
    text: [],
    roles: [],
    grade: '',
    format: '',
    city: '',
    days: null,
    help: false,
  };
  const takeValue = (i, flag) => {
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`Не указано значение для ${flag}`);
    return value;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') options.help = true;
    else if (a === '--out') options.out = takeValue(i++, a);
    else if (a === '--text') options.text.push(...takeValue(i++, a).toLowerCase().split(/\s+/).filter(Boolean));
    else if (a === '--role') options.roles.push(...takeValue(i++, a).split(',').map((r) => r.trim().toLowerCase()).filter(Boolean));
    else if (a === '--grade') options.grade = takeValue(i++, a).toLowerCase();
    else if (a === '--format') options.format = takeValue(i++, a).toLowerCase();
    else if (a === '--city') options.city = takeValue(i++, a).toLowerCase();
    else if (a === '--days') {
      const value = Number(takeValue(i++, a));
      if (!Number.isFinite(value) || value < 0) throw new Error(`--days ждёт число дней, получено: ${argv[i]}`);
      options.days = value;
    } else if (a.startsWith('-')) throw new Error(`Неизвестный параметр: ${a}`);
    else if (!options.folder) options.folder = a;
    else throw new Error(`Лишний параметр: ${a}`);
  }
  return options;
}

function matchesFilters(item, options) {
  const { record, searchText } = item;
  if (options.roles.length && !options.roles.includes(record.role)) return false;
  if (options.grade && !String(record.grade || '').toLowerCase().includes(options.grade)) return false;
  if (options.format && !String(record.format || '').toLowerCase().includes(options.format)) return false;
  if (options.city && !String(record.city || '').toLowerCase().includes(options.city)) return false;
  if (options.text.length) {
    const haystack = searchText.toLowerCase();
    if (!options.text.every((word) => haystack.includes(word))) return false;
  }
  return true;
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  if (options.help) {
    console.log(usage());
    return;
  }

  const root = process.cwd();
  const folder = options.folder
    ? resolve(root, options.folder)
    : await latestResultsFolder(root);
  if (!folder) {
    console.error('Не найдена папка results/ с результатами. Укажите папку: node scripts/build-results.mjs results/<папка>');
    process.exit(1);
  }
  if (!existsSync(folder)) {
    console.error(`Папка не найдена: ${options.folder || folder}`);
    process.exit(1);
  }
  const sourceLabel = options.folder || `results/${basename(folder)}`;
  const outDir = options.out ? resolve(root, options.out) : folder;
  try {
    await buildResults({ folder, sourceLabel, outDir, options });
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
}

// Local timestamp for the log file: `2026-12-16 22:45:03`.
function logStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

// Reads the channel dumps in `folder` and writes 0_RESULTS.json, 0_RESULTS.csv,
// 0_RESULTS.md and 0_RESULTS.log into `outDir` (the folder itself by default).
// Progress lines go to `log` and, with a timestamp, to 0_RESULTS.log.
export async function buildResults({
  folder,
  sourceLabel = '',
  outDir = '',
  options = {},
  heading = '',
  log = (line) => console.log(line),
} = {}) {
  const opts = { text: [], roles: [], grade: '', format: '', city: '', days: null, ...options };
  const label = sourceLabel || `results/${basename(folder)}`;
  const target = outDir || folder;
  const lines = [];
  const write = (line) => {
    lines.push(`${logStamp()} ${line}`);
    log(line);
  };
  const flushLog = async () => {
    await mkdir(target, { recursive: true });
    await writeFile(join(target, '0_RESULTS.log'), `${lines.join('\n')}\n`, 'utf8');
  };
  try {
    if (!existsSync(folder)) throw new Error(`Папка не найдена: ${label}`);
    const files = (await readdir(folder)).filter((file) => file.endsWith('.md')).sort();
    if (!files.length) throw new Error(`В папке нет файлов .md: ${folder}`);

    if (heading) write(heading);
    write(`Папка: ${label}`);
    write(`читаю посты… (${files.length} файлов)`);

    const cards = [];
    for (const file of files) {
      const markdown = await readFile(join(folder, file), 'utf8');
      const fallbackChannel = file.replace(/\.md$/, '');
      cards.push(...parseChannelMarkdown(markdown, fallbackChannel));
    }
    write(`прочитано постов: ${cards.length}`);
    write('отбираю вакансии…');

    let resumes = 0;
    let other = 0;
    const items = [];
    const otherRows = [];
    const resumeRows = [];
    for (const card of cards) {
      const built = buildRecord(card);
      if (built.resume) {
        resumes++;
        resumeRows.push(built.row);
        continue;
      }
      if (!built.record) {
        other++;
        otherRows.push(built.row);
        continue;
      }
      for (const record of expandRecord(card, built.record)) {
        items.push({ record, searchText: `${record.title} ${record.company} ${record.stack.join(' ')} ${card.text}` });
      }
    }

    const newest = cards.reduce((max, card) => {
      const t = Date.parse(card.iso || 0);
      return t > max ? t : max;
    }, 0);
    const cutoff = opts.days !== null && newest ? newest - opts.days * 86400000 : null;
    const filtered = items.filter((item) => {
      if (cutoff !== null && (Date.parse(item.record.posted_at || 0) || 0) < cutoff) return false;
      return matchesFilters(item, opts);
    });
    const records = sortRecords(filtered.map((item) => item.record));
    // Excluded sections are never filtered: they exist to check the script.
    const excluded = {
      notVacancies: sortExcluded(otherRows),
      resumes: sortExcluded(resumeRows),
    };

    write(`вакансий: ${records.length}, резюме исключено: ${resumes}, не вакансий: ${other}`);

    await mkdir(target, { recursive: true });
    const filters = {};
    if (opts.text.length) filters.text = opts.text;
    if (opts.roles.length) filters.role = opts.roles;
    if (opts.grade) filters.grade = opts.grade;
    if (opts.format) filters.format = opts.format;
    if (opts.city) filters.city = opts.city;
    if (opts.days !== null) filters.days = opts.days;

    write('создаю 0_RESULTS.json');
    const payload = {
      source: label,
      generated_at: new Date().toISOString(),
      summary: { posts: cards.length, vacancies: records.length, resumes, other },
      filters,
      results: records,
      excluded: { not_vacancies: excluded.notVacancies, resumes: excluded.resumes },
    };
    await writeFile(join(target, '0_RESULTS.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

    write('создаю таблицу для Google Sheets (0_RESULTS.csv)');
    await writeFile(join(target, '0_RESULTS.csv'), toCsv(records, excluded), 'utf8');

    write('создаю таблицу 0_RESULTS.md');
    await writeFile(join(target, '0_RESULTS.md'), toMarkdown(records, label, excluded), 'utf8');

    write(`готово: ${records.length} строк → ${target}`);
    await flushLog();
    return { posts: cards.length, vacancies: records.length, resumes, other, outDir: target };
  } catch (err) {
    lines.push(`${logStamp()} ошибка: ${String(err.message || err).replace(/\s*\n\s*/g, ' ')}`);
    if (existsSync(target)) await flushLog().catch(() => {});
    throw err;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
