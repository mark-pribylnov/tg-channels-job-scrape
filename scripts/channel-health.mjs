// Pure rules for channel freshness: no filesystem, no network, no process state.
// The I/O shell in check-channels-health.mjs injects the fetch and the writes.

import { STATUS } from './check-channels-core.mjs';

export const AUTO_TTL_DAYS = 30;
export const DEFAULT_LIMIT = 15;
export const STRIKE_GAP_MS = 86_400_000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

export function isoDate(now = new Date()) {
  return new Date(now).toISOString().slice(0, 10);
}

export function isDue(health, now, { force = false } = {}) {
  if (force) return true;
  if (health?.proposedAt) return false;
  if (!health?.checkedAt) return true;
  const checked = Date.parse(`${health.checkedAt}T00:00:00Z`);
  if (!Number.isFinite(checked)) return true;
  return checked <= now.getTime() - AUTO_TTL_DAYS * 86_400_000;
}

export function selectDue(groups, now, { limit = DEFAULT_LIMIT, force = false } = {}) {
  const due = [];
  const seen = new Set();
  const max = force ? 0 : Math.max(0, limit);
  for (const group of groups || []) {
    for (const url of group.channels || []) {
      const health = group.health?.[url];
      if (!isDue(health, now, { force })) continue;
      if (seen.has(url)) continue;
      seen.add(url);
      if (max && due.length >= max) return due;
      due.push({ group, url, health });
    }
  }
  return due;
}

export function applyOutcome(health, row, now = new Date()) {
  const next = {
    checkedAt: isoDate(now),
    failures: [...(health?.failures ?? [])],
    proposedAt: health?.proposedAt ?? null,
  };
  if (row.status === STATUS.OK) {
    next.failures = [];
    next.proposedAt = null;
    return next;
  }
  if (row.status === STATUS.UNVERIFIED) return next;
  if (row.status === STATUS.BROKEN) {
    const last = next.failures[next.failures.length - 1];
    const gap = last ? now.getTime() - Date.parse(last.at) : Infinity;
    if (next.failures.length < 2 && (!last || gap >= STRIKE_GAP_MS)) {
      next.failures = [...next.failures, { at: now.toISOString(), reason: row.reason || 'broken' }];
    }
  }
  return next;
}

export function confirmable(health, now = new Date()) {
  const failures = health?.failures ?? [];
  if (failures.length < 2 || health?.proposedAt) return false;
  const first = Date.parse(failures[0].at);
  const second = Date.parse(failures[1].at);
  if (!Number.isFinite(first) || !Number.isFinite(second)) return false;
  return second - first >= STRIKE_GAP_MS;
}

export function proposalFrom(group, url, health) {
  return {
    url,
    role: group.role,
    reason: health.failures[health.failures.length - 1].reason,
    dates: health.failures.map((failure) => failure.at),
    proposedAt: health.proposedAt,
  };
}

export function pendingProposals(groups = []) {
  const proposals = [];
  for (const group of groups ?? []) {
    for (const [url, health] of Object.entries(group.health ?? {})) {
      if (!health?.proposedAt) continue;
      const failures = health.failures ?? [];
      if (failures.length < 2) continue;
      proposals.push(proposalFrom(group, url, health));
    }
  }
  return proposals;
}

export function propose(groups, now = new Date()) {
  const next = structuredClone(groups ?? []);
  const proposals = [];
  for (const group of next) {
    for (const [url, health] of Object.entries(group.health ?? {})) {
      if (!confirmable(health, now)) continue;
      health.proposedAt = isoDate(now);
      proposals.push(proposalFrom(group, url, health));
    }
  }
  return { groups: next, proposals };
}

export function needsHumanRows(results = []) {
  return results
    .filter((row) => row.status === STATUS.UNVERIFIED)
    .map((row) => ({ url: row.url, reason: row.reason }));
}

