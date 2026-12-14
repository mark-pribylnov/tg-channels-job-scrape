import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { mergeCandidates, applyDenylist, validateDenylist } from '../scripts/find-services.mjs';

const base = () => ({
  version: 1,
  categories: [{ id: 'boards', label: 'Доски' }, { id: 'other', label: 'Другое' }],
  services: [{
    id: 'h-careers', name: 'h.careers', kind: 'website', url: 'https://h.careers/',
    category: 'boards', what: 'Доска', price: '', language: 'ru',
    sources: [{ channel: 'hcareers_jobs', foundIn: 'bio', snippet: 'h.careers' }],
    checked: '2026-12-13', autoChecked: '2026-12-13', status: 'verified', statusReason: null,
  }],
});
const candidate = (overrides = {}) => ({
  key: 'web:youngjunior.ru', kind: 'website', url: 'https://youngjunior.ru',
  name: 'youngjunior.ru', category: 'boards',
  sources: [{ channel: 'bigtechjobs', foundIn: 'bio', snippet: 'youngjunior.ru' }],
  ...overrides,
});

test('mergeCandidates adds a candidate and keeps the registry immutable', () => {
  const registry = base();
  const before = structuredClone(registry);
  const { registry: merged, added, updated } = mergeCandidates(registry, [candidate()]);
  assert.deepEqual(registry, before);
  assert.equal(added, 1);
  assert.equal(updated, 0);
  const entry = merged.services.find((s) => s.id === 'youngjunior-ru');
  assert.equal(entry.status, 'candidate');
  assert.equal(entry.checked, '');
  assert.equal(entry.autoChecked, '');
  assert.equal(merged.services.map((s) => s.id).join(), 'h-careers,youngjunior-ru');
});

test('mergeCandidates keeps verified dates and appends a new source only', () => {
  const { registry, updated } = mergeCandidates(base(), [
    candidate({ key: 'web:h.careers', url: 'https://h.careers', sources: [{ channel: 'habr_career', foundIn: 'post #9', snippet: 'h.careers' }] }),
  ]);
  const entry = registry.services.find((s) => s.id === 'h-careers');
  assert.equal(updated, 1);
  assert.equal(entry.status, 'verified');
  assert.equal(entry.checked, '2026-12-13');
  assert.equal(entry.autoChecked, '2026-12-13');
  assert.equal(entry.what, 'Доска');
  assert.deepEqual(entry.sources.map((s) => s.channel), ['hcareers_jobs', 'habr_career']);
});

test('mergeCandidates is idempotent and does not resurrect a rejected service', () => {
  const first = mergeCandidates(base(), [candidate()]).registry;
  assert.deepEqual(mergeCandidates(first, [candidate()]).registry, first);
  const rejected = structuredClone(first);
  rejected.services.find((s) => s.id === 'youngjunior-ru').status = 'rejected';
  rejected.services.find((s) => s.id === 'youngjunior-ru').statusReason = 'реклама';
  const again = mergeCandidates(rejected, [candidate()]).registry;
  assert.equal(again.services.find((s) => s.id === 'youngjunior-ru').status, 'rejected');
});

test('the CLI writes the registry and --dry-run does not', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'find-services-'));
  const channels = join(dir, 'raw.json');
  await writeFile(channels, JSON.stringify({
    'https://t.me/bigtechjobs': { ok: true, title: 'Jobs', description: 'Вакансии: https://youngjunior.ru/' },
  }));
  const registry = join(dir, 'services.json');
  await writeFile(registry, JSON.stringify(base(), null, 2));
  await mkdir(join(dir, 'results'), { recursive: true });
  const script = new URL('../scripts/find-services.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  execFileSync(process.execPath, [script, '--channels', channels, '--results', join(dir, 'results'), '--registry', registry], { stdio: 'pipe' });
  const written = JSON.parse(await readFile(registry, 'utf8'));
  assert.ok(written.services.some((s) => s.id === 'youngjunior-ru'));
  execFileSync(process.execPath, [script, '--channels', channels, '--results', join(dir, 'results'), '--registry', registry, '--dry-run'], { stdio: 'pipe' });
  assert.deepEqual(JSON.parse(await readFile(registry, 'utf8')), written);
});

test('the CLI ignores company links inside vacancy posts but keeps posting bots', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'find-services-jobs-'));
  const channels = join(dir, 'raw.json');
  await writeFile(channels, '{}');
  const registry = join(dir, 'services.json');
  await writeFile(registry, JSON.stringify(base(), null, 2));
  const results = join(dir, 'results');
  await mkdir(results, { recursive: true });
  await writeFile(join(results, 'jobfeed.md'), [
    '# t.me/jobfeed — Jobs',
    '',
    '## 1. 2026-12-02 10:00 UTC | #5',
    '- url: https://t.me/jobfeed/5',
    '- ссылки: https://company.test/career, https://t.me/jobs_bot',
    '',
    '**Текст (дословно):**',
    '~~~~text',
    'Вакансия Senior QA. Зарплата 200 000. Отклик: https://company.test/career',
    'Разместить вакансию: @jobs_bot',
    '~~~~',
    '',
  ].join('\n'));
  const script = new URL('../scripts/find-services.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  execFileSync(process.execPath, [script, '--channels', channels, '--results', results, '--registry', registry], { stdio: 'pipe' });
  const written = JSON.parse(await readFile(registry, 'utf8'));
  assert.ok(!written.services.some((s) => s.url.includes('company.test')));
  assert.ok(written.services.some((s) => s.url === 'https://t.me/jobs_bot'));
});

