import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  normalizeServiceUrl, isExcludedServiceUrl, serviceKey, slugifyServiceId,
  guessCategory, extractCandidates, parseResultDump,
  detectServiceLanguage, isEducationalExcluded, isProposableService, isProposableEntry,
} from '../scripts/services-signals.mjs';

test('normalizeServiceUrl strips www, query, hash and a trailing slash', () => {
  assert.equal(normalizeServiceUrl('https://WWW.H.Careers/for-business/?utm=1#x'), 'https://h.careers/for-business');
  assert.equal(normalizeServiceUrl('https://youngjunior.ru/'), 'https://youngjunior.ru');
  assert.equal(normalizeServiceUrl('tg://resolve?domain=x'), null);
  assert.equal(normalizeServiceUrl('mailto:a@b.c'), null);
});

test('excluded hosts are short links, hh vacancies, socials and telegram', () => {
  for (const url of [
    'https://clck.ru/3XFKmo', 'https://hh.ru/vacancy/123',
    'https://vk.com/x', 'https://t.me/bigtechjobs', 'https://u.habr.com/3epVc',
  ]) assert.equal(isExcludedServiceUrl(url), true, url);
  assert.equal(isExcludedServiceUrl('https://h.careers/'), false);
});

test('serviceKey and slugifyServiceId are stable for websites and bots', () => {
  assert.equal(serviceKey({ kind: 'website', url: 'https://h.careers/for-business' }), 'web:h.careers/for-business');
  assert.equal(slugifyServiceId('web:h.careers'), 'h-careers');
  assert.equal(slugifyServiceId('web:youngjunior.ru'), 'youngjunior-ru');
  assert.equal(serviceKey({ kind: 'bot', url: 'https://t.me/h4companies_bot' }), 'bot:h4companies_bot');
  assert.equal(slugifyServiceId('bot:h4companies_bot'), 'bot-h4companies-bot');
});

test('extractCandidates finds a website and a bot in a bio', () => {
  const candidates = extractCandidates({
    channel: 'hcareers_jobs',
    description: 'Подборка вакансий для продактов — https://h.careers . Размещение: https://h.careers/for-business . Бот: @h4companies_bot . Короткая: https://clck.ru/3GMYg6',
    posts: [],
  });
  assert.deepEqual(candidates.map((c) => c.url).sort(), [
    'https://h.careers', 'https://h.careers/for-business', 'https://t.me/h4companies_bot',
  ]);
  assert.equal(candidates[0].sources[0].channel, 'hcareers_jobs');
  assert.equal(candidates[0].sources[0].foundIn, 'bio');
});

test('a post URL needs a service phrase; a bot handle does not', () => {
  const plain = extractCandidates({
    channel: 'x', description: '', posts: [{ id: 7, text: 'Свежая подборка', links: ['https://example.com/a'] }],
  });
  assert.deepEqual(plain, []);
  const phrase = extractCandidates({
    channel: 'x', description: '', posts: [{ id: 7, text: 'Наша платформа: https://example.com/a', links: ['https://example.com/a'] }],
  });
  assert.equal(phrase.length, 1);
  assert.equal(phrase[0].sources[0].foundIn, 'post #7');
  const bot = extractCandidates({
    channel: 'x', description: '', posts: [{ id: 8, text: 'Отклики: @refer_me_it_bot', links: [] }],
  });
  assert.equal(bot[0].url, 'https://t.me/refer_me_it_bot');
});

test('one service keeps two sources and the channel own link is skipped', () => {
  const candidates = extractCandidates({
    channel: 'bigtechjobs',
    description: 'Вакансии: https://youngjunior.ru/',
    posts: [{ id: 3, text: 'Платформа: https://youngjunior.ru/', links: ['https://youngjunior.ru/'] }],
  });
  assert.equal(candidates.length, 1);
  assert.deepEqual(candidates[0].sources.map((s) => s.foundIn), ['bio', 'post #3']);
});

test('guessCategory uses fixed keywords', () => {
  assert.equal(guessCategory('Проверка резюме и сопроводительное письмо'), 'resume');
  assert.equal(guessCategory('Зарплаты в IT'), 'salary');
  assert.equal(guessCategory('Размещение вакансий', 'bot'), 'posting');
  assert.equal(guessCategory('Менторинг и карьерные консультации'), 'community');
});

