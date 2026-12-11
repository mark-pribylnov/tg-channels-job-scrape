import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INPUT = path.join(ROOT, 'channels.json');
const OUT = path.join(ROOT, '.cache', 'channels-raw.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const data = JSON.parse(fs.readFileSync(INPUT, 'utf8'));
const all = [...new Set(data.flatMap((g) => g.channels || []))];

function handleOf(url) {
  const u = url.replace(/^https?:\/\/telegram\.me\//, 'https://t.me/');
  const m = u.match(/^https:\/\/t\.me\/([A-Za-z0-9_]+)(?:\/\d+)?(?:\?.*)?$/);
  return m ? m[1] : null;
}

const raw = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const pending = all.map((url) => ({ url, handle: handleOf(url) })).filter((x) => x.handle && !raw[x.url]);
console.log('total', all.length, 'already cached', Object.keys(raw).length, 'pending', pending.length);

const un = (s) =>
  s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

async function fetchOne(url, handle, attempt = 1) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(`https://t.me/s/${handle}`, {
      headers: { 'user-agent': UA, 'accept-language': 'ru,en;q=0.8' },
      signal: ctrl.signal,
    });
    if (res.status === 429 || res.status >= 500) throw new Error('HTTP ' + res.status);
    const html = await res.text();
    if (res.status !== 200) throw new Error('HTTP ' + res.status);
    const ogTitle = html.match(/<meta property="og:title" content="([^"]*)"/);
    const ogDesc = html.match(/<meta property="og:description" content="([^"]*)"/);
    const divDesc = html.match(/<div class="tgme_channel_info_description">([\s\S]*?)<\/div>/);
    const counter = html.match(/<div class="tgme_channel_info_counter"><span class="counter_value">([^<]+)<\/span> <span class="counter_type">([^<]+)<\/span>/);
    const msgs = [...html.matchAll(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/g)].map((m) => un(m[1]));
    const notFound = /tgme_page_title/.test(html) && !/tgme_channel_info/.test(html);
    return {
      ok: true,
      title: ogTitle ? un(ogTitle[1]) : null,
      description: divDesc ? un(divDesc[1]) : ogDesc ? un(ogDesc[1]) : null,
      counter: counter ? { value: counter[1].trim(), type: counter[2].trim() } : null,
      messages: msgs.slice(-20),
      notFound,
      fetchedAt: new Date().toISOString(),
    };
  } catch (e) {
    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, 1000 * attempt + Math.random() * 800));
      return fetchOne(url, handle, attempt + 1);
    }
    return { ok: false, error: String(e.message || e), fetchedAt: new Date().toISOString() };
  } finally {
    clearTimeout(timer);
  }
}

let done = 0;
let idx = 0;
const CONC = 6;
async function worker() {
  while (idx < pending.length) {
    const item = pending[idx++];
    raw[item.url] = await fetchOne(item.url, item.handle);
    done++;
    if (done % 25 === 0) {
      fs.writeFileSync(OUT, JSON.stringify(raw, null, 1));
      console.log(`progress ${done}/${pending.length}`);
    }
  }
}
await Promise.all(Array.from({ length: CONC }, worker));
fs.writeFileSync(OUT, JSON.stringify(raw, null, 1));
const bad = Object.entries(raw).filter(([, v]) => !v.ok || v.notFound).length;
console.log('done', done, 'bad', bad, 'saved', OUT);
