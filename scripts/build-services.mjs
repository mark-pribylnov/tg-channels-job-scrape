// Write SERVICES.md from data/services.json, or check that the committed file
// is current. `--check` exits 1 on a diff so CI and npm run verify:services
// catch a registry edit that was never rebuilt.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGISTRY_PATH, loadRegistry, renderServices, validateRegistry } from './services-registry.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const out = { registry: REGISTRY_PATH, out: join(ROOT, 'SERVICES.md'), check: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('-')) throw new Error(`${arg} требует значение`);
      return next;
    };
    if (arg === '--registry') out.registry = value();
    else if (arg === '--out') out.out = value();
    else if (arg === '--check') out.check = true;
    else throw new Error(`Неизвестная опция: ${arg}`);
  }
  return out;
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const registry = await loadRegistry(resolve(args.registry));
  const errors = validateRegistry(registry);
  if (errors.length) {
    for (const error of errors) console.error(`  ${error}`);
    throw new Error(`реестр не прошёл проверку: ${errors.length}`);
  }

  const rendered = renderServices(registry);
  const out = resolve(args.out);

  if (args.check) {
    let current = '';
    try {
      current = await readFile(out, 'utf8');
    } catch {
      current = '';
    }
    if (current !== rendered) {
      console.error(`SERVICES.md устарел: запусти node scripts/build-services.mjs`);
      process.exitCode = 1;
      return { written: false };
    }
    console.log(`SERVICES.md актуален.`);
    return { written: false };
  }

  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, rendered, 'utf8');
  console.log(`SERVICES.md: ${registry.services.filter((s) => s.status === 'verified').length} проверенных сервисов.`);
  return { written: true };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Ошибка: ${error.message}`);
    process.exit(1);
  });
}
