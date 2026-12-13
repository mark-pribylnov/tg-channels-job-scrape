import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { buildMarkdown, parsePosts } from '../start.mjs';
import { canonicalUrl, expandPostLinks, extractJobPage, followPostLinks, selectVacancyLinks } from '../scripts/post-links.mjs';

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

test('every vacancy link in a post is selected, not just the first 20', () => {
  const links = Array.from({ length: 25 }, (_, i) => `https://hh.ru/vacancy/${i + 1}`);
  const { links: selected, skipped } = selectVacancyLinks({ text: 'Вакансии', links });
  assert.equal(selected.length, 25);
  assert.equal(skipped, 0);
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

const jobHtml = '<html><body><script type="application/ld+json">{"@type":"JobPosting","title":"Dev","description":"Body"}</script></body></html>';

function postWith(urls) {
  return { text: 'Ищем разработчика', links: urls, linkTexts: {} };
}

test('the first run downloads and the second run is served from cache', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-cache-'));
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    return { ok: true, status: 200, url, headers: new Map([['content-type', 'text/html; charset=utf-8']]), text: async () => jobHtml };
  };
  const post = postWith(['https://hh.ru/vacancy/1']);

  const first = await followPostLinks(post, { cacheDir, fetchImpl });
  assert.equal(first.fetched, 1);
  assert.equal(first.cached, 0);
  assert.equal(first.links[0].title, 'Dev');

  const second = await followPostLinks(post, { cacheDir, fetchImpl });
  assert.equal(calls, 1);
  assert.equal(second.cached, 1);
  assert.equal(second.fetched, 0);
});

test('a cached failure is reported again without a retry', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-fail-cache-'));
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    return { ok: false, status: 404, url, headers: new Map(), text: async () => '' };
  };
  const post = postWith(['https://hh.ru/vacancy/404']);
  const first = await followPostLinks(post, { cacheDir, fetchImpl });
  const second = await followPostLinks(post, { cacheDir, fetchImpl });
  assert.equal(first.failed, 1);
  assert.equal(second.failed, 1);
  assert.equal(second.links[0].reason, 'HTTP 404');
  assert.equal(calls, 1);
});

test('--links-fresh bypasses the cache', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-fresh-'));
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    return { ok: true, status: 200, url, headers: new Map([['content-type', 'text/html']]), text: async () => jobHtml };
  };
  const post = postWith(['https://hh.ru/vacancy/1']);
  await followPostLinks(post, { cacheDir, fetchImpl });
  await followPostLinks(post, { cacheDir, fetchImpl, fresh: true });
  assert.equal(calls, 2);
});

test('a failed link is reported with a reason and does not stop the others', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-fail-'));
  const fetchImpl = async (url) => {
    if (url.endsWith('/2')) return { ok: false, status: 403, url, headers: new Map(), text: async () => '' };
    return { ok: true, status: 200, url, headers: new Map([['content-type', 'text/html']]), text: async () => jobHtml };
  };
  const result = await followPostLinks(postWith(['https://hh.ru/vacancy/1', 'https://hh.ru/vacancy/2']), { cacheDir, fetchImpl });
  assert.equal(result.failed, 1);
  assert.equal(result.links[1].ok, false);
  assert.equal(result.links[1].reason, 'HTTP 403');
  assert.equal(result.links[0].ok, true);
});

test('a non-HTML response is recorded, not extracted', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-pdf-'));
  const fetchImpl = async (url) => ({ ok: true, status: 200, url, headers: new Map([['content-type', 'application/pdf']]), text: async () => 'pdf' });
  const result = await followPostLinks(postWith(['https://hh.ru/vacancy/1']), { cacheDir, fetchImpl });
  assert.equal(result.links[0].ok, false);
  assert.equal(result.links[0].reason, 'не HTML: application/pdf');
});

test('expandPostLinks attaches linked pages and a channel summary', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-expand-'));
  const fetchImpl = async (url) => ({ ok: true, status: 200, url, headers: new Map([['content-type', 'text/html']]), text: async () => jobHtml });
  const { posts, stats } = await expandPostLinks([postWith(['https://hh.ru/vacancy/1'])], { cacheDir, fetchImpl });
  assert.equal(posts[0].linked.length, 1);
  assert.deepEqual(stats, { selected: 1, fetched: 1, cached: 0, failed: 0, failures: [] });
});

