import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IN = path.join(ROOT, 'evidence', 'channels-by-role.json');
const KEPT = path.join(ROOT, 'evidence', 'kept-channels.json');
const OUT_JSON = path.join(ROOT, 'evidence', 'channels-drop-candidates.json');
const OUT_MD = path.join(ROOT, 'evidence', 'channels-drop-candidates.md');

if (!fs.existsSync(IN)) {
  console.error(`Нет файла классификации: ${IN}`);
  console.error('Сначала выполните: node scripts/classify-channels.mjs');
  process.exit(2);
}

const data = JSON.parse(fs.readFileSync(IN, 'utf8'));

// BL-1 rule: keep vacancies and mixed; everything else is a drop candidate.
const KEEP_TYPES = new Set(['vacancies', 'mixed']);

// Types whose drop needs no content judgement: the link cannot work as a channel.
const MECHANICAL_TYPES = new Set(['dead', 'folder', 'unknown', 'inactive', 'redirect']);

// Verdicts written by the reviewer survive a regeneration (matched by URL).
function loadVerdicts() {
  const map = new Map();
  if (fs.existsSync(OUT_JSON)) {
    try {
      for (const it of JSON.parse(fs.readFileSync(OUT_JSON, 'utf8')).items || []) {
        if (it.verdict) map.set(it.url, String(it.verdict).trim().toLowerCase());
      }
    } catch {
      // A broken review file must not block regeneration.
    }
  }
  if (fs.existsSync(OUT_MD)) {
    for (const line of fs.readFileSync(OUT_MD, 'utf8').split(/\r?\n/)) {
      if (!line.startsWith('| ')) continue;
      const cells = line.slice(2, -2).split(' | ');
      if (cells.length !== 7) continue;
      const url = (cells[1].match(/\]\((https?:[^)]+)\)/) || [])[1];
      const verdict = cells[6].trim().toLowerCase();
      if (url && ['keep', 'drop', '?'].includes(verdict)) map.set(url, verdict);
    }
  }
  return map;
}
// Reviewed channels that were kept despite a non-job preview type. Stored in the repo, unlike
// the working review files, so closure survives a regeneration.
function loadKeptVerdicts() {
  const map = new Map();
  if (!fs.existsSync(KEPT)) return map;
  try {
    for (const it of JSON.parse(fs.readFileSync(KEPT, 'utf8')).kept || []) {
      if (it.url) map.set(it.url, String(it.verdict || 'keep').trim().toLowerCase());
    }
  } catch {
    // A broken kept file must not block regeneration.
  }
  return map;
}

const previousVerdicts = new Map([...loadKeptVerdicts(), ...loadVerdicts()]);

const typeOrder = ['media', 'education', 'community', 'service', 'redirect', 'inactive', 'folder', 'unknown', 'dead'];
const typeNote = {
  media: 'News / articles / blogs / media channels: no vacancies.',
  education: 'Courses, books, libraries, interview prep, learning channels.',
  community: 'Chats and communities; vacancies may appear but are not the format.',
  service: 'Career services, job platforms, agencies, bots.',
  redirect: 'Placeholder or redirect to another channel.',
  inactive: 'Empty placeholders ("Channel created"), no content.',
  folder: 'Telegram folder list, not a channel.',
  unknown: 'No public metadata; cannot be used as a channel.',
  dead: 'Verified dead: username does not exist or invite expired.',
};

const items = [];
for (const group of data.roles) {
  for (const c of group.channels) {
    if (KEEP_TYPES.has(c.type)) continue;
    items.push({
      url: c.url,
      handle: c.handle,
      telegram: c.telegram,
      title: c.title,
      type: c.type,
      role: group.label,
      confidence: c.confidence,
      status: c.status,
      evidence: c.evidence,
      sources: c.sources,
      verdict: previousVerdicts.get(c.url) || null,
    });
  }
}

const byType = {};
for (const it of items) byType[it.type] = (byType[it.type] || 0) + 1;
const total = items.length;
const kept = data.summary.totalLinks - total;
const mechanical = items.filter((i) => MECHANICAL_TYPES.has(i.type)).length;
const judgement = total - mechanical;

const sortKey = (a, b) =>
  typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type) ||
  String(a.handle).toLowerCase().localeCompare(String(b.handle).toLowerCase());
items.sort(sortKey);

const verdictCounts = { keep: 0, drop: 0, '?': 0 };
for (const it of items) if (it.verdict) verdictCounts[it.verdict] += 1;
const keptFromFile = items.filter((i) => i.verdict === 'keep' && previousVerdicts.has(i.url)).length;

const payload = {
  generatedAt: new Date().toISOString().slice(0, 10),
  sourceFile: 'evidence/channels-by-role.json',
  snapshotDate: data.generatedAt,
  verdictsFile: fs.existsSync(KEPT) ? 'evidence/kept-channels.json' : null,
  rule: 'type not in {vacancies, mixed}',
  reviewGate: 'Backlog BL-1 step 3: nothing is removed until the user approves this list.',
  summary: {
    totalLinks: data.summary.totalLinks,
    keep: kept,
    dropCandidates: total,
    mechanical,
    judgement,
    verdicts: verdictCounts,
    keptFromFile,
    byType,
  },
  items,
};

