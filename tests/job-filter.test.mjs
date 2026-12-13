import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { classifyPost, jobCounts, JOB_RULES } from '../scripts/job-filter.mjs';

const sample = JSON.parse(
  await readFile(new URL('../evidence/job-posts-labeled.json', import.meta.url), 'utf8'),
);

test('the manual documents every rule id, weight and veto', async () => {
  const manual = await readFile(new URL('../docs/manuals/job-filter.md', import.meta.url), 'utf8');
  assert.match(manual, new RegExp(`\\*\\*${JOB_RULES.threshold}\\*\\*`));
  for (const [id, weight] of Object.entries(JOB_RULES.weights)) {
    const mark = weight > 0 ? `+${weight}` : `−${Math.abs(weight)}`;
    assert.ok(manual.includes(`| \`${id}\` | ${mark} |`), `manual is missing ${id} with weight ${mark}`);
  }
  for (const id of JOB_RULES.strong) {
    assert.ok(manual.includes(`\`${id}\``), `manual is missing strong signal ${id}`);
  }
  for (const id of JOB_RULES.contextual.softened) {
    assert.ok(manual.includes(`\`${id}\``), `manual is missing softened signal ${id}`);
  }
  assert.match(manual, /\*\*−1\*\*/);
  for (const id of JOB_RULES.contextual.vetoes) {
    assert.ok(manual.includes(`\`${id}\``), `manual is missing veto ${id}`);
  }
  for (const id of JOB_RULES.contextual.conditionalVetoes) {
    assert.ok(manual.includes(`\`${id}\``), `manual is missing conditional veto ${id}`);
  }
  assert.match(manual, /вето/i);
});

test('a single vacancy is a job with explainable signals', () => {
  const result = classifyPost({
    text: [
      'Вакансия: Senior Python-разработчик',
      'Компания: Acme',
      'Зарплата: от 250 000 ₽',
      'Удалёнка, full-time',
      'Требования: опыт Python от 3 лет',
      'Откликнуться: @hr_acme',
    ].join('\n'),
  });
  assert.equal(result.isJob, true);
  assert.ok(result.score >= JOB_RULES.threshold);
  assert.ok(result.signals.includes('vacancy_word'));
  assert.ok(result.signals.includes('salary'));
  assert.ok(result.signals.includes('requirements'));
});

test('a digest of vacancies is a job post', () => {
  const result = classifyPost({
    text: [
      'Вакансии в разработке на Хабр Карьере.',
      'Python-разработчик в Acme. Можно удаленно. 200 000 — 220 000 ₽.',
      'Откликнуться на Хабр Карьере.',
    ].join('\n'),
    links: ['https://career.habr.com/vacancies/123'],
  });
  assert.equal(result.isJob, true);
  assert.ok(result.signals.includes('digest'));
  assert.ok(result.signals.includes('apply_link'));
});

test('a career-service advertisement stays other even when it names vacancies', () => {
  const result = classifyPost({
    text: [
      'Новая работа в планах на 2027 год? Поиск возьмём на себя.',
      'Мы подготовим резюме и сопроводительные, подберём вакансии и сами на них откликнемся.',
      'В careerspace действуют новогодние скидки до 50% на карьерную поддержку.',
      'Напишите нам, чтобы забрать место.',
    ].join('\n'),
  });
  assert.equal(result.isJob, false);
  assert.ok(result.signals.includes('service_ad'));
});

test('a candidate resume is not a job post', () => {
  const result = classifyPost({
    text: [
      'Ищу работу: 3D Level Artist, Environment Artist, Tech Artist',
      'Меня зовут Даниил, художник. 7 лет опыта работы в мобильных и PC играх.',
      'Навыки: полный цикл создания локаций.',
      'Контакты: @daniil_artist',
    ].join('\n'),
  });
  assert.equal(result.isJob, false);
  assert.ok(result.signals.includes('candidate_resume'));
});

test('a candidate looking for projects stays other even with a role hint', () => {
  const result = classifyPost({
    text: [
      'Приветствую! Меня зовут Игорь Цыба — 3D-аниматор / VFX-артист.',
      'Ищу интересные проекты. Открыт к сотрудничеству!',
      'E-mail: igr6@yandex.ru',
    ].join('\n'),
    hints: { title: 'Приветствую! Меня зовут Игорь Цыба', company: '3D-аниматор / VFX-артист' },
  });
  assert.equal(result.isJob, false);
  assert.ok(result.signals.includes('candidate_resume'));
});