test('a page that cannot be parsed fails only that link', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-parse-'));
  const badHtml = '<html><body><script type="application/ld+json">{"@type":"JobPosting","title":"Bad","description":"x &#x110000; y"}</script></body></html>';
  const fetchImpl = async (url) => ({
    ok: true,
    status: 200,
    url,
    headers: new Map([['content-type', 'text/html']]),
    text: async () => (url.endsWith('/2') ? badHtml : jobHtml),
  });
  const { posts, stats } = await expandPostLinks(
    [postWith(['https://hh.ru/vacancy/1', 'https://hh.ru/vacancy/2'])],
    { cacheDir, fetchImpl },
  );
  assert.equal(posts[0].linked.length, 2);
  assert.equal(posts[0].linked[0].ok, true);
  assert.equal(posts[0].linked[1].ok, false);
  assert.match(posts[0].linked[1].reason, /^разбор: /);
  assert.equal(stats.failed, 1);
});

test('a thrown network error is reported with a readable reason', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-net-'));
  const fetchImpl = async () => {
    const err = new TypeError('fetch failed');
    err.cause = { code: 'ENOTFOUND' };
    throw err;
  };
  const result = await followPostLinks(postWith(['https://hh.ru/vacancy/1']), { cacheDir, fetchImpl });
  assert.equal(result.links[0].ok, false);
  assert.equal(result.links[0].reason, 'Ошибка сети: сайт не найден (ENOTFOUND)');
});

test('a timeout is reported as an expired wait', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-timeout-'));
  const fetchImpl = async () => {
    const err = new Error('The operation was aborted due to timeout');
    err.name = 'TimeoutError';
    throw err;
  };
  const result = await followPostLinks(postWith(['https://hh.ru/vacancy/1']), { cacheDir, fetchImpl });
  assert.equal(result.links[0].reason, 'Ошибка сети: истекло время ожидания');
});

test('canonicalUrl sorts parameters so one page has one spelling', () => {
  assert.equal(
    canonicalUrl('https://hh.ru/vacancy/1?b=2&a=1'),
    canonicalUrl('https://hh.ru/vacancy/1?a=1&b=2'),
  );
});

test('a corrupt cache entry is treated as a miss and fetched again', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-corrupt-'));
  const canonical = 'https://hh.ru/vacancy/1';
  const file = join(cacheDir, `${createHash('sha256').update(canonical).digest('hex')}.json`);
  await writeFile(file, JSON.stringify({ ok: 'yes', text: 42 }), 'utf8');
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    return { ok: true, status: 200, url, headers: new Map([['content-type', 'text/html']]), text: async () => jobHtml };
  };
  const original = console.error;
  console.error = () => {};
  const result = await followPostLinks(postWith([canonical]), { cacheDir, fetchImpl });
  console.error = original;
  assert.equal(calls, 1);
  assert.equal(result.fetched, 1);
  assert.equal(result.links[0].ok, true);
  assert.equal(result.links[0].title, 'Dev');
});

test('all links of a large post are fetched, one after another', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'links-many-'));
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    return { ok: true, status: 200, url, headers: new Map([['content-type', 'text/html']]), text: async () => jobHtml };
  };
  const urls = Array.from({ length: 25 }, (_, i) => `https://hh.ru/vacancy/${i + 1}`);
  const { posts, stats } = await expandPostLinks([postWith(urls)], { cacheDir, fetchImpl });
  assert.equal(posts[0].linked.length, 25);
  assert.equal(calls, 25);
  assert.equal(stats.selected, 25);
});

test('buildMarkdown adds the section only when links is on', () => {
  const post = {
    id: 1,
    iso: '2026-12-13T00:00:00.000Z',
    url: 'https://t.me/hcareers_jobs/1',
    views: '',
    reactions: [],
    media: [],
    links: ['https://h.careers/job/1'],
    hints: { title: '', company: '', salary: '', location: '' },
    contacts: { phones: [], emails: [], mentions: [] },
    text: 'Подборка вакансий',
    linked: [
      { url: 'https://h.careers/job/1', finalUrl: 'https://h.careers/job/1', ok: true, status: 'ok', title: 'Dev', company: 'Acme', location: 'Москва', text: 'Текст вакансии', truncated: false },
      { url: 'https://h.careers/job/2', ok: false, status: 'HTTP 403', reason: 'HTTP 403' },
    ],
  };
  const payload = { channel: 'hcareers_jobs', title: '', posts: [post], mode: 'последние 1' };
  const plain = buildMarkdown(payload);
  assert.doesNotMatch(plain, /Ссылки-вакансии/);

  const withLinks = buildMarkdown({ ...payload, links: true });
  assert.match(withLinks, /\*\*Ссылки-вакансии:\*\*/);
  assert.match(withLinks, /\*\*Ссылка 1: Dev\*\*/);
  assert.match(withLinks, /- компания: Acme/);
  assert.match(withLinks, /Текст вакансии/);
  assert.match(withLinks, /\*\*Ссылка 2:\*\* не скачана — HTTP 403/);
});
