import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRegistry, validateRegistry, REGISTRY_PATH } from '../scripts/services-registry.mjs';
import { ROLE_SLUGS } from '../scripts/services-linked-channel.mjs';

const seed = await loadRegistry();

test('the seed registry is valid with 9 categories and the known services', () => {
  assert.deepEqual(validateRegistry(seed), []);
  assert.equal(seed.categories.length, 9);
  assert.deepEqual(seed.services.map((s) => s.id), [...seed.services.map((s) => s.id)].sort());
  for (const id of ['sofi', 'youngjunior', 'h-careers', 'bot-h4companies-bot', 'bot-it-jobs-resumes-bot', 'solvery']) {
    assert.ok(seed.services.some((s) => s.id === id), id);
  }
});

test('the seed registry roles mirror the channels.json groups in file order', () => {
  assert.ok(Array.isArray(seed.roles));
  assert.equal(seed.roles.length, 24);
  assert.deepEqual(seed.roles.map((role) => role.id), ROLE_SLUGS);
  for (const role of seed.roles) {
    assert.equal(typeof role.label, 'string');
    assert.ok(role.label.trim(), role.id);
  }
});

test('validateRegistry accepts the new optional fields and rejects bad ones', () => {
  const base = { version: 1, categories: [{ id: 'other', label: 'Другое' }], roles: [{ id: 'gamedev', label: 'GameDev' }], services: [] };
  const entry = { id: 'svc', kind: 'bot', url: 'https://t.me/gamedevHR_bot', category: 'other',
    what: 'x', sources: [{ channel: null, foundIn: 'chat (manual)', snippet: 'x' }],
    checked: '2026-12-13', autoChecked: '', status: 'verified', linkedChannel: 'gamedevjob',
    lastPostAt: '2026-12-10', postsPerMonth: 2, role: 'gamedev' };
  assert.deepEqual(validateRegistry({ ...base, services: [entry] }), []);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, role: 'unknown' }] }).length);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, postsPerMonth: -1 }] }).length);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, lastPostAt: '12-10-2026' }] }).length);

  // Empty and null forms are valid; absent fields are valid.
  assert.deepEqual(validateRegistry({ ...base, services: [{ ...entry, linkedChannel: '', lastPostAt: '', postsPerMonth: null, role: '' }] }), []);
  assert.deepEqual(validateRegistry({ ...base, services: [{ ...entry, linkedChannel: undefined, lastPostAt: undefined, postsPerMonth: undefined, role: undefined }] }), []);

  // Missing roles array is tolerated, but then no role id is known.
  const { roles: _roles, ...noRoles } = base;
  assert.deepEqual(validateRegistry({ ...noRoles, services: [{ ...entry, role: '' }] }), []);
  assert.match(validateRegistry({ ...noRoles, services: [entry] }).join('\n'), /role/);

  // Type checks on each new field.
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, linkedChannel: 123 }] }).length);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, lastPostAt: 20261210 }] }).length);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, postsPerMonth: 1.5 }] }).length);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, postsPerMonth: '2' }] }).length);
  assert.ok(validateRegistry({ ...base, services: [{ ...entry, role: 5 }] }).length);
});

test('validateRegistry checks the roles array shape and duplicate ids', () => {
  const base = { version: 1, categories: [], services: [] };
  assert.deepEqual(validateRegistry({ ...base, roles: [{ id: 'gamedev', label: 'GameDev' }] }), []);
  assert.match(validateRegistry({ ...base, roles: 'gamedev' }).join('\n'), /roles/);
  assert.match(validateRegistry({ ...base, roles: [{ id: '', label: 'GameDev' }] }).join('\n'), /role/);
  assert.match(validateRegistry({ ...base, roles: [{ id: 'gamedev', label: '' }] }).join('\n'), /role/);
  assert.match(validateRegistry({ ...base, roles: [{ id: 'gamedev', label: 'GameDev' }, { id: 'gamedev', label: 'Again' }] }).join('\n'), /duplicate role id/);
});

