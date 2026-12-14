// Mine service candidates from channel bios and downloaded post dumps. This
// script only adds; it never changes a human decision or an automatic date.
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractCandidates, parseResultDump, serviceKey, slugifyServiceId, botHandle, normalizeServiceUrl, isProposableEntry } from './services-signals.mjs';
import { classifyPost } from './job-filter.mjs';
import { CATEGORIES, REGISTRY_PATH, loadRegistry, validateRegistry } from './services-registry.mjs';

const DENYLIST_PATH = fileURLToPath(new URL('../evidence/removed-services.json', import.meta.url));

// A separate list of what is not a service, the same idea as
// evidence/removed-channels.json for channels: the miner skips these hosts and
// bot handles, so a rejected site never comes back in the next batch.
export function validateDenylist(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || !Array.isArray(data.removed)) {
    return ['removed-services: expected an object with a removed array'];
  }
  const seen = new Set();
  for (const item of data.removed) {
    if (!item || (item.kind !== 'host' && item.kind !== 'bot')) {
      errors.push(`removed-services: unknown kind ${item?.kind}`);
      continue;
    }
    const value = String(item.value ?? '').trim().toLowerCase();
    if (!value) errors.push(`removed-services: ${item.kind} without a value`);
    if (!String(item.reason ?? '').trim()) errors.push(`removed-services: ${item.value} without a reason`);
    const key = `${item.kind}:${value}`;
    if (seen.has(key)) errors.push(`removed-services: duplicate ${key}`);
    seen.add(key);
  }
  return errors;
}

export function applyDenylist(candidates, denylist) {
  const hosts = new Set();
  const bots = new Set();
  for (const item of denylist?.removed ?? []) {
    const value = String(item?.value ?? '').trim();
    if (!value) continue;
    if (item.kind === 'bot') bots.add(value.replace(/^@/, '').toLowerCase());
    else hosts.add(value.toLowerCase());
  }
  return candidates.filter((candidate) => {
    if (candidate.kind === 'bot') {
      const handle = botHandle(candidate.url)?.toLowerCase();
      return !(handle && bots.has(handle));
    }
    const normalized = normalizeServiceUrl(candidate.url);
    if (!normalized) return true;
    const host = new URL(normalized).hostname;
    return ![...hosts].some((denied) => host === denied || host.endsWith(`.${denied}`));
  });
}

export function parseArgs(argv) {
  const out = {
    channels: '.cache/channels-raw.json',
    results: 'results',
    registry: REGISTRY_PATH,
    denylist: DENYLIST_PATH,
    sample: 0,
    out: '',
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('-')) throw new Error(`${arg} требует значение`);
      return next;
    };
    if (arg === '--channels') out.channels = value();
    else if (arg === '--results') out.results = value();
    else if (arg === '--registry') out.registry = value();
    else if (arg === '--denylist') out.denylist = value();
    else if (arg === '--sample') out.sample = Number(value());
    else if (arg === '--out') out.out = value();
    else if (arg === '--dry-run') out.dryRun = true;
    else throw new Error(`Неизвестная опция: ${arg}`);
  }
  if (!Number.isFinite(out.sample) || out.sample < 0) throw new Error('--sample должен быть числом');
  return out;
}

// Pure: takes a registry, returns a new one. Existing entries keep status,
// dates, name, what and category; only missing sources are appended.
export function mergeCandidates(registry, candidates) {
  const next = structuredClone(registry);
  next.services ??= [];
  const byKey = new Map();
  const ids = new Set();
  for (const service of next.services) {
    ids.add(service.id);
    try {
      byKey.set(serviceKey({ kind: service.kind, url: service.url }), service);
    } catch {
      // a broken entry is validateRegistry's problem, not the miner's
    }
  }

  let added = 0;
  let updated = 0;
  for (const candidate of candidates) {
    let key = candidate.key;
    if (!key) {
      try {
        key = serviceKey(candidate);
      } catch {
        continue;
      }
    }

    const existing = byKey.get(key);
    if (existing) {
      const before = existing.sources.length;
      existing.sources ??= [];
      for (const source of candidate.sources ?? []) {
        const known = existing.sources.some((s) => s.channel === source.channel && s.foundIn === source.foundIn);
        if (!known) existing.sources.push(source);
      }
      if (existing.sources.length !== before) updated++;
      continue;
    }

    const slug = slugifyServiceId(key);
    let id = slug;
    let n = 2;
    while (ids.has(id)) id = `${slug}-${n++}`;
    ids.add(id);

    const entry = {
      id,
      name: candidate.name ?? '',
      kind: candidate.kind,
      url: candidate.url,
      category: candidate.category ?? 'other',
      what: '',
      price: '',
      language: candidate.language ?? 'ru',
      sources: [...(candidate.sources ?? [])],
      checked: '',
      autoChecked: '',
      status: 'candidate',
      statusReason: null,
    };
    next.services.push(entry);
    byKey.set(key, entry);
    added++;
  }

  next.services.sort((a, b) => a.id.localeCompare(b.id));
  return { registry: next, added, updated };
}