test('the denylist drops a whole host and a bot handle, keeps the rest', () => {
  const kept = candidate({ key: 'web:kept.test', url: 'https://kept.test' });
  const deniedHost = candidate({ key: 'web:apex.ru', url: 'https://apex.ru' });
  const deniedBot = candidate({ key: 'bot:dead_bot', kind: 'bot', url: 'https://t.me/dead_bot', name: '@dead_bot' });
  const out = applyDenylist([deniedHost, deniedBot, kept], {
    removed: [
      { kind: 'host', value: 'apex.ru', reason: 'магазин' },
      { kind: 'bot', value: 'Dead_Bot', reason: 'мёртвый' },
    ],
  });
  assert.deepEqual(out.map((c) => c.url), ['https://kept.test']);
  assert.equal(applyDenylist([kept], {}).length, 1);
});

test('validateDenylist rejects a bad kind, an empty value and a missing reason', () => {
  assert.deepEqual(validateDenylist({ removed: [{ kind: 'host', value: 'apex.ru', reason: 'магазин' }] }), []);
  assert.match(validateDenylist({}).join('\n'), /removed array/);
  assert.match(validateDenylist({ removed: [{ kind: 'car', value: 'x', reason: 'y' }] }).join('\n'), /unknown kind/);
  assert.match(validateDenylist({ removed: [{ kind: 'host', value: '', reason: 'y' }] }).join('\n'), /without a value/);
  assert.match(validateDenylist({ removed: [{ kind: 'bot', value: 'x', reason: '' }] }).join('\n'), /without a reason/);
  assert.match(validateDenylist({ removed: [
    { kind: 'host', value: 'apex.ru', reason: 'a' },
    { kind: 'host', value: 'APEX.RU', reason: 'b' },
  ] }).join('\n'), /duplicate/);
});

test('mergeCandidates stores the detected candidate language', () => {
  const { registry } = mergeCandidates(base(), [
    candidate({ key: 'web:boards.test', url: 'https://boards.test', language: 'en' }),
    candidate({ key: 'web:local.test', url: 'https://local.test' }),
  ]);
  assert.equal(registry.services.find((s) => s.id === 'boards-test').language, 'en');
  assert.equal(registry.services.find((s) => s.id === 'local-test').language, 'ru');
});

test('--sample hides education and ukrainian rows already in the registry', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'find-services-sample-'));
  const channels = join(dir, 'raw.json');
  await writeFile(channels, '{}');
  const registry = join(dir, 'services.json');
  const data = base();
  data.services.push(
    {
      id: 'course-fast-ai', name: 'course.fast.ai', kind: 'website', url: 'https://course.fast.ai',
      category: 'other', what: '', price: '', language: 'ru',
      sources: [{ channel: 'x', foundIn: 'bio', snippet: 'бесплатные курсы' }],
      checked: '', autoChecked: '', status: 'candidate', statusReason: null,
    },
    {
      id: 'uk-bot', name: '@uk_bot', kind: 'bot', url: 'https://t.me/uk_bot',
      category: 'other', what: '', price: '', language: 'uk',
      sources: [{ channel: 'x', foundIn: 'bio', snippet: 'пошук роботи' }],
      checked: '', autoChecked: '', status: 'candidate', statusReason: null,
    },
    {
      id: 'stale-uk', name: 'robota.example', kind: 'website', url: 'https://robota.example',
      category: 'boards', what: '', price: '', language: 'ru',
      sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Пошук вакансій та роботи в Україні' }],
      checked: '', autoChecked: '', status: 'candidate', statusReason: null,
    },
    {
      id: 'boards-ok', name: 'boards.test', kind: 'website', url: 'https://boards.test',
      category: 'boards', what: '', price: '', language: 'ru',
      sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Доска вакансий' }],
      checked: '', autoChecked: '', status: 'candidate', statusReason: null,
    },
  );
  await writeFile(registry, JSON.stringify(data, null, 2));
  await mkdir(join(dir, 'results'), { recursive: true });
  const out = join(dir, 'sample.md');
  const script = new URL('../scripts/find-services.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  execFileSync(process.execPath, [script, '--channels', channels, '--results', join(dir, 'results'), '--registry', registry, '--sample', '10', '--out', out], { stdio: 'pipe' });
  const table = await readFile(out, 'utf8');
  assert.match(table, /\| boards-ok \|/);
  assert.doesNotMatch(table, /course-fast-ai/);
  assert.doesNotMatch(table, /uk-bot/);
  assert.doesNotMatch(table, /stale-uk/);
});

test('mining drops courses and ukrainian services but keeps interview prep', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'find-services-filter-'));
  const channels = join(dir, 'raw.json');
  await writeFile(channels, JSON.stringify({
    'https://t.me/bigtechjobs': {
      ok: true,
      title: 'Jobs',
      description: [
        'Курсы для QA: https://courses.test',
        'Пошук вакансій: https://robota.ua',
        'Подготовка к собеседованиям: https://interview-prep.example',
      ].join('\n'),
    },
  }));
  const registry = join(dir, 'services.json');
  const data = base();
  data.categories.push({ id: 'interview', label: 'Подготовка к собеседованиям' });
  await writeFile(registry, JSON.stringify(data, null, 2));
  await mkdir(join(dir, 'results'), { recursive: true });
  const script = new URL('../scripts/find-services.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  execFileSync(process.execPath, [script, '--channels', channels, '--results', join(dir, 'results'), '--registry', registry], { stdio: 'pipe' });
  const written = JSON.parse(await readFile(registry, 'utf8'));
  const urls = written.services.map((s) => s.url);
  assert.ok(urls.includes('https://interview-prep.example'));
  assert.ok(!urls.includes('https://courses.test'));
  assert.ok(!urls.includes('https://robota.ua'));
});
