// The pre-run card, the end banner and the one-question gate. The human must
// not be the maintenance loop: when the software cannot decide, it interrupts
// the next run instead of leaving a line in a file nobody opens.
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGISTRY_PATH, CATEGORIES, loadRegistry, validateRegistry } from './services-registry.mjs';
import { createSessionBotProbe } from './bot-probe.mjs';
import { agentActionFor, checkServices, renderCheckReport, saveCheckState } from './check-services.mjs';
import { LINKED_CACHE_PATH } from './services-linked-channel.mjs';

const BOX = '='.repeat(60);

function plural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function entryLine(item, index) {
  const lines = [
    `  ${index + 1}. ${item.id}  ${item.url}`,
    `     почему: ${item.reason}`,
    '     что сделать: открой ссылку и убедись, что сервис делает то, что написано.',
    `     Если да:  node scripts/mark-service.mjs ${item.id} --ok`,
    `     Если нет: node scripts/mark-service.mjs ${item.id} --dead --reason "..."`,
  ];
  const action = agentActionFor(item);
  if (action) lines.push(`     ${action}`);
  return lines.join('\n');
}

function buildServiceGateCard(needsHuman, { reportPath = 'SERVICES-TO-CHECK.md' } = {}) {
  const count = needsHuman.length;
  const lines = [
    BOX,
    `  ПРОВЕРКА СЕРВИСОВ: ${count} ${plural(count, 'запись ждёт', 'записи ждут', 'записей ждут')} человека`,
    BOX,
    ...needsHuman.slice(0, 5).map(entryLine),
  ];
  if (count > 5) lines.push(`  … и ещё ${count - 5}: полный список в ${reportPath}`);
  lines.push(
    `  Подробно: ${reportPath}`,
    '  [1] проверю сейчас — выйти   [2] продолжить без проверки (Enter)',
    BOX,
  );
  return `${lines.join('\n')}\n`;
}

function channelEntryLine(item, index) {
  const lines = [
    `  ${index + 1}. ${item.url}  (${item.proposal ? 'предложение удалить' : 'без подтверждения'})`,
    `     почему: ${item.reason}`,
  ];
  if (item.proposal) {
    if (Array.isArray(item.dates) && item.dates.length) {
      lines.push(`     проверки: ${item.dates.join(', ')}`);
    }
    lines.push(`     Оставить: node scripts/mark-channel.mjs ${item.url} --keep`);
    lines.push(`     Удалить:  node scripts/mark-channel.mjs ${item.url} --drop --reason "..."`);
  } else {
    lines.push('     что сделать: открой ссылку и убедись, что канал ещё про вакансии.');
    lines.push(`     Если всё в порядке: node scripts/mark-channel.mjs ${item.url} --keep`);
  }
  return lines.join('\n');
}

function buildChannelGateSection(channelNeeds, channelsReportPath) {
  const count = channelNeeds.length;
  const lines = [
    BOX,
    `  ПРОВЕРКА КАНАЛОВ: ${count} ${plural(count, 'запись ждёт', 'записи ждут', 'записей ждут')} человека`,
    BOX,
    ...channelNeeds.slice(0, 5).map(channelEntryLine),
  ];
  if (count > 5) lines.push(`  … и ещё ${count - 5}: полный список в ${channelsReportPath}`);
  lines.push(`  Подробно: ${channelsReportPath}`, BOX);
  return `${lines.join('\n')}\n`;
}

export function buildGateCard(needsHuman, {
  reportPath = 'SERVICES-TO-CHECK.md',
  channelNeeds = [],
  channelsReportPath = 'CHANNELS-TO-CHECK.md',
} = {}) {
  const base = buildServiceGateCard(needsHuman, { reportPath });
  if (!channelNeeds.length) return base;
  return `${base}${buildChannelGateSection(channelNeeds, channelsReportPath)}`;
}

