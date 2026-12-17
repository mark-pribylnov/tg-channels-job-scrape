#!/usr/bin/env node
// Turns a downloaded channel folder (Markdown dumps) into one sorted vacancy
// selection: 0_RESULTS.json, 0_RESULTS.csv, 0_RESULTS.xlsx (Google Sheets with
// filters), 0_RESULTS.md and 0_RESULTS.log.
//
// Usage:
//   node scripts/build-results.mjs [папка] [--out папка] [--text слова]
//     [--role роли] [--grade грейд] [--format удалёнка|гибрид|офис]
//     [--city город] [--days N] [--help]

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { analyze } from '../start.mjs';
import { classifyPost } from './job-filter.mjs';
import {
  ROLE_LABELS,
  ROLE_ORDER,
  extractCity,
  extractCountry,
  extractExperience,
  extractGrade,
  extractLocationFormats,
  extractRole,
  extractStack,
  formatLabel,
  isResume,
  excludedKind,
  parseSalary,
} from './vacancy-fields.mjs';

const CARD_HEADING = /^#{2,3} \d+\. (.+?) \| #(\d+)\s*$/;
const COLUMNS = [
  'Формат',
  'Город',
  'Страна',
  'Роль',
  'Грейд',
  'Опыт',
  'Зарплата',
  'Стек',
  'Ссылка',
  'Дата',
];
// Excluded sections prepend a «Вид» column: what the post is (реклама, резюме, ...).
const EXCLUDED_COLUMNS = ['Вид', ...COLUMNS];
const ROLE_INDEX = new Map(ROLE_ORDER.map((slug, index) => [slug, index]));

