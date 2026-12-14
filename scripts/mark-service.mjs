// One-line human verdict on a service: node scripts/mark-service.mjs <id> --ok
// | --dead --reason "…" | --stale --reason "…" | --role <slug>.
// Optional: [--method agent|hand]. No JSON editing required.
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGISTRY_PATH, loadRegistry } from './services-registry.mjs';
import { markService } from './check-services.mjs';

function parseArgs(argv) {
  const out = { id: '', verdict: '', reason: '', role: '', method: 'hand', registry: REGISTRY_PATH };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined) throw new Error(`${arg} требует значение`);
      return next;
    };
    if (arg === '--ok') out.verdict = 'ok';
    else if (arg === '--dead') out.verdict = 'dead';
    else if (arg === '--stale') out.verdict = 'stale';
    else if (arg === '--reason') out.reason = value();
    else if (arg === '--role') out.role = value();
    else if (arg === '--method') out.method = value();
    else if (arg === '--registry') out.registry = value();
    else if (arg.startsWith('-')) throw new Error(`Неизвестная опция: ${arg}`);
    else if (!out.id) out.id = arg;
    else throw new Error(`лишний аргумент: ${arg}`);
  }
  if (!out.id) throw new Error('укажите id сервиса');
  if (!out.verdict && !out.role) throw new Error('укажите --ok, --dead, --stale или --role');
  return out;
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const registry = await loadRegistry(resolve(args.registry));
  const { registry: next, entry } = markService(registry, args.id, {
    verdict: args.verdict, reason: args.reason, role: args.role, method: args.method,
  });
  await writeFile(resolve(args.registry), `${JSON.stringify(next, null, 2)}\n`, 'utf8');

  const roleNote = args.role ? ` роль: ${entry.role}.` : '';
  if (args.verdict === 'ok') {
    console.log(`${entry.id}: подтверждено ${entry.checked}; ${entry.status}.${roleNote}`);
  } else if (args.verdict === 'dead' || args.verdict === 'stale') {
    console.log(`${entry.id}: ${entry.status} — ${entry.statusReason}.${roleNote}`);
  } else {
    console.log(`${entry.id}: роль ${entry.role}.`);
  }
  return { registry: next, entry };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Ошибка: ${error.message}`);
    process.exit(1);
  });
}