function buildServiceEndBanner(needsHuman, { reportPath = 'SERVICES-TO-CHECK.md' } = {}) {
  const count = needsHuman.length;
  const ids = needsHuman.slice(0, 3).map((item) => item.id).join(', ');
  const more = count > 3 ? ` и ещё ${count - 3}` : '';
  const lines = [
    BOX,
    `  ПРОВЕРКА СЕРВИСОВ: ${count} ${plural(count, 'запись ждёт', 'записи ждут', 'записей ждут')} человека`,
    `  ${ids}${more}`,
    `  Список: ${reportPath}`,
    '  Открыть этот файл в редакторе или браузере.',
  ];
  for (const item of needsHuman) {
    const action = agentActionFor(item);
    if (action) lines.push(`  ${action}`);
  }
  lines.push(BOX);
  return `${lines.join('\n')}\n`;
}

function buildChannelBannerSection(channelNeeds, channelsReportPath) {
  const count = channelNeeds.length;
  const urls = channelNeeds.slice(0, 3).map((item) => item.url).join(', ');
  const more = count > 3 ? ` и ещё ${count - 3}` : '';
  const lines = [
    BOX,
    `  ПРОВЕРКА КАНАЛОВ: ${count} ${plural(count, 'запись ждёт', 'записи ждут', 'записей ждут')} человека`,
    `  ${urls}${more}`,
    `  Список: ${channelsReportPath}`,
    '  Открыть этот файл в редакторе или браузере.',
    BOX,
  ];
  return `${lines.join('\n')}\n`;
}

export function buildEndBanner(needsHuman, {
  reportPath = 'SERVICES-TO-CHECK.md',
  channelNeeds = [],
  channelsReportPath = 'CHANNELS-TO-CHECK.md',
} = {}) {
  const base = buildServiceEndBanner(needsHuman, { reportPath });
  if (!channelNeeds.length) return base;
  return `${base}${buildChannelBannerSection(channelNeeds, channelsReportPath)}`;
}

function readAnswer(stdin) {
  return new Promise((resolve) => {
    let data = '';
    const finish = () => {
      stdin.off('data', onData);
      stdin.off('end', onEnd);
      stdin.pause?.();
      resolve(data.split('\n')[0].trim());
    };
    const onData = (chunk) => {
      data += String(chunk);
      if (data.includes('\n')) finish();
    };
    const onEnd = () => finish();
    stdin.setEncoding?.('utf8');
    stdin.on('data', onData);
    stdin.on('end', onEnd);
    stdin.resume?.();
  });
}

// Print the card always; read a line only when the input is interactive. A
// pipe, a file or CI must never wait for an answer.
export async function askGate({
  stdin = process.stdin,
  stdout = process.stdout,
  isTTY = false,
  reportPath = 'SERVICES-TO-CHECK.md',
  needsHuman = [],
  channelNeeds = [],
  channelsReportPath = 'CHANNELS-TO-CHECK.md',
} = {}) {
  stdout.write(buildGateCard(needsHuman, { reportPath, channelNeeds, channelsReportPath }));
  if (!isTTY) return 'continue';
  const answer = await readAnswer(stdin);
  return answer === '1' ? 'show' : 'continue';
}

export async function writeCheckReport(needsHuman, { reportPath = 'SERVICES-TO-CHECK.md' } = {}) {
  const { writeFile, mkdir } = await import('node:fs/promises');
  const { resolve, dirname } = await import('node:path');
  const target = resolve(reportPath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, renderCheckReport(needsHuman), 'utf8');
  return target;
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return {};
  }
}

