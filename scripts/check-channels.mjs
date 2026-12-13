#!/usr/bin/env node
// I/O shell around the rules in check-channels-core.mjs: this is the only file
// that touches the network, channels.json and evidence/channels_check.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkChannel,
  parseCliOptions,
  recheckRows,
  summarize,
  validateCliOptions,
} from './check-channels-core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'evidence', 'channels_check.json');

const options = parseCliOptions(process.argv.slice(2));
const invalid = validateCliOptions(options);
if (invalid) {
  console.error(invalid);
  process.exit(1);
}

const outPath = path.resolve(options.out || OUT);
const { limit, concurrency, delay, url: onlyUrl } = options;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

// No try/catch here: the core retries a thrown request and records the final
// failure as UNVERIFIED.
async function getPage(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    const html = await res.text();
    return { httpStatus: res.status, finalUrl: res.url || url, html };
  } finally {
    clearTimeout(timer);
  }
}

const groups = JSON.parse(fs.readFileSync(path.join(ROOT, 'channels.json'), 'utf8'));
const rows = [];
const seen = new Set();
for (const group of groups) {
  for (const url of group.channels || []) {
    if (seen.has(url)) continue;
    seen.add(url);
    const source = (group.sources?.[url] || [])[0] || group.source || '(no source)';
    rows.push({ url, source });
  }
}
const targets = limit > 0 ? rows.slice(0, limit) : rows;
const finalTargets = onlyUrl ? targets.filter((row) => row.url === onlyUrl) : targets;
if (onlyUrl && finalTargets.length === 0) {
  console.error(`--url не найден в channels.json: ${onlyUrl}`);
  process.exit(1);
}

let idx = 0;
const results = [];
async function worker() {
  while (idx < finalTargets.length) {
    const row = finalTargets[idx++];
    const result = await checkChannel(row.url, { getPage, sleep });
    results.push({ source: row.source, ...result });
    console.log(`${result.status.padEnd(6)} ${row.url} | ${result.reason}`);
    if (delay) await sleep(delay);
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));
await recheckRows(results, { getPage, sleep, log: console.log });

results.sort((a, b) => a.url.localeCompare(b.url));
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(results, null, 2) + '\n');

const s = summarize(results);
console.log(`wrote ${outPath}: ${s.total} links, ${s.ok} OK, ${s.broken} BROKEN, ${s.unverified} UNVERIFIED`);
if (s.rechecked) {
  console.log(`recheck: ${s.rechecked} suspect row(s) -> ${s.recheckedOk} OK, ${s.recheckedBroken} BROKEN, ${s.recheckedUnverified} UNVERIFIED`);
  for (const row of results.filter((r) => r.recheck && r.status === 'BROKEN')) {
    console.log(`recheck still BROKEN: ${row.url} (${row.reason})`);
  }
  for (const row of results.filter((r) => r.recheck && r.status === 'UNVERIFIED')) {
    console.log(`recheck unverified: ${row.url} (${row.reason})`);
  }
}
