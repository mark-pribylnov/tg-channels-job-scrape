import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parsePosts } from '../start.mjs';
import { canonicalUrl, extractJobPage, selectVacancyLinks } from '../scripts/post-links.mjs';

const preview = () => readFile(new URL('./fixtures/hcareers_jobs.html', import.meta.url), 'utf8');

test('parsePosts keeps the anchor text next to every link', async () => {
  const posts = parsePosts(await preview());
  assert.deepEqual(posts.map((p) => p.id), [2761, 2762]);
  const job = posts[0].links.find((url) => url.includes('/job/3eb1b688'));
  assert.match(posts[0].linkTexts[job], /Middle QA Engineer/);
});

test('the @hcareers_jobs digest selects only concrete vacancy links', async () => {
  const posts = parsePosts(await preview());
  const { links } = selectVacancyLinks(posts[0]);
  assert.equal(links.length, 4);
  assert.equal(links.every((link) => /h\.careers\/job\//.test(link.canonical)), true);
  assert.equal(links.some((link) => /\/search|\/jobs/.test(link.canonical)), false);
});

test('canonicalUrl drops the fragment and tracking parameters', () => {
  assert.equal(
    canonicalUrl('https://hh.ru/vacancy/123?query=junior&amp;hhtmFrom=list#top'),
    'https://hh.ru/vacancy/123',
  );
});

test('shorteners, social profiles, t.me and board indexes are skipped', () => {
  const post = {
    text: 'Подборка вакансий',
    links: [
      'https://t.me/workvc/1',
      'https://clck.ru/3XFKmo',
      'https://vk.com/somechannel',
      'https://h.careers/jobs',
      'https://hh.ru/search/vacancy?text=qa',
      'https://hh.ru/vacancy/42?utm_source=tg',
    ],
  };
  const { links, skipped } = selectVacancyLinks(post);
  assert.deepEqual(links.map((link) => link.canonical), ['https://hh.ru/vacancy/42']);
  assert.equal(skipped, 5);
});

test('an unknown host is selected only with a job signal score of 3 or more', () => {
  const jobPost = {
    text: 'Ищем backend-разработчика, отклик по ссылке.',
    links: ['https://acme.example/careers/backend'],
    linkTexts: { 'https://acme.example/careers/backend': 'Откликнуться' },
  };
  assert.equal(selectVacancyLinks(jobPost).links.length, 1);

  const newsPost = {
    text: 'Новости компании за неделю.',
    links: ['https://acme.example/blog/hello'],
    linkTexts: { 'https://acme.example/blog/hello': 'Читать' },
  };
  assert.equal(selectVacancyLinks(newsPost).links.length, 0);
});

test('a post is capped at 20 followed links', () => {
  const links = Array.from({ length: 25 }, (_, i) => `https://hh.ru/vacancy/${i + 1}`);
  const { links: selected, skipped } = selectVacancyLinks({ text: 'Вакансии', links });
  assert.equal(selected.length, 20);
  assert.equal(skipped, 5);
});

test('a JobPosting JSON-LD page yields title, company and description without the site chrome', async () => {
  const html = await readFile(new URL('./fixtures/hcareers-job.html', import.meta.url), 'utf8');
  const page = extractJobPage(html);
  assert.equal(page.title, 'Старший менеджер продукта (WMS)');
  assert.equal(page.company, 'Lamoda');
  assert.equal(page.location, 'г. Москва');
  assert.match(page.text, /Чем предстоит заниматься/);
  assert.doesNotMatch(page.text, /Меню Войти|Подвал сайта/);
  assert.equal(page.truncated, false);
});

test('hh.ru JSON-LD is read too', async () => {
  const html = await readFile(new URL('./fixtures/hh-vacancy.html', import.meta.url), 'utf8');
  const page = extractJobPage(html);
  assert.equal(page.title, 'Стажер-разработчик бизнес-приложений');
  assert.equal(page.company, 'Bellerage');
  assert.match(page.text, /1С — это платформа/);
});

test('without JSON-LD the main/article text wins over nav and footer', () => {
  const html = '<html><head><title>Dev</title></head><body><nav>Меню</nav><header>Шапка</header><main><p>Требования: Python</p></main><footer>Подвал</footer></body></html>';
  const page = extractJobPage(html);
  assert.equal(page.text, 'Требования: Python');
  assert.equal(page.title, 'Dev');
});

test('malformed JSON-LD falls back to the page text', () => {
  const html = '<html><body><script type="application/ld+json">{oops</script><main>Текст вакансии</main></body></html>';
  assert.equal(extractJobPage(html).text, 'Текст вакансии');
});

test('a description longer than the cap is cut once with a marker', () => {
  const description = 'а'.repeat(30000);
  const html = `<html><body><script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', title: 'X', description })}</script></body></html>`;
  const page = extractJobPage(html);
  assert.equal(page.truncated, true);
  assert.equal(page.text.startsWith('а'.repeat(100)), true);
  assert.match(page.text, /\[…обрезано: показаны первые 20000 символов\]$/);
});