test('validateRegistry rejects duplicate ids and unknown categories', () => {
  const dup = structuredClone(seed);
  dup.services.push(structuredClone(dup.services[0]));
  assert.match(validateRegistry(dup).join('\n'), /duplicate id/);
  const bad = structuredClone(seed);
  bad.services[0].category = 'nope';
  assert.match(validateRegistry(bad).join('\n'), /unknown category/);
});

test('validateRegistry requires what, sources and checked on verified entries', () => {
  // data/services.json gains mined candidates in Task 9; these rules apply to a
  // verified entry, so pick one instead of assuming services[0].
  const verified = () => seed.services.find((s) => s.status === 'verified');
  const bad = structuredClone(seed);
  bad.services.find((s) => s.status === 'verified').what = '';
  assert.match(validateRegistry(bad).join('\n'), /what/);
  const noSource = structuredClone(seed);
  noSource.services.find((s) => s.status === 'verified').sources = [];
  assert.match(validateRegistry(noSource).join('\n'), /source/);
  const noDate = structuredClone(seed);
  noDate.services.find((s) => s.status === 'verified').checked = '';
  assert.match(validateRegistry(noDate).join('\n'), /checked/);
  assert.ok(verified());
});

test('autoChecked is empty or a date', () => {
  const ok = structuredClone(seed);
  ok.services[0].autoChecked = '';
  assert.deepEqual(validateRegistry(ok), []);
  const bad = structuredClone(seed);
  bad.services[0].autoChecked = 'вчера';
  assert.match(validateRegistry(bad).join('\n'), /autoChecked/);
});

test('a bot needs a t.me handle and no website', () => {
  const bot = seed.services.find((s) => s.kind === 'bot');
  assert.match(bot.url, /^https:\/\/t\.me\/[A-Za-z][A-Za-z0-9_]{3,31}$/);
  const bad = structuredClone(seed);
  bad.services.find((s) => s.kind === 'bot').url = 'https://example.com';
  assert.match(validateRegistry(bad).join('\n'), /bot url/);
});

test('a bot url must end in bot so /start never goes to a person or group', () => {
  const bad = structuredClone(seed);
  bad.services.find((s) => s.kind === 'bot').url = 'https://t.me/real_user';
  assert.match(validateRegistry(bad).join('\n'), /bot url/);
});

test('a price carries the date it was checked', () => {
  const bad = structuredClone(seed);
  bad.services.find((s) => s.id === 'sofi').price = 'от 245 ₽/неделю';
  assert.match(validateRegistry(bad).join('\n'), /price date/);
});

test('rejected, stale and dead need a reason', () => {
  const bad = structuredClone(seed);
  bad.services[0].status = 'dead';
  bad.services[0].statusReason = '';
  assert.match(validateRegistry(bad).join('\n'), /statusReason/);
});

test('REGISTRY_PATH points at data/services.json', () => {
  assert.match(REGISTRY_PATH.replaceAll('\\', '/'), /data\/services\.json$/);
});

import { renderServices } from '../scripts/services-registry.mjs';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

test('renderServices is deterministic and shows verified entries only', () => {
  const data = structuredClone(seed);
  data.services.push({
    id: 'zz-candidate', name: 'Кандидат', kind: 'website', url: 'https://zz.test/',
    category: 'other', what: '', price: '', language: 'ru',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'zz.test' }],
    checked: '', autoChecked: '', status: 'candidate', statusReason: null,
  });
  const text = renderServices(data);
  assert.equal(renderServices(data), text);
  assert.doesNotMatch(text, /Кандидат/);
  assert.match(text, /h\.careers/);
  assert.match(text, /@h4companies_bot/);
  assert.match(text, /Доски и агрегаторы вакансий/);
  assert.match(text, /Автопроверка/);
  assert.doesNotMatch(text, /\d{4}-\d{2}-\d{2}T/);
});

