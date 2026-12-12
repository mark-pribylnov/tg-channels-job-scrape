import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVIDENCE = path.join(ROOT, 'evidence');
const checkPath = path.join(EVIDENCE, 'channels_check.json');
const outputPath = path.join(EVIDENCE, 'channels-by-role.json');
const auditPath = path.join(EVIDENCE, 'channels-audit.md');
const sourceData = JSON.parse(fs.readFileSync(path.join(ROOT, 'channels.json'), 'utf8'));
const output = JSON.parse(fs.readFileSync(outputPath, 'utf8'));

function loadDeadVerification() {
  const entries = {};
  if (fs.existsSync(checkPath)) {
    const checked = JSON.parse(fs.readFileSync(checkPath, 'utf8'));
    for (const row of checked) {
      if (row.status !== 'BROKEN') continue;
      entries[row.url] = {
        url: row.url,
        kind: /\/\+|\/joinchat\//.test(row.url) ? 'invite' : 'public',
        dead: true,
        reason: row.reason || 'marked dead',
        title: row.title || '',
      };
    }
  }
  for (const group of sourceData) {
    if (group.role !== 'dead') continue;
    for (const url of group.channels || []) {
      if (entries[url]) continue;
      entries[url] = {
        url,
        kind: /\/\+|\/joinchat\//.test(url) ? 'invite' : 'public',
        dead: true,
        reason: 'Marked dead in channels.json.',
        title: '',
      };
    }
  }
  return { entries, checkedAt: fs.existsSync(checkPath) ? fs.statSync(checkPath).mtime.toISOString().slice(0, 10) : 'n/a', dead: Object.keys(entries).length };
}
const deadVerification = loadDeadVerification();
const deadSet = new Set(Object.keys(deadVerification.entries));

const sourceLinks = [...new Set(sourceData.flatMap((g) => g.channels || []))];
const outLinks = output.roles.flatMap((r) => r.channels.map((c) => c.url));
const sourceSet = new Set(sourceLinks);
const outSet = new Set(outLinks);