test('parseResultDump reads card ids, links and the full text', async () => {
  const md = await readFile(new URL('./fixtures/channel-dump.md', import.meta.url), 'utf8');
  const dump = parseResultDump(md);
  assert.equal(dump.channel, 'hcareers_jobs');
  assert.deepEqual(dump.posts.map((p) => p.id), [101, 102]);
  assert.deepEqual(dump.posts[0].links, ['https://h.careers', 'https://h.careers/for-business']);
  assert.match(dump.posts[1].text, /резюме/i);
});

test('a link to one vacancy or an application is not a service', () => {
  for (const url of [
    'https://apply.workable.com/3-oaks-gaming/j/442933332A',
    'https://jobs.ashbyhq.com/openai/12345678-abcd',
    'https://career.habr.com/vacancies/1000123456',
    'https://aicodejobs.com/jobs/front-end-developer-3665568069',
  ]) assert.equal(isExcludedServiceUrl(url), true, url);
  assert.equal(isExcludedServiceUrl('https://career.habr.com/'), false);
  assert.equal(isExcludedServiceUrl('https://dou.ua/'), false);
});

test('deep career, job and blog pages are not services', () => {
  for (const url of [
    'https://artworkout.app/career/qa-engineer-manual-automation',
    'https://azurgames.com/ru/jobs/senior-ui-ux-designer',
    'https://animatedjobs.com/job/2607670-junior-animation',
    'https://blog.n8n.io/series-c',
  ]) assert.equal(isExcludedServiceUrl(url), true, url);
  assert.equal(isExcludedServiceUrl('https://jobs.dou.ua/'), false);
  assert.equal(isExcludedServiceUrl('https://h.careers/for-business'), false);
});

test('a vacancy post proposes a bot but not its company website', () => {
  const posts = [{ id: 5, text: 'Вакансия: Senior QA. Зарплата 200000. Отклик: https://company.test/career', links: ['https://company.test/career'] }];
  assert.equal(extractCandidates({ channel: 'x', description: '', posts }).length, 1);
  assert.deepEqual(extractCandidates({ channel: 'x', description: '', posts, isJobPost: () => true }), []);
  const bot = extractCandidates({
    channel: 'x', description: '', posts: [{ id: 6, text: 'Разместить вакансию: @jobs_bot', links: [] }],
    isJobPost: () => true,
  });
  assert.equal(bot[0].url, 'https://t.me/jobs_bot');
});

test('a post that links a bot by URL is mined, even with a start payload', () => {
  const byUrl = extractCandidates({
    channel: 'x', description: '', posts: [{ id: 9, text: 'Разместить вакансию: https://t.me/jobs_bot', links: ['https://t.me/jobs_bot'] }],
  });
  assert.deepEqual(byUrl.map((c) => c.url), ['https://t.me/jobs_bot']);
  const withPayload = extractCandidates({
    channel: 'x', description: '', posts: [{ id: 10, text: 'Бот: https://t.me/jobs_bot?start=ref', links: [] }],
  });
  assert.deepEqual(withPayload.map((c) => c.url), ['https://t.me/jobs_bot']);
});

test('detectServiceLanguage finds uk, en and defaults to ru', () => {
  assert.equal(detectServiceLanguage('Бот для пошуку вакансій українською'), 'uk');
  assert.equal(detectServiceLanguage('Largest Web3 Job & Talent Community'), 'en');
  assert.equal(detectServiceLanguage('Вакансии: https://jobboard.test'), 'ru');
  assert.equal(detectServiceLanguage(''), 'ru');
});

test('detectServiceLanguage strips urls and @handles before counting letters', () => {
  assert.equal(detectServiceLanguage('https://t.me/jobs_bot'), 'ru');
  assert.equal(detectServiceLanguage('@CryptoJobsListBot'), 'ru');
});

test('education and language-learning rules filter courses, apps and ukrainian, keep interview prep', () => {
  assert.equal(isEducationalExcluded('Наша платформа: Stanford AI courses'), true);
  assert.equal(isEducationalExcluded('Бот для изучения английского: @learn_english_bot'), true);
  assert.equal(isEducationalExcluded('Прокачуємо англійську: добірка корисних ресурсів'), true);
  assert.equal(isEducationalExcluded('Gezellig Nederlands leren'), true);
  assert.equal(isEducationalExcluded('Подготовка к собеседованиям: https://interview-prep.example'), false);
  assert.equal(isEducationalExcluded('Карьерное обучение и менторинг: https://career-edu.example'), false);
  assert.equal(isEducationalExcluded('Вакансии в машинном обучении: https://mljobs.example'), false);
  assert.equal(isProposableService({ text: 'Бот для пошуку вакансій', language: 'uk' }), false);
  assert.equal(isProposableService({ text: 'Job board and resume help', language: 'en' }), true);
  assert.equal(isProposableService({ text: 'Подготовка к собеседованиям', language: 'ru' }), true);
  assert.equal(isProposableService({ text: 'Курсы для QA', language: 'ru' }), false);
});