test('renderServices shows a Роль column with the role label or an em dash', () => {
  const data = structuredClone(seed);
  const gamedev = data.services.find((s) => s.id === 'bot-gamedevhr-bot');
  gamedev.role = 'gamedev';
  const text = renderServices(data);
  assert.match(text, /\| Сервис \| Что делает \| Роль \| Источник \| Проверено человеком \| Автопроверка \|/);
  assert.match(text, /\|---\|---\|---\|---\|---\|---\|/);
  assert.match(text, /\| \[@gamedevHR_bot\]\(https:\/\/t\.me\/gamedevHR_bot\) · бот \| .* \| GameDev \| \[@gamedevjob\]\(https:\/\/t\.me\/gamedevjob\), bio \|/);
  assert.match(text, /\[@h4companies_bot\]\(https:\/\/t\.me\/h4companies_bot\) · бот \| .* \| — \|/);

  // An id with no matching label falls back to the em dash, deterministically.
  const orphan = structuredClone(seed);
  orphan.services.find((s) => s.id === 'bot-gamedevhr-bot').role = 'no-such-role';
  assert.match(renderServices(orphan), /\[@gamedevHR_bot\]\(https:\/\/t\.me\/gamedevHR_bot\) · бот \| .* \| — \|/);
});

test('renderServices links the source channel and post instead of a bare post number', () => {
  const data = structuredClone(seed);
  const entry = data.services.find((s) => s.id === 'h-careers');
  entry.sources = [{ channel: 'hcareers_jobs', foundIn: 'post #123', snippet: 'h.careers' }];
  const text = renderServices(data);
  assert.match(
    text,
    /\[@hcareers_jobs\]\(https:\/\/t\.me\/hcareers_jobs\), \[пост: https:\/\/t\.me\/hcareers_jobs\/123\]\(https:\/\/t\.me\/hcareers_jobs\/123\)/,
  );
});

test('stale and dead services are listed with a reason, never removed', () => {
  const data = structuredClone(seed);
  const dead = data.services.find((s) => s.id === 'sofi');
  dead.status = 'dead';
  dead.statusReason = 'домен не открывается';
  const text = renderServices(data);
  assert.match(text, /Устаревшие и закрытые/);
  assert.match(text, /домен не открывается/);
});

test('build --check fails when SERVICES.md is stale and passes when fresh', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'build-services-'));
  const out = join(dir, 'SERVICES.md');
  const script = new URL('../scripts/build-services.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  await writeFile(out, 'старый файл\n');
  assert.throws(() => execFileSync(process.execPath, [script, '--out', out, '--check'], { stdio: 'pipe' }));
  execFileSync(process.execPath, [script, '--out', out], { stdio: 'pipe' });
  assert.equal(await readFile(out, 'utf8'), renderServices(seed));
  execFileSync(process.execPath, [script, '--out', out, '--check'], { stdio: 'pipe' });
});

const withBotCheck = (botCheck) => {
  const data = structuredClone(seed);
  data.services[0].botCheck = botCheck;
  return data;
};

test('botCheck with an answered session reply is valid', () => {
  assert.deepEqual(validateRegistry(withBotCheck({
    at: '2026-12-14', answered: true, method: 'session',
    reply: 'Пришлите резюме', replyAt: '2026-12-14', canPost: 'resume',
  })), []);
});

test('botCheck rejects an unknown check method', () => {
  assert.match(validateRegistry(withBotCheck({ at: '2026-12-14', method: 'bot' })).join('\n'), /botCheck\.method/);
});

test('botCheck rejects an unknown posting capability', () => {
  assert.match(validateRegistry(withBotCheck({ at: '2026-12-14', canPost: 'maybe' })).join('\n'), /botCheck\.canPost/);
});

test('botCheck rejects a reply longer than 200 characters', () => {
  assert.match(validateRegistry(withBotCheck({ at: '2026-12-14', reply: 'x'.repeat(201) })).join('\n'), /botCheck\.reply/);
});

test('botCheck requires a boolean or null answered', () => {
  assert.match(validateRegistry(withBotCheck({ at: '2026-12-14', answered: 'yes' })).join('\n'), /botCheck\.answered/);
});