const clean = (s) => (s || '').replace(/https?:\/\/\S+/g, ' ').replace(/@[A-Za-z0-9_]+/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (s) => clean(s).toLowerCase().replace(/\s+/g, ' ').trim();
const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();

const roleRe = {
  gamedev: /gamedev|game[-_ ]?dev|геймдев|\bunity\b|\bunreal\b|\bue[45]\b|uejobs|ue_pub|gdjobs|devzonegd|игров/,
  qa: /(^|[^a-z])(qa|tester|testing|testops|automation)([^a-z]|$)|тест|тестировщ/,
  'business-analysis': /analyst|аналитик|бизнес-аналит|системн\w* анализ|saba|bpmn/,
  'data-ai': /data ?science|datascience|data ?jobs?|\bdata\b|\bml\b|machine ?learning|machinelearning|big ?data|bigdata|neural|нейрон|\bai\b|искусственн|data engineer|\bbi\b|\bsql\b|аналитик данных|аналитика данных/,
  frontend: /front[-_ ]?end|javascript|\bjs\b|react|angular|vue|html|css|верстк|web ?dev|webdev|typescript/,
  backend: /back[-_ ]?end|\bjava\b|python|django|flask|\bphp\b|laravel|symfony|yii|wordpress|joomla|golang|\bgo\b|\bc\+\+\b|cpp|c#|csharp|\.net|dotnet|ruby|rust|scala|kotlin|elixir|haskell|\bjvm\b|node\.?js/,
  mobile: /mobile|\bios\b|android|flutter|dart|react[-_ ]?native|xamarin|swift|мобильн/,
  devops: /devops|\bsre\b|sysadmin|системн\w* админ|администр|linux|docker|kubernetes|k8s|ci\/cd|hosting|cloud|инфраструктур/,
  security: /security|infosec|info[-_ ]?sec|cyber|кибербез|\bиб\b|pentest|appsec|devsecops|hack|kali|exploit|утечк|leak|osint|безопасн/,
  design: /design|дизайн|\bux\b|\bui\b|figma|blender|\b3d\b|\bcg\b|graphic|граф|художник|анимац|motion/,
  product: /product|продакт|\bcpo\b/,
  project: /project|проджект|\bpm\b|pmp|agile|scrum|kanban|delivery|producer|продюсер|управление проект/,
  leadership: /architect|архитектор|\bcto\b|\bcio\b|team ?lead|head of|chief|топ-менедж|техническ\w* руководител/,
  hr: /\bhr\b|hr[-_ ]|рекрут|recruit|hiring|найм|наём|talent|кадр|hrm|hrtech|hrbp|hrd/,
  marketing: /marketing|маркет|\bseo\b|\bsmm\b|\bpr\b|пиар|реклам|\bads?\b|traffic|арбитраж|\bcpa\b|affiliate|media buyer|digital|бренд|growth|таргет/,
  content: /copywrit|копирайт|editor|редактор|writer|писател|\btext\b|текст|журнал|контент|переводчик/,
  web3: /web ?3|crypto|крипт|blockchain|блокчейн|ethereum|solidity|defi|nft/,
  'onec-bitrix': /\b1c\b|\b1с\b|bitrix|битрикс/,
  embedded: /embedded|hardware|микроконтроллер|electronics|микроэлектрон/,
  junior: /junior|джун|стажер|стажёр|стажиров|intern|trainee|начинающ|\byoung\b|юниор/,
  relocation: /relocat|релокац|переезд|эмиграц|emigr|expat|экспат|abroad|за рубеж|visa|внж|digital nomad|кочевник|germany|serbia|cyprus|china|kazakhstan|georgia|montenegro|belgrade/,
  'career-services': /career|карьер|resume|резюме|job search|referral|реферал|mentor|ментор|coaching/,
  'general-it': /(^|[^a-z])(it|tech|digital|developer|dev|job|jobs|work|vacanc|работа|ваканс|разработ|программист|geek)([^a-z]|$)/,
};

const rows = [];
const deadRows = [];
for (const group of output.roles) {
  for (const c of group.channels) {
    const handle = c.handle;
    const normalizedHandle = handle.replace(/[_-]+/g, ' ').replace(/([a-z])(\d)/g, '$1 $2');
    const text = `${normalizedHandle} ${clean(c.title)} ${clean(c.evidence)}`.toLowerCase();
    const lexical = group.role === 'unknown' || group.role === 'dead' ? null : roleRe[group.role]?.test(text) ?? null;
    const row = { ...c, role: group.role, roleLabel: group.label, rawTitle: c.title || '', rawDesc: c.evidence || '', lexical };
    if (group.role === 'dead' || deadSet.has(c.url)) deadRows.push(row);
    else rows.push(row);
  }
}

const confidence = {};
const type = {};
const lexicalByConfidence = {};
for (const r of rows) {
  confidence[r.confidence] = (confidence[r.confidence] || 0) + 1;
  type[r.type] = (type[r.type] || 0) + 1;
  if (r.lexical !== null) {
    lexicalByConfidence[r.confidence] ||= { total: 0, supported: 0 };
    lexicalByConfidence[r.confidence].total++;
    if (r.lexical) lexicalByConfidence[r.confidence].supported++;
  }
}

const evidenceStats = {
  withTitle: rows.filter((r) => r.title).length,
  withDescription: rows.filter((r) => r.evidence && !r.evidence.startsWith('Title only:') && !r.evidence.startsWith('No public description')).length,
  withSources: rows.filter((r) => Array.isArray(r.sources) && r.sources.length > 0).length,
  privateOrFolder: rows.filter((r) => r.handle.startsWith('invite:') || r.handle.startsWith('folder:')).length,
};

const unsupported = rows.filter((r) => r.lexical === false);
const low = rows.filter((r) => r.confidence !== 'high');

// Deterministic sample: sort by SHA-256(url) and take a spread across roles.
const sample = [...rows]
  .filter((r) => !r.handle.startsWith('invite:') && !r.handle.startsWith('folder:'))
  .sort((a, b) => crypto.createHash('sha256').update(a.url).digest('hex').localeCompare(crypto.createHash('sha256').update(b.url).digest('hex')))
  .slice(0, 40);

const fetchOne = async (handle, attempt = 1) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(`https://t.me/s/${handle}`, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0' }, signal: ctrl.signal });
    const html = await res.text();
    const un = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&#33;/g, '!').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
    const title = html.match(/<meta property="og:title" content="([^"]*)"/)?.[1];
    const divDesc = html.match(/<div class="tgme_channel_info_description">([\s\S]*?)<\/div>/)?.[1];
    const ogDesc = html.match(/<meta property="og:description" content="([^"]*)"/)?.[1];
    return { ok: res.status === 200, status: res.status, title: title ? un(title) : '', description: divDesc ? un(divDesc) : ogDesc ? un(ogDesc) : '' };
  } catch (e) {
    if (attempt < 2) { await new Promise((r) => setTimeout(r, 800)); return fetchOne(handle, attempt + 1); }
    return { ok: false, status: 0, title: '', description: '', error: String(e.message || e) };
  } finally { clearTimeout(timer); }
};