test('a resume with salary expectations is vetoed even when it scores as a job', () => {
  const result = classifyPost({
    text: [
      'Ищу работу: 3D Level Artist, Environment Artist, Tech Artist',
      'Ожидания: от 200 000 ₽.',
      'Удалёнка. Требования: опыт 3 года.',
      'Контакты: @daniil_artist',
    ].join('\n'),
  });
  assert.equal(result.isJob, false);
  assert.ok(result.score >= JOB_RULES.threshold);
  assert.ok(result.signals.includes('candidate_resume'));
});

test('a service ad with a role, salary and remote format is vetoed', () => {
  const result = classifyPost({
    text: [
      'Карьерный консультант: подберём вакансии, откликнемся за вас.',
      'Зарплата от 150 000 ₽, удалёнка. Приглашаем!',
    ].join('\n'),
  });
  assert.equal(result.isJob, false);
  assert.ok(result.signals.includes('service_ad'));
});

test('a service ad is not a veto when the post is a concrete vacancy with an ad footer', () => {
  const post = sample.posts.find((item) => item.id === 15779);
  const result = classifyPost(post);
  assert.equal(result.isJob, true);
  assert.ok(result.signals.includes('service_ad'));
  assert.ok(result.signals.includes('apply_link'));
});

test('a hiring post with «Ищу в команду» is a job, not a candidate resume', () => {
  const result = classifyPost({
    text: 'Ищу в команду backend-разработчика. Удалёнка. 150 000 ₽. Отклик: @hr',
  });
  assert.equal(result.isJob, true);
  assert.ok(!result.signals.includes('candidate_resume'));
});

test('a case study about a successful search is vetoed even with salary and a reply path', () => {
  const result = classifyPost({
    text: [
      'Все вакансии мимо!',
      'Ирина — тестировщица с пятилетним опытом. Она хотела больше автоматизации.',
      'Она откликалась на вакансии, но получала отказы.',
      'Зарплата 200 000 ₽, удалёнка. Откликнуться: @hr.',
    ].join('\n'),
  });
  assert.equal(result.isJob, false);
  assert.ok(result.signals.includes('case_study'));
});

test('a news article about resumes stays other', () => {
  const result = classifyPost({
    text: [
      'Резюме начнут сверять с трудовой. Больше всех пострадают не те, кто врёт.',
      'В сентябре правительство разрешило сайтам по поиску работы получать данные через Госуслуги.',
      'Разбираем, что это значит для рынка труда.',
    ].join('\n'),
  });
  assert.equal(result.isJob, false);
});

test('a course advertisement stays other', () => {
  const result = classifyPost({
    text: 'Собрали курсы от проверенных школ, выбирайте что больше понравится. Яндекс Практикум, Нетология, MBA Академия.',
  });
  assert.equal(result.isJob, false);
});

test('an empty or media-only post is other with score 0', () => {
  const result = classifyPost({ text: '' });
  assert.deepEqual(result, { isJob: false, score: 0, signals: [] });
});

test('the classifier is deterministic and returns stable signal ids', () => {
  const post = {
    text: 'Ищем backend-разработчика. Удалёнка. Зарплата от 200 000 ₽. Требования: Python. Отклик: @hr.',
    links: ['https://hh.ru/vacancy/123'],
  };
  const first = classifyPost(post);
  const second = classifyPost(post);
  assert.deepEqual(first, second);
  assert.deepEqual(first.signals, [...new Set(first.signals)]);
  assert.equal(first.isJob, true);
});

test('jobCounts counts jobs and other posts', () => {
  assert.deepEqual(
    jobCounts([{ job: { isJob: true } }, { job: { isJob: false } }, { job: { isJob: true } }]),
    { jobs: 2, other: 1 },
  );
});

test('the labeled sample is stored with both verdicts', () => {
  assert.equal(sample.posts.length, 166);
  assert.equal(sample.posts.filter((post) => post.label === 'job').length, 96);
  assert.equal(sample.posts.filter((post) => post.label === 'other').length, 70);
  for (const post of sample.posts) {
    assert.ok(post.channel && Number.isFinite(post.id), `bad sample entry: ${JSON.stringify(post).slice(0, 80)}`);
    assert.ok(post.label === 'job' || post.label === 'other');
    assert.equal(typeof post.text, 'string');
  }
});

test('the evaluation script reports precision and recall for the stored sample', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const output = execFileSync(process.execPath, ['scripts/evaluate-job-filter.mjs'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.match(output, /precision/i);
  assert.match(output, /recall/i);
  assert.match(output, /166/);
});
