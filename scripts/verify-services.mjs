// npm run verify:services — the data-side check for the services registry:
// schema valid, SERVICES.md current, and a count of entries waiting for the
// 180-day human recheck (a warning, not a failure).
import { readFile } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGISTRY_PATH, loadRegistry, renderServices, validateRegistry } from './services-registry.mjs';
import { validateDenylist } from './find-services.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HUMAN_TTL_DAYS = 180;

export async function main() {
  const errors = [];
  let registry;
  try {
    registry = await loadRegistry(REGISTRY_PATH);
  } catch (error) {
    console.error(`verify:services: FAIL — ${error.message}`);
    process.exitCode = 1;
    return;
  }

  errors.push(...validateRegistry(registry));

  try {
    errors.push(...validateDenylist(JSON.parse(await readFile(join(ROOT, 'evidence/removed-services.json'), 'utf8'))));
  } catch (error) {
    errors.push(`evidence/removed-services.json: ${error.message}`);
  }

  let current = '';
  try {
    current = await readFile(join(ROOT, 'SERVICES.md'), 'utf8');
  } catch {
    current = '';
  }
  if (current !== renderServices(registry)) {
    errors.push('SERVICES.md устарел: запусти node scripts/build-services.mjs');
  }

  if (errors.length) {
    for (const error of errors) console.error(`  ${error}`);
    console.error(`verify:services: FAIL (${errors.length} ошибок)`);
    process.exitCode = 1;
    return;
  }

  const count = (status) => registry.services.filter((service) => service.status === status).length;
  console.log(`verify:services: OK (${count('verified')} verified, ${count('candidate')} candidates, ${count('rejected')} rejected)`);

  const now = Date.now();
  const overdue = registry.services.filter((service) => {
    if (!['verified', 'stale'].includes(service.status)) return false;
    const then = Date.parse(`${service.checked}T00:00:00Z`);
    return Number.isFinite(then) && now - then >= HUMAN_TTL_DAYS * 86400000;
  });
  if (overdue.length) console.log(`старше ${HUMAN_TTL_DAYS} дней: ${overdue.length} — ждут человека`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Ошибка: ${error.message}`);
    process.exit(1);
  });
}