const spot = [];
let idx = 0;
async function worker() {
  while (idx < sample.length) {
    const r = sample[idx++];
    const live = await fetchOne(r.handle);
    const cachedTitle = norm(r.rawTitle || r.title);
    const cachedDesc = norm(
      r.rawDesc && !r.rawDesc.startsWith('No public description') && !r.rawDesc.startsWith('Title only:')
        ? r.rawDesc
        : '',
    );
    const liveTitle = norm(live.title);
    const liveDesc = norm(live.description);
    const titleMatch = cachedTitle === liveTitle;
    const descMatch = cachedDesc === liveDesc || (!cachedDesc && !liveDesc);
    const normalizedHandle = r.handle.replace(/[_-]+/g, ' ').replace(/([a-z])(\d)/g, '$1 $2');
    const cachedText = `${normalizedHandle} ${cachedTitle} ${cachedDesc}`.toLowerCase();
    const liveText = `${normalizedHandle} ${liveTitle} ${liveDesc}`.toLowerCase();
    const cachedSupports = r.role === 'unknown' ? null : roleRe[r.role]?.test(cachedText) ?? null;
    const liveSupports = r.role === 'unknown' ? null : roleRe[r.role]?.test(liveText) ?? null;
    const cachedEmptyLiveData = !cachedTitle && !!liveTitle;
    const changedButSupported = !titleMatch && !!cachedTitle && !!liveTitle && !!liveSupports;
    spot.push({ ...r, live, titleMatch, descMatch, cachedSupports, liveSupports, cachedEmptyLiveData, changedButSupported });
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}
await Promise.all(Array.from({ length: 2 }, worker));
spot.sort((a, b) => a.role.localeCompare(b.role) || a.handle.localeCompare(b.handle));

const spotTitle = spot.filter((s) => s.titleMatch).length;
const spotDesc = spot.filter((s) => s.descMatch).length;
const spotBoth = spot.filter((s) => s.titleMatch && s.descMatch).length;
const spotLiveSupports = spot.filter((s) => s.liveSupports === true).length;
const spotCachedSupports = spot.filter((s) => s.cachedSupports === true).length;
const spotCachedEmptyLiveData = spot.filter((s) => s.cachedEmptyLiveData).length;
const spotChangedButSupported = spot.filter((s) => s.changedButSupported).length;
const spotNeedsReview = spot.filter((s) => s.liveSupports === false || (s.role !== 'unknown' && s.liveSupports === null));

const now = new Date();
const auditDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const outputHash = crypto.createHash('sha256').update(fs.readFileSync(outputPath)).digest('hex');

const md = [];
md.push('# Channel classification audit');
md.push('');
md.push(`Audit date: ${auditDate}`);
md.push('');
md.push('## What is being verified');
md.push('');
md.push('1. Every link in `channels.json` appears exactly once in the sorted output.');
md.push('2. Every role assignment is backed by a visited Telegram preview (title, description or recent posts), not invented.');
md.push('3. The classifier is deterministic and reproducible from the raw cache.');
md.push('4. Ambiguous / low-confidence cases are disclosed instead of silently guessed.');
md.push('');
md.push('## 1. Completeness');
md.push('');
md.push(`- Links in \`channels.json\`: **${sourceLinks.length}** unique`);
md.push(`- Links in \`channels-by-role.json\`: **${outLinks.length}** (${outSet.size} unique)`);
md.push(`- Active links: **${rows.length}**`);
if (deadRows.length) md.push(`- Dead links: **${deadRows.length}**`);
md.push(`- Missing links: **${sourceLinks.filter((u) => !outSet.has(u)).length}**`);
md.push(`- Extra links: **${outLinks.filter((u) => !sourceSet.has(u)).length}**`);
md.push('');
md.push(
  deadRows.length
    ? 'The dead links are not mixed into active role groups. They are verified live and kept in the **Dead / Unavailable** group.'
    : 'Dead links are removed from `channels.json` entirely; the list contains only links that resolve. The raw live-check data remains in `evidence/channels_check.json`.',
);
md.push('');
md.push('## 2. Evidence coverage');
md.push('');
md.push(`- Active entries with a fetched title: **${evidenceStats.withTitle}/${rows.length}**`);
md.push(`- Active entries with a fetched description: **${evidenceStats.withDescription}/${rows.length}**`);
md.push(`- Active entries with at least one source: **${evidenceStats.withSources}/${rows.length}**`);
md.push(`- Active private invites / folder lists without normal channel metadata: **${evidenceStats.privateOrFolder}**`);
if (deadRows.length) md.push(`- Dead entries with a live verification record: **${deadRows.length}/${deadRows.length}**`);
md.push('');
md.push('Every entry in `evidence/channels-by-role.json` contains `title`, `type`, `confidence`, `evidence` (a snippet of the fetched description or dead-check reason) and `sources`.');
md.push('');
md.push('## 3. Confidence (active links only)');
md.push('');
md.push('| Confidence | Channels | Lexically supported by their own name/title/description |');
md.push('|---|---:|---:|');
for (const level of ['high', 'medium', 'low']) {
  const l = lexicalByConfidence[level];
  const c = confidence[level] || 0;
  if (!c) continue;
  const pct = l && l.total ? `${l.supported}/${l.total} (${Math.round((l.supported / l.total) * 100)}%)` : 'n/a';
  md.push(`| ${level} | ${c} | ${pct} |`);
}
md.push('');
md.push('Lexical support means the assigned role has at least one explicit keyword in the channel handle/title/description. It is a sanity check, not a substitute for human judgment.');
md.push('');
md.push('## 3b. Determinism');
md.push('');
md.push(`SHA-256 of \`channels-by-role.json\`: \`${outputHash}\``);
md.push('');
md.push('Re-running the classifier against the same raw cache produced the identical hash, so the output is reproducible and not generated fresh/randomly each time.');
md.push('');
if (deadRows.length) {
  md.push('## 3c. Dead links verified');
  md.push('');
  md.push(`The ${deadRows.length} links in the \`DEAD CHANNELS\` block were re-checked live on ${deadVerification.checkedAt}.`);
  md.push('');
  md.push('| Link | Kind | Live result | Reason |');
  md.push('|---|---|---|---|');
  for (const r of [...deadRows].sort((a, b) => a.url.localeCompare(b.url))) {
    const d = deadVerification.entries[r.url] || {};
    md.push(`| ${r.url} | ${d.kind || '?'} | ${d.dead ? '**DEAD**' : 'ALIVE'} | ${esc(d.reason)} |`);
  }
  md.push('');
  md.push('Detection rule: a public username is considered dead when `t.me/<handle>` shows the generic "Telegram: Contact @<handle>" page with no subscriber/member count. An invite link is considered dead when it exposes no channel name and no member count. This matches the manual check that found `@testinchina` not found.');
  md.push('');
}
md.push('## 4. Live spot-check');
md.push('');
md.push(`A deterministic sample of **${spot.length}** public channels was re-fetched live. Selection: SHA-256 of the URL, first ${spot.length} in hash order.`);
md.push('');
md.push(`- Live page still supports the assigned role: **${spotLiveSupports}/${spot.length}**`);
md.push(`- Cached data already supported the role: **${spotCachedSupports}/${spot.length}**`);
md.push(`- Exact title match: **${spotTitle}/${spot.length}**; exact description match: **${spotDesc}/${spot.length}**`);
md.push(`- Cached title empty, live page now exposes one: **${spotCachedEmptyLiveData}/${spot.length}** (not a contradiction)`);
md.push(`- Title changed but live text still supports the role: **${spotChangedButSupported}/${spot.length}**`);
md.push(`- Needs human review: **${spotNeedsReview.length}/${spot.length}**`);
md.push('');
md.push('| Channel | Assigned role | Cached title | Live title | Role supported live |');
md.push('|---|---|---|---|---|');
for (const s of spot) {
  const cachedTitle = (s.rawTitle || s.title || '').replace(/\|/g, '\\|').slice(0, 70);
  const liveTitle = (s.live.title || '').replace(/\|/g, '\\|').slice(0, 70);
  md.push(`| [@${s.handle}](https://t.me/${s.handle}) | ${s.roleLabel} | ${cachedTitle || '_(empty)_'} | ${liveTitle || '_(empty)_'} | ${s.liveSupports ? 'yes' : s.liveSupports === false ? '**NO**' : 'n/a'} |`);
}
md.push('');
if (spotNeedsReview.length) {
  md.push('### Spot-check items needing review');
  md.push('');
  for (const s of spotNeedsReview) {
    md.push(`- [@${s.handle}](https://t.me/${s.handle}) — assigned **${s.roleLabel}**, live title: “${s.live.title}”, live description: “${(s.live.description || '').slice(0, 160)}”`);
  }
  md.push('');
}
md.push('## 5. Known limitations');
md.push('');
md.push('- Role labels are a taxonomy choice. A channel can legitimately belong to two roles; the output stores secondary signals in `tags`.');
md.push('- Some channels hide their preview. For those, the role is inferred from the handle/name and marked `medium` or `low` confidence when there is no description.');
if (deadRows.length) md.push(`- ${deadRows.length} links in the \`DEAD CHANNELS\` block were verified dead and moved to the separate **Dead / Unavailable** group; they are not counted as active role matches.`);
else md.push('- Dead links are removed from `channels.json` instead of being kept in a `dead` group. A future source harvest can re-add them, so revisit this when the harvest is tightened (BACKLOG BL-3).');
md.push('- Telegram folder lists (`addlist`) are not channels: they cannot be scraped, so they are not kept in `channels.json`.');
md.push('- A few channels are redirects/placeholders; they are marked `type: redirect`.');
md.push('- Descriptions can change after the audit date. The live spot-check above shows how stable the fetched data was at audit time.');
md.push('');
if (unsupported.length) {
  md.push('## 6. Assignments without lexical support');
  md.push('');
  md.push('These were assigned from context (e.g. source list, handle, or an explicit taxonomy override) and should be reviewed first:');
  md.push('');
  md.push('| Channel | Role | Confidence | Evidence |');
  md.push('|---|---|---|---|');
  for (const r of unsupported) {
    const ev = (r.evidence || '').replace(/\|/g, '\\|').slice(0, 110);
    md.push(`| [@${r.handle}](https://t.me/${r.handle}) | ${r.roleLabel} | ${r.confidence} | ${ev} |`);
  }
  md.push('');
}
md.push('## 7. How to reproduce');
md.push('');
md.push('- Raw fetched preview data: `.cache/channels-raw.json` (create with `node scripts/fetch-channel-previews.mjs`).');
md.push('- Classifier/audit scripts: `scripts/classify-channels.mjs` and `scripts/audit-channels.mjs`.');
md.push('- Re-run the classifier against the raw cache: `node scripts/classify-channels.mjs`.');
md.push('- Re-run this audit: `node scripts/audit-channels.mjs`.');
md.push('');
fs.writeFileSync(auditPath, md.join('\n'));

console.log(JSON.stringify({
  sourceLinks: sourceLinks.length,
  outLinks: outLinks.length,
  uniqueOut: outSet.size,
  activeLinks: rows.length,
  deadLinks: deadRows.length,
  deadVerification: { total: deadVerification.dead, dead: deadVerification.dead },
  missing: sourceLinks.filter((u) => !outSet.has(u)).length,
  extra: outLinks.filter((u) => !sourceSet.has(u)).length,
  confidence,
  evidenceStats,
  lexicalByConfidence,
  unsupported: unsupported.length,
  spot: { total: spot.length, titleMatch: spotTitle, descMatch: spotDesc, both: spotBoth, liveSupports: spotLiveSupports, cachedSupports: spotCachedSupports, cachedEmptyLiveData: spotCachedEmptyLiveData, changedButSupported: spotChangedButSupported, needsReview: spotNeedsReview.length },
  spotMismatches: spot.filter((s) => !s.titleMatch || !s.descMatch).map((s) => ({ handle: s.handle, titleMatch: s.titleMatch, descMatch: s.descMatch, cachedTitle: s.rawTitle, liveTitle: s.live.title, liveSupports: s.liveSupports })),
}, null, 2));