function handleOf(url) {
  return String(url).match(/^https:\/\/t\.me\/([A-Za-z0-9_]+)\/?$/)?.[1] ?? null;
}

async function listMarkdown(dir) {
  const files = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (entry.name === '.cache' || entry.name.startsWith('invite_')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await listMarkdown(path)));
    else if (entry.isFile() && entry.name.endsWith('.md')) files.push(path);
  }
  return files;
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);

  const registryFile = resolve(args.registry);
  let registry = await readJson(registryFile);
  if (!registry) registry = { version: 1, categories: CATEGORIES, services: [] };

  const descriptions = new Map();
  const raw = await readJson(resolve(args.channels));
  let channelCount = 0;
  if (raw && typeof raw === 'object') {
    for (const [url, value] of Object.entries(raw)) {
      if (!value || value.ok === false) continue;
      const handle = handleOf(url);
      if (!handle) continue;
      if (value.description) descriptions.set(handle, value.description);
      channelCount++;
    }
  }

  // A fresh run's bio wins over the cached one, but only when non-empty: a
  // failed page must not erase what an earlier run captured.
  const freshBios = await readJson(join(resolve(args.results), '.cache', 'channels.json'));
  if (freshBios && typeof freshBios === 'object') {
    for (const [url, value] of Object.entries(freshBios)) {
      const handle = handleOf(url);
      if (handle && value?.description) descriptions.set(handle, value.description);
    }
  }

  const candidates = [];
  for (const [handle, description] of descriptions) {
    candidates.push(...extractCandidates({ channel: handle, description, posts: [] }));
  }

  const dumps = await listMarkdown(resolve(args.results));
  for (const file of dumps) {
    let text;
    try {
      text = await readFile(file, 'utf8');
    } catch (error) {
      console.warn(`Пропущен ${file}: ${error.message}`);
      continue;
    }
    const dump = parseResultDump(text);
    if (!dump.channel) {
      console.warn(`Пропущен ${file}: не найден канал в заголовке`);
      continue;
    }
    candidates.push(...extractCandidates({
      channel: dump.channel,
      description: descriptions.get(dump.channel) ?? '',
      posts: dump.posts,
      // A company link inside a vacancy is not a service; the job filter is the
      // single place that decides what a vacancy is.
      isJobPost: (post) => classifyPost(post).isJob,
    }));
  }

  const denylist = await readJson(resolve(args.denylist));
  if (denylist) {
    const denylistErrors = validateDenylist(denylist);
    if (denylistErrors.length) {
      for (const error of denylistErrors) console.error(`  ${error}`);
      throw new Error(`список непригодных сервисов не прошёл проверку: ${denylistErrors.length}`);
    }
  }

  const filtered = applyDenylist(candidates, denylist);
  const merged = mergeCandidates(registry, filtered);
  const result = merged.registry;
  const errors = validateRegistry(result);
  if (errors.length) {
    for (const error of errors) console.error(`  ${error}`);
    throw new Error(`реестр не прошёл проверку: ${errors.length}`);
  }

  if (!args.dryRun) {
    await mkdir(dirname(registryFile), { recursive: true });
    await writeFile(registryFile, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  }

  console.log(`каналов: ${channelCount}, кандидатов: ${filtered.length}, новых: ${merged.added}, дополнено: ${merged.updated}`);

  if (args.sample > 0) {
    const rows = result.services.filter((s) => s.status === 'candidate' && isProposableEntry(s)).slice(0, args.sample);
    const table = [
      '| id | сервис | тип | категория | источник | фрагмент |',
      '|---|---|---|---|---|---|',
      ...rows.map((s) => {
        const source = s.sources[0];
        const label = source?.channel ? `@${source.channel}, ${source.foundIn}` : `вручную, ${source?.foundIn ?? ''}`;
        const snippet = String(source?.snippet ?? '').replace(/\|/g, '\\|');
        return `| ${s.id} | ${s.name} | ${s.kind === 'bot' ? 'бот' : 'сайт'} | ${s.category} | ${label} | ${snippet} |`;
      }),
    ].join('\n');
    if (args.out) {
      await mkdir(dirname(resolve(args.out)), { recursive: true });
      await writeFile(resolve(args.out), `${table}\n`, 'utf8');
      console.log(`выборка: ${rows.length} строк → ${args.out}`);
    } else {
      console.log(table);
    }
  }

  return merged;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Ошибка: ${error.message}`);
    process.exit(1);
  });
}
