#!/usr/bin/env node
// Turns a telegram-dump text file into a short vacancy list:
//   date | position | location
//
// Usage:
//   node vacancies-to-list.mjs telegram_workvc_100.txt workvc_vacancies
//   produces workvc_vacancies.csv (Excel) and workvc_vacancies.txt (readable)

import { readFileSync, writeFileSync } from 'node:fs';

const [, , inFile = 'telegram_workvc_100.txt', outBase = 'workvc_vacancies'] = process.argv;

const raw = readFileSync(inFile, 'utf8').replace(/^\uFEFF/, '');
const blocks = raw.split(/\n=== /).slice(1);

const stripEmoji = (s) =>
  s
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D\u20E3]/gu, '')
    .replace(/^[\s:•▪►▶*·-]+/u, '')
    .replace(/\s+/g, ' ')
    .trim();

const isLocationLine = (l) =>
  /^(Удал[её]нка|Удалёнка|Гибрид|Офис|Москва|Санкт-Петербург|Минск|Ессентуки)/i.test(l.trim());

const looksLikeSalary = (l) => /(?:^|[,:(]\s*)(?:от|до|около|~)?\s*[\d$€£₽]/iu.test(l.trim());

const isSectionLine = (l) =>
  /^(?:🗞|💬|📩|⚖️|📌|❗|➖|•)/u.test(l.trim()) ||
  /(Что делать|Какие требования|Куда откликаться|Какие условия)/iu.test(l.trim());

function cleanTitle(text) {
  let s = stripEmoji(text);
  s = s.split(/\s*—\s*/)[0]; // drop "— Company"
  s = s.replace(/\s*\|\s*(?:от\s*)?[\d$€£₽].*$/u, ''); // drop "| 80 000–100 000 ₽"
  s = s.replace(/\s*\|\s*(?:ЗП|зарплата|оклад).*$/iu, '');
  s = s.replace(/\s+/g, ' ').replace(/[.;,\s]+$/, '').trim();
  return s || 'не указана';
}

function cleanLocation(line) {
  if (!line) return 'не указана';
  let s = line.trim().replace(/^[•▪\-–—\s]+/u, '');
  s = s.split('.')[0]; // first sentence only
  s = s.replace(/,\s*(?:от|до|около|~)?\s*[\d$€£₽].*$/u, ''); // ", от 80 000 р." / ", до 150 000 р."
  s = s.replace(/,\s*(?:ЗП|зарплата|оклад).*$/iu, ''); // ", ЗП обсуждается"
  s = s.replace(/\s+/g, ' ').replace(/[,;]+$/, '').trim();
  return s || 'не указана';
}

function parseBlock(block) {
  const nl = block.indexOf('\n');
  const header = nl === -1 ? block : block.slice(0, nl);
  const body = nl === -1 ? '' : block.slice(nl + 1);

  const date = (header.match(/^(\d{4}-\d{2}-\d{2})/) || [])[1] ?? '';
  const lines = body.split('\n');

  // Title = the first paragraph (title + maybe "(Wildberries, Ozon)" or "— JETLYN").
  const i = lines.findIndex((l) => l.trim());
  if (i === -1) return { date, position: 'не указана', location: 'не указана' };

  const titleParts = [];
  for (let k = i; k < lines.length; k++) {
    const l = lines[k].trim();
    if (!l) break;
    if (titleParts.length > 0 && (isLocationLine(l) || looksLikeSalary(l) || isSectionLine(l))) break;
    titleParts.push(l);
  }
  const titleRaw = titleParts.join(' ');

  const locationLine = lines.map((l) => l.trim()).find((l) => isLocationLine(l));

  return {
    date,
    position: cleanTitle(titleRaw),
    location: cleanLocation(locationLine),
  };
}

const rows = blocks.map(parseBlock).filter((r) => r.date);

// CSV for Excel (BOM + semicolon so Russian Windows Excel splits columns correctly).
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const csv =
  '\uFEFFdate;position;location\r\n' +
  rows.map((r) => [r.date, q(r.position), q(r.location)].join(';')).join('\r\n') +
  '\r\n';
writeFileSync(`${outBase}.csv`, csv, 'utf8');

// Readable text table.
const wDate = 10;
const wPos = Math.max(...rows.map((r) => r.position.length));
const wLoc = Math.max(...rows.map((r) => r.location.length));
const pad = (s, w) => s + ' '.repeat(Math.max(0, w - s.length));
const txt =
  `${pad('Дата', wDate)} | ${pad('Должность', wPos)} | Локация\n` +
  `${'-'.repeat(wDate)}-+-${'-'.repeat(wPos)}-+-${'-'.repeat(wLoc)}\n` +
  rows.map((r) => `${pad(r.date, wDate)} | ${pad(r.position, wPos)} | ${r.location}`).join('\n') +
  '\n';
writeFileSync(`${outBase}.txt`, txt, 'utf8');

console.log(`Строк: ${rows.length}`);
console.log(`-> ${outBase}.csv (Excel)`);
console.log(`-> ${outBase}.txt (текст)`);