export function renderChannelReport({ proposals = [], soft = [] } = {}) {
  const lines = [
    '# Каналы, которые ждут решения',
    '',
    'Файл создан `scripts/check-channels-health.mjs`; он локальный и не коммитится.',
    'Ни один канал не удаляется автоматически: решение принимает человек.',
    '',
  ];
  if (proposals.length) {
    lines.push('## Предложения удалить', '');
    for (const item of proposals) {
      lines.push(`- ${item.url} (${item.role}) — ${item.reason}; проверки: ${(item.dates || []).join(', ')}`);
      lines.push(`  Оставить: \`node scripts/mark-channel.mjs ${item.url} --keep\``);
      lines.push(`  Удалить: \`node scripts/mark-channel.mjs ${item.url} --drop --reason "…"\``);
      lines.push('');
    }
  }
  if (soft.length) {
    lines.push('## Без подтверждения', '');
    for (const item of soft) {
      lines.push(`- ${item.url} — ${item.reason}; откройте ссылку и решите сами.`);
    }
    lines.push('');
  }
  if (!proposals.length && !soft.length) lines.push('Ничего не ждёт решения.', '');
  return `${lines.join('\n').trimEnd()}\n`;
}

export function validateHealth(groups = []) {
  const errors = [];
  for (const group of groups) {
    if (!group || !Array.isArray(group.channels)) continue;
    if (group.health === undefined) continue;
    if (group.health === null || typeof group.health !== 'object' || Array.isArray(group.health)) {
      errors.push(`${group.role}: health должен быть объектом`);
      continue;
    }
    const live = new Set(group.channels);
    for (const [url, entry] of Object.entries(group.health)) {
      if (!live.has(url)) errors.push(`${group.role}: health содержит ${url}, которого нет в channels`);
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        errors.push(`${url}: health-запись должна быть объектом`);
        continue;
      }
      if (entry.checkedAt !== undefined && !DATE_RE.test(entry.checkedAt)) {
        errors.push(`${url}: checkedAt должен быть YYYY-MM-DD`);
      }
      const failures = entry.failures;
      if (failures !== undefined) {
        if (!Array.isArray(failures)) {
          errors.push(`${url}: failures должен быть массивом`);
        } else {
          if (failures.length > 2) errors.push(`${url}: failures содержит больше двух записей`);
          for (const failure of failures) {
            if (!failure || typeof failure !== 'object' || Array.isArray(failure)) {
              errors.push(`${url}: failures содержит не объект`);
              continue;
            }
            if (!TIMESTAMP_RE.test(failure.at ?? '')) errors.push(`${url}: failures[].at должен быть UTC-временем`);
            if (!String(failure.reason ?? '').trim()) errors.push(`${url}: failures[].reason обязателен`);
          }
        }
      }
      if (entry.proposedAt !== undefined && entry.proposedAt !== null) {
        if (!DATE_RE.test(entry.proposedAt)) errors.push(`${url}: proposedAt должен быть YYYY-MM-DD`);
        else if (!Array.isArray(failures) || failures.length < 2) errors.push(`${url}: proposedAt только при двух strike-записях`);
      }
    }
  }
  return errors;
}

export async function runChannelHealth({
  groups = [],
  check,
  recheck,
  now = new Date(),
  limit = DEFAULT_LIMIT,
  force = false,
  concurrency = 1,
  log = () => {},
} = {}) {
  const next = structuredClone(groups);
  const due = selectDue(next, now, { limit, force });
  const results = [];
  let idx = 0;
  const workers = Math.max(1, Math.min(Math.max(1, concurrency), due.length || 1));

  async function worker() {
    while (idx < due.length) {
      const item = due[idx++];
      log(`проверяю канал ${item.url}`);
      const result = await check(item.url);
      const row = { ...item, ...result, group: item.group };
      results.push(row);
      log(`${result.status} ${item.url} | ${result.reason}`);
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));

  const suspects = results.filter(
    (row) => row.status === STATUS.BROKEN || row.status === STATUS.UNVERIFIED,
  );
  if (suspects.length && recheck) await recheck(suspects, { log });

  for (const row of results) {
    const previous = row.group.health?.[row.url];
    row.group.health = { ...(row.group.health ?? {}), [row.url]: applyOutcome(previous, row, now) };
  }

  const failed = results.filter((row) => row.status === STATUS.BROKEN).length;
  const soft = needsHumanRows(results);
  const proposed = propose(next, now);
  return {
    groups: proposed.groups,
    checked: results.length,
    failed,
    soft,
    proposals: pendingProposals(proposed.groups),
  };
}