export async function runGate({
  check = checkServices,
  createProbe = null,
  registryPath = REGISTRY_PATH,
  cachePath = '.cache/services-health.json',
  linkedCachePath = LINKED_CACHE_PATH,
  reportPath = 'SERVICES-TO-CHECK.md',
  checkChannels = null,
  groupsPath = 'channels.json',
  channelsReportPath = 'CHANNELS-TO-CHECK.md',
  stdin = process.stdin,
  stdout = process.stdout,
  isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY),
  now = new Date(),
} = {}) {
  // The pre-run check makes network requests and can take tens of seconds; the
  // header, the reason and the per-request lines tell the user what the run is
  // waiting for and why the check (including the human confirmation) exists.
  const writeLine = (line) => stdout.write(`${line}\n`);
  const progress = (line) => writeLine(`  ${line}`);
  writeLine('Проверка сервисов и каналов перед запуском: идут запросы в сеть (отключается --no-service-check)');
  writeLine('  зачем: проверяем, что сайты, боты и каналы ещё живы, чтобы не тратить запуск на мёртвые источники.');
  writeLine('  почему подтверждает человек: автоматика видит только ответ страницы, а не то, что сервис всё ещё делает то, что написано в описании; поэтому раз в 180 дней нужно ваше подтверждение.');

  // A test that injects its own check gets no session by default; the real
  // gate uses the one session probe and always closes it in finally.
  const makeProbe = createProbe ?? (check === checkServices ? createSessionBotProbe : null);
  const probeHandle = makeProbe ? await makeProbe() : null;
  let result = null;
  try {
    try {
      let registry;
      try {
        registry = await loadRegistry(registryPath);
      } catch {
        // no registry yet: nothing to check, but the injected check still runs
        registry = { version: 1, categories: CATEGORIES, services: [] };
      }
      const cache = await readJson(cachePath);
      const linkedCache = await readJson(linkedCachePath);
      result = await check({ registry, cache, linkedCache, now, botProbe: probeHandle?.probe, log: progress });
    } catch (error) {
      stdout.write(`Проверка сервисов не удалась: ${error.message}\n`);
    }
  } finally {
    await probeHandle?.close?.();
  }

  let channelNeeds = [];
  let channelsChecked = 0;
  if (checkChannels) {
    try {
      const channelResult = await checkChannels({ groupsPath, reportPath: channelsReportPath, now, log: progress });
      channelsChecked = channelResult.checked ?? 0;
      channelNeeds = [
        ...(channelResult.proposals ?? []).map((item) => ({
          url: item.url,
          reason: item.reason,
          proposal: true,
          dates: item.dates,
        })),
        ...(channelResult.soft ?? []).map((item) => ({
          url: item.url,
          reason: item.reason,
          proposal: false,
        })),
      ];
    } catch (error) {
      stdout.write(`Проверка каналов не удалась: ${error.message}\n`);
    }
  }

  const needsHuman = result?.needsHuman ?? [];

  if (result && (needsHuman.length > 0 || result.checked || result.linkedChecked)) {
    try {
      // Never write a registry that the rest of the toolchain cannot read: a
      // broken save would freeze every services command.
      const errors = validateRegistry(result.registry);
      if (errors.length) throw new Error(errors[0]);
      const atDefault = resolve(registryPath) === resolve(REGISTRY_PATH);
      await saveCheckState(result, {
        registryPath,
        cachePath,
        linkedCachePath,
        reportPath,
        needsHuman,
        servicesPath: atDefault ? fileURLToPath(new URL('../SERVICES.md', import.meta.url)) : undefined,
      });
    } catch (error) {
      stdout.write(`Не удалось сохранить проверку сервисов: ${error.message}\n`);
    }
  }

  const servicesChecked = (result?.checked ?? 0) + (result?.linkedChecked ?? 0);
  writeLine(
    `Проверка завершена: сервисов проверено ${servicesChecked}, каналов ${channelsChecked}, ` +
      `ждут человека ${needsHuman.length + channelNeeds.length}.`,
  );

  if (needsHuman.length === 0 && channelNeeds.length === 0) {
    return { needsHuman, channelNeeds, action: 'continue' };
  }
  const action = await askGate({
    stdin,
    stdout,
    isTTY,
    reportPath,
    needsHuman,
    channelNeeds,
    channelsReportPath,
  });
  return { needsHuman, channelNeeds, action };
}

export async function servicesRegistryExists(registryPath = REGISTRY_PATH) {
  try {
    await access(registryPath);
    return true;
  } catch {
    return false;
  }
}
