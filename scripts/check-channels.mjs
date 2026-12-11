#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'evidence', 'channels_check.json');
const args = process.argv.slice(2);
const has = (name) => args.includes(name);
const value = (name, fallback) => (has(name) ? args[args.indexOf(name) + 1] : fallback);
const outPath = path.resolve(value('--out', OUT));
const limit = has('--limit') ? Number(value('--limit', '0')) : 0;
const concurrency = Math.max(1, Number(value('--concurrency', '1')));
const delay = Math.max(0, Number(value('--delay', '800')));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
const onlyUrl = value('--url', null);
const finalTargets = onlyUrl ? targets.filter((row) => row.url === onlyUrl) : targets;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const un = (s) =>
  (s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#33;/g, '!')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

async function check(url, attempt = 1) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    const html = await res.text();
    const description = un((html.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || '');
    const extra = un((html.match(/<div class="tgme_page_extra">([\s\S]*?)<\/div>/) || [])[1] || '');
    const action = un((html.match(/<a[^>]*class="tgme_action_button[^"]*"[^>]*>([\s\S]*?)<\/a>/) || [])[1] || '');
    const pageTitle = un((html.match(/<div class="tgme_page_title"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
    const titleTag = un((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
    const title = un((html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || pageTitle || titleTag);
    const kind = /\/\+|\/joinchat\//.test(url) ? 'invite' : /\/addlist\//.test(url) ? 'folder' : 'public';
    const hasCount = /\d[\d\s]*\s*(subscriber|member|online)/i.test(extra);
    const isView = /^Telegram: View @/i.test(titleTag);
    const genericContact = /^Telegram: Contact @/i.test(titleTag) || /^Telegram: Contact @/i.test(title);
    const genericInvite = /^Join group chat on Telegram$/i.test(title) || /^Telegram: Join Group Chat$/i.test(titleTag);
    const shouldRetry =
      attempt < 4 &&
      ((kind === 'public' && genericContact && !isView) || (kind === 'invite' && genericInvite && !hasCount));
    if (shouldRetry) {
      await sleep(1200 * attempt);
      return check(url, attempt + 1);
    }
    let status = 'OK';
    let reason = 'public';
    let titleOut = title;
    if (kind === 'folder') {
      reason = 'folder';
    } else if (kind === 'invite') {
      reason = 'private invite';
      if (genericInvite && !hasCount) {
        status = 'BROKEN';
        reason = 'invalid/expired invite link';
      }
    } else if (isView) {
      reason = hasCount ? 'public' : 'public (preview-limited)';
    } else if (genericContact) {
      status = 'BROKEN';
      reason = 'username does not exist';
    }
    return {
      url,
      checked_url: url,
      http_status: res.status,
      final_url: res.url || url,
      status,
      reason,
      title: titleOut,
      extra: extra || null,
      ...(description ? { description } : {}),
      ...(action ? { action } : {}),
      ...(pageTitle ? { page_title: pageTitle } : {}),
    };
  } catch (error) {
    if (attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
      return check(url, attempt + 1);
    }
    return {
      url,
      checked_url: url,
      http_status: 0,
      final_url: url,
      status: 'BROKEN',
      reason: `fetch failed: ${error.message}`,
      title: '',
      extra: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

let idx = 0;
const results = [];
async function worker() {
  while (idx < finalTargets.length) {
    const row = finalTargets[idx++];
    const result = await check(row.url);
    results.push({ source: row.source, ...result });
    console.log(`${result.status.padEnd(6)} ${row.url} | ${result.reason}`);
    if (delay) await sleep(delay);
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));
results.sort((a, b) => a.url.localeCompare(b.url));
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(results, null, 2) + '\n');
const ok = results.filter((row) => row.status === 'OK').length;
const broken = results.length - ok;
console.log(`wrote ${outPath}: ${results.length} links, ${ok} OK, ${broken} BROKEN`);