test('language-learning phrases match one space and start at a whole word', () => {
  assert.equal(isEducationalExcluded('Учить английский'), true);
  assert.equal(isEducationalExcluded('Учу английский'), true);
  assert.equal(isEducationalExcluded('Получу английский'), false);
});

test('English and other language-learning services are excluded in English, Russian and Ukrainian', () => {
  for (const text of [
    'Learn English online using our high-quality resources',
    'Learn languages with Promova — bite-sized lessons',
    'Lots of free explanations and exercises to help you perfect your English grammar',
    'Master English Pronunciation Like a Native! YouGlish',
    'Using one of our 22 bilingual dictionaries, translate your word from English to Ukrainian',
    'VOA Learning English helps you learn English with vocabulary and listening lessons',
    'Practice English speaking with a conversation partner; language exchange',
    'Learn Japanese with stories and vocabulary',
    'Business English course for IT specialists',
    'Онлайн-курсы немецкого языка',
    'Изучение испанского языка с нуля',
    'Учитесь говорить на иностранных языках',
    'Найди собеседника для языкового обмена',
  ]) assert.equal(isEducationalExcluded(text), true, text);

  for (const text of [
    'Вакансии на английском языке для международных команд',
    'Job board for English-speaking companies',
    'Доска вакансий и резюме',
    'Platform for machine learning jobs',
  ]) assert.equal(isEducationalExcluded(text), false, text);
});

test('education filter matches cyrillic academies and english plural academies', () => {
  assert.equal(isEducationalExcluded('Онлайн-академия, созданная маркетологами'), true);
  assert.equal(isEducationalExcluded('Top academies for product managers'), true);
});

test('education filter ignores the english machine learning phrase', () => {
  assert.equal(isEducationalExcluded('Platform for machine learning jobs'), false);
  assert.equal(isEducationalExcluded('machine learning'), false);
});

test('isProposableEntry checks an existing registry row by name, snippets and language', () => {
  const course = {
    name: 'course.fast.ai',
    language: 'ru',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'бесплатные курсы' }],
  };
  assert.equal(isProposableEntry(course), false);
  assert.equal(isProposableEntry({
    name: 'jobs.example',
    language: 'en',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Job board and resume help' }],
  }), true);
  assert.equal(isProposableEntry({ ...course, language: 'uk' }), false);
});

test('isProposableEntry re-checks language for stale language ru rows', () => {
  assert.equal(isProposableEntry({
    name: 'boards.example',
    language: 'ru',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Доска вакансий' }],
  }), true);
  assert.equal(isProposableEntry({
    name: 'robota.example',
    language: 'ru',
    sources: [{ channel: 'x', foundIn: 'bio', snippet: 'Пошук вакансій та роботи в Україні' }],
  }), false);
});

test('extractCandidates drops ukrainian and education candidates but keeps interview prep', () => {
  const candidates = extractCandidates({
    channel: 'x',
    description: [
      'Курсы для QA: https://courses.test',
      'Английский: @learnenglish_bot',
      'Пошук вакансій: https://robota.ua',
      'Подготовка к собеседованиям: https://interview-prep.example',
    ].join('\n'),
    posts: [],
  });
  assert.deepEqual(candidates.map((c) => c.url), ['https://interview-prep.example']);
  assert.equal(candidates[0].language, 'ru');
});

test('extractCandidates stores en for an english on-topic service', () => {
  const candidates = extractCandidates({
    channel: 'cryptojobslist',
    description: 'Largest Web3 Job & Talent Community ✨ @CryptoJobsListBot ← chat with our AI bot about jobs and your resume',
    posts: [],
  });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].url, 'https://t.me/CryptoJobsListBot');
  assert.equal(candidates[0].language, 'en');
});

test('extractCandidates drops language-learning sites from English descriptions, paths and posts', () => {
  const candidates = extractCandidates({
    channel: 'juniors',
    description: [
      'Learn English online: https://learnenglish.example',
      'Learn languages with Promova: https://promova.example',
      'Useful resources: https://example.org/learn-english',
      'Job board and resume help: https://jobs.example',
    ].join('\n'),
    posts: [{
      id: 1,
      text: 'Сервис для изучения английского: https://english.example',
      links: ['https://english.example'],
    }],
  });
  assert.deepEqual(candidates.map((c) => c.url), ['https://jobs.example']);
});
