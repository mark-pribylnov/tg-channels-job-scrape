#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import {
  allowTextMentions,
  anchorSelector,
  collectTelegramLinks,
  extractMentionedHandles,
  extractMentionedLinks,
  mergePages,
} from './telegram-links.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT = path.join(ROOT, 'channels.json');
const DEFAULT_DENYLIST = path.join(ROOT, 'evidence', 'removed-channels.json');

function usage() {
  console.log(`Собрать ссылки t.me со страниц и обновить channels.json.

Использование:
  node scripts/extract-telegram-links.mjs [--file sources.txt] [--out channels.json] [--denylist evidence/removed-channels.json] [--headless] [--at-mentions] [URL ...]

  --file <файл>      список страниц, по одной в строке (# — комментарий)
  --out <файл>       куда писать результат (по умолчанию channels.json)
  --denylist <файл>  что не добавлять (по умолчанию evidence/removed-channels.json)
  --headless         без видимого окна браузера (по умолчанию окно видно)
  --at-mentions      читать @handle из видимого текста страницы: для списков, где каналы
                     написаны без t.me-ссылок; боты и @handle самого сайта пропускаются
  -h, --help         эта справка

Форматы файла:
  - массив ссылок: ["https://t.me/канал"];
  - массив групп { source, channels } (старый формат);
  - массив ролей { role, label, channels, sources } (текущий channels.json).

Для ролевого формата источники обновляются в поле sources каждого канала.
sources хранит, из каких страниц пришёл канал: поэтому повторный проход
обновляет только просмотренные страницы и не теряет каналы из других подборок.
Новые каналы, которых ещё нет в списке, попадают в группу role=unclassified.

evidence/removed-channels.json — список удалённых каналов. Всё, что в нём есть, не добавляется
и вычищается из списка, даже если ссылка снова встретилась на странице.

Страница, на которой не нашлось ни одной ссылки, пропускается: её каналы и sources не
трогаются, а команда завершается с кодом 1. Это признак anti-bot страницы или смены вёрстки,
а не пустого источника.

Карточки tgstat (tgstat.ru/channel/@handle и tgstat.com/<locale>/channel/@handle)
превращаются в https://t.me/handle; чаты и каналы без @username не импортируются.`);
}

function parseArgs(argv) {
  const opts = { headed: true, file: null, out: DEFAULT_OUT, denylist: DEFAULT_DENYLIST, sources: [], atMentions: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--headed') opts.headed = true;
    else if (arg === '--headless') opts.headed = false;
    else if (arg === '--at-mentions') opts.atMentions = true;
    else if (arg === '--file') opts.file = argv[++index];
    else if (arg === '--out') opts.out = path.resolve(argv[++index]);
    else if (arg === '--denylist') opts.denylist = path.resolve(argv[++index]);
    else if (arg === '--help' || arg === '-h') {
      usage();
      process.exit(0);
    } else if (arg.startsWith('-')) {
      throw new Error(`Неизвестный флаг: ${arg}`);
    } else opts.sources.push(arg);
  }
  return opts;
}

async function readSources(opts) {
  const list = [];
  if (opts.file) {
    const text = (await readFile(path.resolve(opts.file), 'utf8')).replace(/^\uFEFF/, '');
    for (const line of text.split(/\r?\n/)) {
      const value = line.trim();
      if (!value || value.startsWith('#')) continue;
      list.push(value);
    }
  }
  list.push(...opts.sources);
  return [...new Set(list)];
}

async function loadDenylist(file) {
  let text;
  try {
    text = (await readFile(file, 'utf8')).replace(/^\uFEFF/, '');
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw new Error(`${file}: ${error.message}`);
  }
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : data.removed || [];
  return list
    .map((item) => (typeof item === 'string' ? item : item?.url))
    .filter(Boolean);
}

async function settle(page) {
  try {
    await page.waitForLoadState('networkidle', { timeout: 15000 });
  } catch {
    // Some pages never go idle (ads, long polling); continue with what is there.
  }
  await page
    .evaluate(async () => {
      const step = Math.round(window.innerHeight * 0.9);
      for (let index = 0; index < 30; index += 1) {
        const before = window.scrollY;
        window.scrollBy(0, step);
        await new Promise((resolve) => setTimeout(resolve, 150));
        if (window.scrollY === before) break;
      }
      window.scrollTo(0, 0);
    })
    .catch(() => {});
  await page.waitForTimeout(750);
}

