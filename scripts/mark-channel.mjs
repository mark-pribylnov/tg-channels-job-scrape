#!/usr/bin/env node
// Applies the human channel verdict: --keep clears the strikes, --drop moves
// the channel to the denylist. Nothing here removes a channel unless a person
// runs this command with an explicit reason.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isoDate } from './channel-health.mjs';

const DEFAULT_GROUPS = 'channels.json';
const DEFAULT_REMOVED = 'evidence/removed-channels.json';

export function applyChannelVerdict({
  groups,
  removed,
  url,
  verdict,
  reason = '',
  now = new Date(),
}) {
  const nextGroups = structuredClone(groups ?? []);
  const nextRemoved = structuredClone(removed ?? {});
  const group = nextGroups.find((item) => (item.channels ?? []).includes(url));
  if (!group) throw new Error(`нет канала ${url} в channels.json`);

  if (verdict === 'keep') {
    const entry = { checkedAt: isoDate(now), failures: [], proposedAt: null };
    group.health = { ...(group.health ?? {}), [url]: entry };
    return { groups: nextGroups, removed: nextRemoved, entry };
  }

  if (verdict === 'drop') {
    const cleanReason = String(reason ?? '').trim();
    if (!cleanReason) throw new Error('для --drop нужен --reason "…"');
    const list = Array.isArray(nextRemoved.removed) ? nextRemoved.removed : [];
    if (list.some((item) => item.url === url)) throw new Error(`канал уже удалён: ${url}`);

    group.channels = group.channels.filter((item) => item !== url);
    if (group.sources && Object.prototype.hasOwnProperty.call(group.sources, url)) {
      delete group.sources[url];
    }
    if (group.health && Object.prototype.hasOwnProperty.call(group.health, url)) {
      delete group.health[url];
      if (Object.keys(group.health).length === 0) delete group.health;
    }

    const entry = { url, kind: 'dead', reason: cleanReason, removedAt: isoDate(now) };
    nextRemoved.removed = [...list, entry];
    nextRemoved.updatedAt = isoDate(now);
    return { groups: nextGroups, removed: nextRemoved, entry };
  }

  throw new Error(`вердикт должен быть keep или drop, получено: ${verdict}`);
}

function parseArgs(argv) {
  const out = { url: '', keep: false, drop: false, reason: '', groups: DEFAULT_GROUPS, removed: DEFAULT_REMOVED };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined) throw new Error(`${arg} требует значение`);
      return next;
    };
    if (arg === '--keep') out.keep = true;
    else if (arg === '--drop') out.drop = true;
    else if (arg === '--reason') out.reason = value();
    else if (arg === '--groups') out.groups = value();
    else if (arg === '--removed') out.removed = value();
    else if (arg.startsWith('-')) throw new Error(`Неизвестная опция: ${arg}`);
    else if (!out.url) out.url = arg;
    else throw new Error(`Лишний аргумент: ${arg}`);
  }
  if (!out.url) {
    throw new Error('Укажите ссылку: node scripts/mark-channel.mjs <ссылка> --keep | --drop --reason "…"');
  }
  if (out.keep === out.drop) throw new Error('Выберите ровно одно: --keep или --drop --reason "…"');
  if (out.drop && !out.reason.trim()) throw new Error('для --drop нужен --reason "…"');
  return out;
}

async function readJson(file) {
  return JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
}

async function writeJson(file, data) {
  const target = path.resolve(file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const groupsPath = path.resolve(args.groups);
  const removedPath = path.resolve(args.removed);
  const groups = await readJson(groupsPath);
  const removed = await readJson(removedPath);
  const verdict = args.drop ? 'drop' : 'keep';
  const result = applyChannelVerdict({
    groups,
    removed,
    url: args.url,
    verdict,
    reason: args.reason,
    now: new Date(),
  });

  await writeJson(groupsPath, result.groups);
  if (verdict === 'drop') {
    await writeJson(removedPath, result.removed);
    console.log(`удалён: ${args.url}`);
    console.log('Дальше обнови данные и проверь:');
    console.log('  node scripts/classify-channels.mjs');
    console.log('  node scripts/audit-channels.mjs');
    console.log('  npm run verify');
  } else {
    console.log(`оставлен: ${args.url} (проверено ${result.entry.checkedAt})`);
  }
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Ошибка: ${error.message}`);
    process.exit(1);
  });
}