export function usage() {
  return `Использование:
  node scripts/build-results.mjs [папка] [параметры]

Читает Markdown-файлы каналов из папки (по умолчанию — последняя папка в
results/) и пишет в неё пять файлов:
  0_RESULTS.json  — отсортированная выборка вакансий (её можно отдать ИИ);
  0_RESULTS.csv   — таблица для Google Sheets;
  0_RESULTS.xlsx  — та же таблица с готовыми фильтрами по столбцам
                    (открой Google Таблицы → «Файл» → «Импорт» → загрузи файл;
                    в файле три вкладки — «Вакансии», «Другое» и «Резюме»;
                    на каждой свой фильтр в строке заголовка: оставь, например,
                    только Фронтенд / Frontend, middle, «Удалённо» или «Минск»;
                    наведи курсор на клетку столбцов «Формат», «Город» или
                    «Страна» — всплывёт примечание «Оригинальный текст: …» с
                    формулировкой из поста, если она отличается от значения;
                    ссылки в столбце «Ссылка» кликабельные);
  0_RESULTS.md    — та же таблица текстом;
  0_RESULTS.log   — ход отбора с датой и временем каждой строки.

После скачивания списка каналов (--all, --list, --role) эта же выборка
собирается сама: отдельная команда не нужна.

Поля строки: формат, город, страна, роль, грейд, опыт, зарплата, стек, ссылка,
дата (DD.MM.YYYY). В 0_RESULTS.md ссылка кликабельная: [текст](url). Сортировка: сначала группы ролей (бэкенд, затем
фронтенд, ...), внутри группы — свежие сверху. Резюме и не-вакансии в
результат не попадают: скрипт печатает, сколько их исключено.
  Формат    — «Удалённо», «Гибрид», «Офис» или их сочетания через запятую
              («можно удалённо» — это «Гибрид»); «—», если в посте не сказано.
  Город     — нормализованное название города («Москва», «Санкт-Петербург»);
              «—», если город не назван. Из текста поста не угадывается.
  Страна    — «Россия», «Беларусь», «Казахстан» и другие; заполняется, если
              страна названа или её подсказывает город («Москва» → «Россия»);
              «—», если не указана. «Кроме РФ» страной не считается.

Под вакансиями в 0_RESULTS.md и 0_RESULTS.csv идут две секции для проверки
скрипта: «Другое (N)» и «Резюме (N)» — те же
столбцы и первым столбцом «Вид»: что это за пост (реклама, резюме, новость,
статья, обучение, конкурс/опрос, история/отзыв, прочее). Свежие сверху; отбор
--role, --grade, --format, --city, --text и --days на них не действует.
В 0_RESULTS.xlsx они вынесены на отдельные вкладки «Другое» и «Резюме»
с теми же столбцами и своим фильтром в строке заголовка.
В 0_RESULTS.json они лежат в excluded.not_vacancies и excluded.resumes
(поле kind), а в results — только вакансии.

Параметры:
  --out <папка>    куда писать файлы (по умолчанию — исходная папка)
  --text <слова>   все слова должны встретиться в тексте или заголовке
  --role <слаги>   роли через запятую: backend, frontend, mobile, qa, ...
  --grade <грейд>  junior, middle, senior, lead
  --format <вид>   удалёнка, гибрид или офис
  --city <город>   город в поле «Город» (например, Москва или Минск)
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
    return {
      resume: true,
      job: jobVerdict.isJob,
      record: null,
      row: makeRecord(card, hints, { fallbackTitle: true, kind: 'резюме' }),
    };
  }
  if (!jobVerdict.isJob) {
    return {
      resume: false,
      job: false,
      record: null,
      row: makeRecord(card, hints, {
        fallbackTitle: true,
        kind: excludedKind(text, { signals: jobVerdict.signals }),
      }),
    };
  }
  return { resume: false, job: true, record: makeRecord(card, hints) };
}

// Same columns for vacancies and for the excluded posts shown below them;
// excluded rows also carry `kind` (shown as the first column «Вид»).
// `fallbackTitle` lets a non-vacancy or resume use its first line as the title.
function makeRecord(card, hints, { fallbackTitle = false, kind = '' } = {}) {
  const text = card.text;
  const hint = String(hints.location || '').trim();
  // The location phrase from the post decides the format; the first lines of
  // the post are only a fallback when the phrase says nothing about format.
  let format = extractLocationFormats(hint);
  let formatSource = format ? hint : '';
  if (!format) {
    const line = text
      .split('\n')
      .map((l) => l.trim())
      .slice(0, 8)
      .find((l) => l && extractLocationFormats(l));
    if (line) {
      format = extractLocationFormats(line);
      formatSource = line;
    }
  }
  let title = String(hints.title || '')
    .replace(/\s+(?:Удалённо|Удалёнка|Гибрид|Офис|Remote)\s*$/iu, '')
    .trim();
  if (!title && fallbackTitle) {
    title = String(text.split('\n').map((line) => line.trim()).find(Boolean) || '').slice(0, 120).trim();
  }
  const role = extractRole(title, text);
  const salary = hints.salary || 'не указана';
  const parsedSalary = parseSalary(salary);
  return {
    channel: card.channel,
    date: formatDate(card.iso),
    posted_at: card.iso,
    title,
    company: hints.company || '',
    location: hint,
    format,
    format_source: formatSource,
    city: extractCity(hint),
    country: extractCountry(hint),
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
    ...(kind ? { kind } : {}),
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

export const NOT_VACANCIES_TITLE = 'Другое';
export const RESUMES_TITLE = 'Резюме';

const emptyExcluded = () => ({ notVacancies: [], resumes: [] });

const tableCells = (record) => [
  formatLabel(record.format) || '—',
  record.city || '—',
  record.country || '—',
  record.role_label,
  record.grade || '—',
  record.experience === 'не важен' ? '"не важен"' : record.experience,
  record.salary || 'не указана',
  (record.stack || []).join(', ') || '—',
  record.link,
  record.date,
];

// Hover notes for the normalized location cells: the original wording from the
// post, so the filter can be checked against the source. No note when the cell
// already shows the wording as is.
const HOVER_NOTE_PREFIX = 'Оригинальный текст: ';

function hoverNote(shown, origin) {
  const value = String(shown || '').trim();
  const source = String(origin || '').trim();
  if (!value || value === '—' || !source || source === '—' || source === value) return '';
  return `${HOVER_NOTE_PREFIX}${source}`;
}

const tableNotes = (record) => [
  hoverNote(formatLabel(record.format), record.format_source),
  hoverNote(record.city, record.location),
  hoverNote(record.country, record.location),
  ...Array(COLUMNS.length - 3).fill(''),
];

// Excluded rows get the kind first: Вид, Формат, Город, Страна, Роль, ..., Дата.
const excludedCells = (record) => [record.kind || 'прочее', ...tableCells(record)];

export function toCsv(records, excluded = emptyExcluded()) {
  const cell = (value) => {
    const s = String(value ?? '');
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rowLine = (record) => tableCells(record).map(cell).join(',');
  const excludedLine = (record) => excludedCells(record).map(cell).join(',');
  const lines = [COLUMNS.join(','), ...records.map(rowLine)];
  const section = (title, list) => {
    lines.push('');
    lines.push([title, ...Array(EXCLUDED_COLUMNS.length - 1).fill('')].map(cell).join(','));
    lines.push(EXCLUDED_COLUMNS.join(','));
    lines.push(...list.map(excludedLine));
  };
  section(`${NOT_VACANCIES_TITLE} (${excluded.notVacancies.length})`, excluded.notVacancies);
  section(`${RESUMES_TITLE} (${excluded.resumes.length})`, excluded.resumes);
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

// ---- 0_RESULTS.xlsx: a small, dependency-free xlsx (zip + SpreadsheetML) ----
// Three worksheets (Вакансии, Другое, Резюме). Each has a frozen header
// and one worksheet-level AutoFilter over its own rows, so Google Sheets opens
// every tab ready to filter by the values already in the cells (Роль, Грейд,
// Формат, Город, Страна, ...). A worksheet can carry only one basic filter in Google Sheets,
// which is why the excluded sections are on separate tabs.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function createZip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const compressed = deflateRawSync(data);
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt16LE(0, 10);
    header.writeUInt16LE(0x21, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(0, 28);
    local.push(header, nameBuf, compressed);

    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(8, 10);
    dir.writeUInt16LE(0, 12);
    dir.writeUInt16LE(0x21, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(compressed.length, 20);
    dir.writeUInt32LE(data.length, 24);
    dir.writeUInt16LE(nameBuf.length, 28);
    dir.writeUInt16LE(0, 30);
    dir.writeUInt16LE(0, 32);
    dir.writeUInt16LE(0, 34);
    dir.writeUInt16LE(0, 36);
    dir.writeUInt32LE(0, 38);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, nameBuf);
    offset += header.length + nameBuf.length + compressed.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...local, centralBuf, end]);
}

const xmlEscape = (value) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const xmlAttr = (value) => xmlEscape(value).replace(/"/g, '&quot;');

const columnName = (index) => {
  let n = index + 1;
  let name = '';
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
};

// ---- 0_RESULTS.xlsx formatting ----
// Edit these knobs to change the generated workbook.
// Column widths are keyed by header name so every tab lines up.
const XLSX_WIDTHS = {
  'Вид': 14,
  'Формат': 16,
  'Город': 22,
  'Страна': 14,
  'Роль': 24,
  'Грейд': 10,
  'Опыт': 14,
  'Зарплата': 22,
  'Стек': 34,
  'Ссылка': 44,
  'Дата': 12,
};
const XLSX_DEFAULT_WIDTH = 16;
const XLSX_FONT_NAME = 'Calibri';
const XLSX_FONT_SIZE = 11;
const XLSX_HEADER_STYLE = 1;
const XLSX_HYPERLINK_STYLE = 2;
const XLSX_HYPERLINK_COLOR = 'FF0563C1';
// Any cell in the «Ссылка» column holding an http(s) URL becomes a real
// hyperlink: the cell keeps the URL as its text and links to it.
const XLSX_LINK_COLUMN = 'Ссылка';

function xlsxSheets(records, excluded) {
  return [
    {
      name: 'Вакансии',
      columns: COLUMNS,
      rows: records.map((record) => tableCells(record)),
      notes: records.map((record) => tableNotes(record)),
    },
    {
      name: NOT_VACANCIES_TITLE,
      columns: EXCLUDED_COLUMNS,
      rows: excluded.notVacancies.map((record) => excludedCells(record)),
      notes: excluded.notVacancies.map((record) => ['', ...tableNotes(record)]),
    },
    {
      name: 'Резюме',
      columns: EXCLUDED_COLUMNS,
      rows: excluded.resumes.map((record) => excludedCells(record)),
      notes: excluded.resumes.map((record) => ['', ...tableNotes(record)]),
    },
  ];
}

// "A2" -> { column: 0, row: 1 } (zero-based, as VML ClientData wants).
function cellPosition(ref) {
  const m = String(ref).match(/^([A-Z]+)(\d+)$/);
  const column = [...m[1]].reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0) - 1;
  return { column, row: Number(m[2]) - 1 };
}

// Legacy notes (Excel comments / Google Sheets notes): the hover text.
function commentsXml(notes) {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<authors><author>Скрипт</author></authors><commentList>' +
    notes
      .map(
        (note) =>
          `<comment ref="${note.ref}" authorId="0"><text><r><t${/^\s|\s$/.test(note.text) ? ' xml:space="preserve"' : ''}>${xmlEscape(note.text)}</t></r></text></comment>`,
      )
      .join('') +
    '</commentList></comments>'
  );
}

// The VML drawing that carries the comment boxes; Excel requires it next to
// xl/commentsN.xml, Google Sheets imports the comments as cell notes.
function vmlDrawing(notes) {
  const shapes = notes
    .map((note, i) => {
      const { column, row } = cellPosition(note.ref);
      return (
        `<v:shape id="_x0000_s${1025 + i}" type="#_x0000_t202" ` +
        `style="position:absolute;margin-left:59pt;margin-top:1pt;width:120pt;height:54pt;z-index:${i + 1};visibility:hidden" ` +
        'fillcolor="#ffffe1" o:insetmode="auto">' +
        '<v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/>' +
        '<v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox>' +
        '<x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/>' +
        `<x:Anchor>${column + 1}, 15, ${row}, 2, ${column + 3}, 15, ${row + 4}, 4</x:Anchor>` +
        `<x:AutoFill>False</x:AutoFill><x:Row>${row}</x:Row><x:Column>${column}</x:Column></x:ClientData></v:shape>`
      );
    })
    .join('');
  return (
    '<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
    '<o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout>' +
    '<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe">' +
    '<v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>' +
    shapes +
    '</xml>'
  );
}

function sheetXml(sheet, index) {
  const rows = [
    { cells: sheet.columns, style: XLSX_HEADER_STYLE },
    ...sheet.rows.map((cells, rowIndex) => ({ cells, notes: sheet.notes?.[rowIndex] })),
  ];
  const lastRow = rows.length;
  const lastCol = columnName(sheet.columns.length - 1);
  const linkIndex = sheet.columns.indexOf(XLSX_LINK_COLUMN);
  const hyperlinks = [];
  const notes = [];
  const cols = sheet.columns
    .map(
      (name, columnIndex) =>
        `<col min="${columnIndex + 1}" max="${columnIndex + 1}" width="${XLSX_WIDTHS[name] ?? XLSX_DEFAULT_WIDTH}" customWidth="1"/>`,
    )
    .join('');
  const rowXml = rows
    .map(({ cells, style, notes: rowNotes }, rowIndex) => {
      const r = rowIndex + 1;
      const cellXml = cells
        .map((value, colIndex) => {
          const text = String(value ?? '');
          if (!text) return '';
          const ref = `${columnName(colIndex)}${r}`;
          if (rowNotes?.[colIndex]) notes.push({ ref, text: rowNotes[colIndex] });
          const isLink = colIndex === linkIndex && /^https?:\/\//i.test(text);
          if (isLink) hyperlinks.push({ ref, target: text });
          const styleAttr = style
            ? ` s="${style}"`
            : isLink
              ? ` s="${XLSX_HYPERLINK_STYLE}"`
              : '';
          const space = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : '';
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t${space}>${xmlEscape(text)}</t></is></c>`;
        })
        .join('');
      return `<row r="${r}">${cellXml}</row>`;
    })
    .join('');
  const hyperlinksXml = hyperlinks.length
    ? '<hyperlinks>' +
      hyperlinks.map((link, i) => `<hyperlink ref="${link.ref}" r:id="rId${i + 1}"/>`).join('') +
      '</hyperlinks>'
    : '';
  const relationships = hyperlinks.map(
    (link, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xmlAttr(link.target)}" TargetMode="External"/>`,
  );
  let legacyDrawingXml = '';
  let commentsPart = '';
  let vmlPart = '';
  if (notes.length) {
    const commentsId = relationships.length + 1;
    const vmlId = commentsId + 1;
    relationships.push(
      `<Relationship Id="rId${commentsId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="../comments${index + 1}.xml"/>`,
      `<Relationship Id="rId${vmlId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing" Target="../drawings/vmlDrawing${index + 1}.vml"/>`,
    );
    legacyDrawingXml = `<legacyDrawing r:id="rId${vmlId}"/>`;
    commentsPart = commentsXml(notes);
    vmlPart = vmlDrawing(notes);
  }
  const rels = relationships.length
    ? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      relationships.join('') +
      '</Relationships>'
    : '';
  const selected = index === 0 ? ' tabSelected="1"' : '';
  const xml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<dimension ref="A1:${lastCol}${lastRow}"/>` +
    `<sheetViews><sheetView${selected} workbookViewId="0">` +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/>' +
    '</sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    `<cols>${cols}</cols>` +
    `<sheetData>${rowXml}</sheetData>` +
    `<autoFilter ref="A1:${lastCol}${lastRow}"/>` +
    hyperlinksXml +
    legacyDrawingXml +
    '</worksheet>';
  return { xml, rels, comments: commentsPart, vml: vmlPart };
}

export function toXlsx(records, excluded = emptyExcluded()) {
  const sheets = xlsxSheets(records, excluded);
  const rendered = sheets.map((sheet, index) => sheetXml(sheet, index));
  const sheetOverrides = sheets
    .map(
      (_, index) =>
        `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('');
  const commentOverrides = rendered
    .map((item, index) =>
      item.comments
        ? `<Override PartName="/xl/comments${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/>`
        : '',
    )
    .join('');
  const workbookSheets = sheets
    .map(
      (sheet, index) =>
        `<sheet name="${xmlEscape(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
    )
    .join('');
  const workbookRels =
    sheets
      .map(
        (_, index) =>
          `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
      )
      .join('') +
    `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
  const entries = [
    {
      name: '[Content_Types].xml',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        sheetOverrides +
        commentOverrides +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        `<sheets>${workbookSheets}</sheets>` +
        '</workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        workbookRels +
        '</Relationships>',
    },
    {
      name: 'xl/styles.xml',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        `<fonts count="3"><font><sz val="${XLSX_FONT_SIZE}"/><name val="${XLSX_FONT_NAME}"/></font>` +
        `<font><b/><sz val="${XLSX_FONT_SIZE}"/><name val="${XLSX_FONT_NAME}"/></font>` +
        `<font><u/><sz val="${XLSX_FONT_SIZE}"/><color rgb="${XLSX_HYPERLINK_COLOR}"/><name val="${XLSX_FONT_NAME}"/></font></fonts>` +
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        `<xf numFmtId="0" fontId="${XLSX_HEADER_STYLE}" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
        `<xf numFmtId="0" fontId="${XLSX_HYPERLINK_STYLE}" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
        '</cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
        '</styleSheet>',
    },
    ...rendered.flatMap((item, index) => {
      const items = [{ name: `xl/worksheets/sheet${index + 1}.xml`, data: item.xml }];
      if (item.rels) items.push({ name: `xl/worksheets/_rels/sheet${index + 1}.xml.rels`, data: item.rels });
      if (item.comments) items.push({ name: `xl/comments${index + 1}.xml`, data: item.comments });
      if (item.vml) items.push({ name: `xl/drawings/vmlDrawing${index + 1}.vml`, data: item.vml });
      return items;
    }),
  ];
  return createZip(entries.map(({ name, data }) => ({ name, data: Buffer.from(data, 'utf8') })));
}

export function toMarkdown(records, source = '', excluded = emptyExcluded()) {
  const escape = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const markdownRow = (record, cells, columns) => {
    const out = cells.slice();
    const linkIndex = columns.indexOf('Ссылка');
    const textIndex = columns.indexOf('Текст ссылки');
    if (linkIndex > -1) out[linkIndex] = `[${escape(record.link_text || record.link)}](${record.link})`;
    if (textIndex > -1) out[textIndex] = escape(record.link_text || '');
    return `| ${out.map(escape).join(' | ')} |`;
  };
  const rows = records.map((record) => markdownRow(record, tableCells(record), COLUMNS));
  const head = `| ${COLUMNS.join(' | ')} |`;
  const sep = `| ${COLUMNS.map(() => '---').join(' | ')} |`;
  const section = (title, list) => [
    '',
    `## ${title} (${list.length})`,
    '',
    `| ${EXCLUDED_COLUMNS.join(' | ')} |`,
    `| ${EXCLUDED_COLUMNS.map(() => '---').join(' | ')} |`,
    ...list.map((record) => markdownRow(record, excludedCells(record), EXCLUDED_COLUMNS)),
  ];
  const intro = [
    source ? `Папка: ${source}` : '',
    `вакансий: ${records.length}`,
    `другое: ${excluded.notVacancies.length}`,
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

    const total = records.length + resumes + other;
    write(`Найдено записей: ${total}. Из них вакансий: ${records.length}; резюме: ${resumes}; другое: ${other}`);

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

    write('создаю таблицу 0_RESULTS.xlsx');
    await writeFile(join(target, '0_RESULTS.xlsx'), toXlsx(records, excluded));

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