function siteHandle(source) {
  try {
    return new URL(source).hostname.replace(/^www\./i, '').split('.')[0].toLowerCase();
  } catch {
    return '';
  }
}

function dropBotsAndSiteHandle(links, source) {
  const own = siteHandle(source);
  return links.filter((url) => {
    const handle = url
      .replace(/^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\//i, '')
      .split(/[/?#]/)[0]
      .toLowerCase();
    return Boolean(handle) && !handle.endsWith('bot') && handle !== own;
  });
}

async function extractFromPage(browser, source, opts) {
  const context = await browser.newContext({
    locale: 'ru-RU',
    viewport: { width: 1366, height: 900 },
  });
  try {
    const page = await context.newPage();
    await page.goto(source, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await settle(page);
    const selector = anchorSelector(source);
    const { hrefs, text } = await page.evaluate((anchorSelectorValue) => ({
      hrefs: Array.from(document.querySelectorAll(anchorSelectorValue)).map(
        (anchor) => anchor.href,
      ),
      text: document.body ? document.body.innerText : '',
    }), selector);
    const textLinks = allowTextMentions(source) ? extractMentionedLinks(text) : [];
    const handleLinks =
      opts.atMentions && allowTextMentions(source)
        ? extractMentionedHandles(text, { ignore: [siteHandle(source)] })
        : [];
    const links = collectTelegramLinks([...hrefs, ...textLinks, ...handleLinks]);
    return opts.atMentions ? dropBotsAndSiteHandle(links, source) : links;
  } finally {
    await context.close();
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const sources = await readSources(opts);
  if (!sources.length) {
    console.error('Нет ссылок на страницы. Передай URL или --file sources.txt.');
    process.exit(2);
  }

  console.log(`Страниц: ${sources.length}. Браузер: ${opts.headed ? 'видимый' : 'без окна'}.`);
  const browser = await chromium.launch({ headless: !opts.headed });
  const pages = [];
  const failures = [];
  const emptySources = [];
  try {
    for (const [index, source] of sources.entries()) {
      console.log(`[${index + 1}/${sources.length}] ${source}`);
      try {
        const channels = await extractFromPage(browser, source, opts);
        if (channels.length) {
          pages.push({ source, channels });
          console.log(`  найдено ссылок: ${channels.length}`);
        } else {
          emptySources.push(source);
          console.log('  ВНИМАНИЕ: 0 ссылок — страница пропущена, sources не изменены');
        }
      } catch (error) {
        failures.push(source);
        console.log(`  ошибка: ${String(error.message).split('\n')[0]}`);
      }
    }
  } finally {
    await browser.close();
  }

  const entries = JSON.parse((await readFile(opts.out, 'utf8')).replace(/^\uFEFF/, ''));
  if (!Array.isArray(entries)) throw new Error(`${opts.out}: ожидался массив записей`);

  const denylist = await loadDenylist(opts.denylist);
  const result = mergePages(entries, pages, { denylist });
  await writeFile(opts.out, `${JSON.stringify(result.entries, null, 2)}\n`, 'utf8');

  const linkCount = pages.reduce((sum, page) => sum + page.channels.length, 0);
  console.log('');
  console.log(`Готово: ссылок ${linkCount}, страниц ${pages.length}, ошибок ${failures.length}.`);
  console.log(`Отсеяно по evidence/removed-channels.json: ${result.skipped || 0} (в списке ${denylist.length}).`);
  if (result.mode === 'roles') {
    console.log(
      `channels.json: обновлено связей ${result.updated}, добавлено каналов ${result.appended}, удалено каналов ${result.removed}.`,
    );
  } else {
    console.log(
      `channels.json: заполнено слотов ${result.filled}, добавлено ${result.appended}, обновлено ${result.updated}.`,
    );
  }
  console.log(`Файл: ${opts.out}`);
  if (failures.length) {
    console.log('Не удалось открыть:');
    for (const source of failures) console.log(`  ${source}`);
    process.exitCode = 1;
  }
  if (emptySources.length) {
    console.log('Пропущены страницы без ссылок (sources не изменены):');
    for (const source of emptySources) console.log(`  ${source}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