fs.writeFileSync(OUT_JSON, JSON.stringify(payload, null, 2) + '\n');

const cell = (v) => String(v ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '/').trim();
const short = (v, n = 110) => {
  const s = cell(v);
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};
const link = (it) => (it.telegram ? `[${it.telegram}](${it.url})` : `[${it.handle}](${it.url})`);

const lines = [];
lines.push('# Candidate drop list — BL-1, step 1');
lines.push('');
lines.push(`Generated: ${payload.generatedAt}`);
lines.push(`Source: \`${payload.sourceFile}\` (snapshot ${payload.snapshotDate})`);
lines.push(`Rule: \`${payload.rule}\``);
lines.push('');
lines.push('**This is a candidate list, not a verdict.** Type comes from the channel preview and is a');
lines.push('heuristic. Step 2 of BL-1 is to confirm each candidate against recent posts. Nothing is');
lines.push('removed from `channels.json` until the user approves this list (step 3).');
lines.push('');
lines.push('To review: write `keep`, `drop` or `?` in the **verdict** column. Channels marked `keep`');
lines.push('stay in `channels.json` even if their type is non-job. Verdicts already closed are stored');
lines.push('in `evidence/kept-channels.json` and are pre-filled here; they survive regeneration.');
lines.push('');
lines.push('## Summary');
lines.push('');
lines.push(`- Links in \`channels.json\`: **${data.summary.totalLinks}**`);
lines.push(`- Keep (type \`vacancies\` or \`mixed\`): **${kept}**`);
lines.push(`- Drop candidates: **${total}** — ${mechanical} mechanical, ${judgement} needing a content check`);
lines.push(`- Reviewed: ${verdictCounts.keep + verdictCounts.drop + verdictCounts['?']} of ${total} (keep ${verdictCounts.keep}, drop ${verdictCounts.drop}, ? ${verdictCounts['?']})`);
lines.push('');
lines.push('| Type | Count | What it is |');
lines.push('|---|---:|---|');
for (const t of typeOrder) {
  if (!byType[t]) continue;
  lines.push(`| \`${t}\` | ${byType[t]} | ${typeNote[t]} |`);
}
lines.push(`| **total** | **${total}** | |`);
lines.push('');
if (mechanical) {
  lines.push('## A. Mechanical drops (no content judgement needed)');
  lines.push('');
  lines.push('Dead links, folder lists, unknown links, empty placeholders and redirects cannot publish');
  lines.push('vacancies in their current form. Review them only to confirm the category is right.');
  lines.push('');
}

const table = (list) => {
  lines.push('| # | Channel | Title | Role | Conf. | Evidence | Verdict |');
  lines.push('|---:|---|---|---|---|---|---|');
  list.forEach((it, i) => {
    lines.push(`| ${i + 1} | ${link(it)} | ${short(it.title, 40)} | ${cell(it.role)} | ${cell(it.confidence)} | ${short(it.evidence)} | ${it.verdict || ''} |`);
  });
  lines.push('');
};

for (const t of typeOrder) {
  if (!MECHANICAL_TYPES.has(t)) continue;
  const list = items.filter((i) => i.type === t);
  if (!list.length) continue;
  lines.push(`### ${t} (${list.length})`);
  lines.push('');
  table(list);
}

lines.push(mechanical ? '## B. Drop candidates needing a content check (step 2)' : '## Drop candidates needing a content check (step 2)');
lines.push('');
lines.push('These channels may mix vacancies with other content. Check recent posts before dropping:');
lines.push('a channel that posts jobs + news is `keep (mixed)` per the BL-1 rule.');
lines.push('');

for (const t of typeOrder) {
  if (MECHANICAL_TYPES.has(t)) continue;
  const list = items.filter((i) => i.type === t);
  if (!list.length) continue;
  lines.push(`### ${t} (${list.length})`);
  lines.push('');
  table(list);
}

lines.push('## Out of scope');
lines.push('');
lines.push(`The remaining ${kept} channels are typed \`vacancies\` or \`mixed\` and are not proposed for`);
lines.push('removal. They can still be wrong in the other direction (a "vacancies" channel that');
lines.push('stopped posting jobs), but that is a separate pass.');
lines.push('');

fs.writeFileSync(OUT_MD, lines.join('\n'));

console.log(`candidates: ${total} (mechanical ${mechanical}, judgement ${judgement})`);
console.log(`verdicts: keep ${verdictCounts.keep}, drop ${verdictCounts.drop}, ? ${verdictCounts['?']}`);
if (keptFromFile) console.log(`kept verdicts from evidence/kept-channels.json: ${keptFromFile}`);
console.log(`keep: ${kept} of ${data.summary.totalLinks}`);
for (const t of typeOrder) if (byType[t]) console.log(String(byType[t]).padStart(4), t);
console.log('wrote', OUT_JSON);
console.log('wrote', OUT_MD);
