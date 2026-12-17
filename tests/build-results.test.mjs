import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import {
  parseChannelMarkdown,
  sortRecords,
  buildRecord,
  formatDate,
  toXlsx,
} from '../scripts/build-results.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../scripts/build-results.mjs', import.meta.url));

const card = ({ id, date, url, title, text }) =>
  [
    `## 1. ${date} | #${id}`,
    `- url: ${url}`,
    `- подсказка.должность: ${title}`,
    '- подсказка.зарплата: не указана',
    '- подсказка.локация: не указана',
    '',
    '**Текст (дословно):**',
    '~~~~text',
    text,
    '~~~~',
  ].join('\n');

const SAMPLE = [
  '# t.me/test — Test',
  '',
  '---',
  card({
    id: 1,
    date: '2026-12-10 07:03 UTC',
    url: 'https://t.me/test/1',
    title: 'Frontend-разработчик',
    text: 'Frontend-разработчик\nУдалённо\nЗарплата: от 100 000 ₽\nИщем в команду, отклик: @hr',
  }),
  '',
  '---',
  card({
    id: 2,
    date: '2026-12-15 10:00 UTC',
    url: 'https://t.me/test/2',
    title: 'Senior Python-разработчик',
    text: 'Senior Python-разработчик\nМосква, гибрид\nЗарплата: от 250 000 ₽\nСтек: Python, Django\nОпыт от 3 лет\nТребования: ...\nПрисылайте резюме на hr@acme.ru',
  }),
  '',
  '---',
  card({
    id: 3,
    date: '2026-12-14 10:00 UTC',
    url: 'https://t.me/test/3',
    title: 'Middle Python-разработчик',
    text: 'Middle Python-разработчик\nУдалённо\nЗарплата: от 200 000 ₽\nИщем в команду, отклик: @hr',
  }),
  '',
  '---',
  card({
    id: 4,
    date: '2026-12-13 10:00 UTC',
    url: 'https://t.me/test/4',
    title: 'QA Engineer',
    text: '#CV #resume #opentowork\nВсем привет! Ищу позицию QA Engineer.\nУдалённо\nЗарплата: 150 000 ₽',
  }),
  '',
  '---',
  card({
    id: 5,
    date: '2026-12-12 10:00 UTC',
    url: 'https://t.me/test/5',
    title: 'Заметка',
    text: 'Новости рынка труда: зарплаты выросли',
  }),
  '',
].join('\n');

const runCli = (args) =>
  execFileSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', cwd: ROOT });

// Minimal zip reader for the 0_RESULTS.xlsx checks: local file headers only,
// which is what the project's xlsx writer emits.
function unzipEntries(buffer) {
  const entries = new Map();
  let offset = 0;
  while (offset + 30 <= buffer.length && buffer.readUInt32LE(offset) === 0x04034b50) {
    const method = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const size = buffer.readUInt32LE(offset + 22);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const name = buffer.slice(offset + 30, offset + 30 + nameLength).toString('utf8');
    const dataStart = offset + 30 + nameLength + extraLength;
    const raw = buffer.slice(dataStart, dataStart + compressedSize);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    assert.equal(data.length, size, `zip entry size mismatch: ${name}`);
    entries.set(name, data);
    offset = dataStart + compressedSize;
  }
  assert.equal(buffer.readUInt32LE(offset), 0x02014b50, 'zip central directory is missing');
  return entries;
}

test('cards are parsed from markdown, grade/format/date fields filled', () => {
  const cards = parseChannelMarkdown(SAMPLE, 'test');
  assert.equal(cards.length, 5);
  assert.equal(cards[1].url, 'https://t.me/test/2');
  const { resume, job, record } = buildRecord(cards[1]);
  assert.equal(resume, false);
  assert.equal(job, true);
  assert.equal(record.role, 'backend');
  assert.equal(record.grade, 'senior');
  assert.equal(record.experience, 'от 3 лет');
  assert.equal(record.location, 'Москва, гибрид');
  assert.equal(record.date, '15.12.2026');
  assert.deepEqual(record.stack, ['Python', 'Django']);
  assert.equal(record.salary, 'от 250 000 ₽');
  assert.equal(record.salary_from, 250000);
});

test('resume is marked and not a job result', () => {
  const cards = parseChannelMarkdown(SAMPLE, 'test');
  const built = buildRecord(cards[3]);
  assert.equal(built.resume, true);
  assert.equal(built.record, null);
  assert.equal(formatDate('2026-12-01T00:00:00.000Z'), '01.12.2026');
});

test('sorting: backend before frontend, newest first inside a role', () => {
  const cards = parseChannelMarkdown(SAMPLE, 'test');
  const records = cards.map(buildRecord).filter((b) => b.record).map((b) => b.record);
  const sorted = sortRecords(records);
  assert.deepEqual(sorted.map((r) => r.title), [
    'Senior Python-разработчик',
    'Middle Python-разработчик',
    'Frontend-разработчик',
  ]);
});

test('CLI writes 0_RESULTS.json, 0_RESULTS.csv and 0_RESULTS.md and prints progress', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'results-'));
  await writeFile(join(dir, 'test.md'), SAMPLE, 'utf8');
  const out = runCli([dir]);
  assert.match(out, /читаю посты/);
  assert.match(out, /отбираю вакансии/);
  assert.match(out, /создаю таблицу для Google Sheets \(0_RESULTS\.csv\)/);
  assert.match(out, /создаю таблицу 0_RESULTS\.xlsx/);
  assert.match(out, /создаю таблицу 0_RESULTS\.md/);
  const json = JSON.parse(await readFile(join(dir, '0_RESULTS.json'), 'utf8'));
  assert.equal(json.summary.posts, 5);
  assert.equal(json.summary.vacancies, 3);
  assert.equal(json.summary.resumes, 1);
  assert.equal(json.summary.other, 1);
  assert.equal(json.results.length, 3);
  assert.equal(json.results[0].title, 'Senior Python-разработчик');
  const csv = await readFile(join(dir, '0_RESULTS.csv'), 'utf8');
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv.slice(1), /^Локация,Роль,Грейд,Опыт,Зарплата,Стек,Ссылка,Дата/);
  assert.match(csv, /Бэкенд,senior,от 3 лет/);
  assert.match(csv, /Фронтенд \/ Frontend/);
  const md = await readFile(join(dir, '0_RESULTS.md'), 'utf8');
  assert.match(
    md,
    /\| Локация \| Роль \| Грейд \| Опыт \| Зарплата \| Стек \| Ссылка \| Дата \|/,
  );
  assert.ok(!md.includes('Текст ссылки'), 'the duplicate link-text column is gone');
  assert.ok(!csv.slice(1).split('\r\n')[0].includes('Текст ссылки'), 'csv header has no link-text column');
  assert.match(md, /\[Senior Python-разработчик\]\(https:\/\/t\.me\/test\/2\)/);
  assert.deepEqual(json.excluded.not_vacancies.map((r) => r.link), ['https://t.me/test/5']);
  assert.deepEqual(json.excluded.resumes.map((r) => r.link), ['https://t.me/test/4']);
  assert.equal(json.excluded.resumes[0].channel, 'test');
  assert.equal(json.excluded.resumes[0].date, '13.12.2026');
  assert.equal(json.excluded.resumes[0].role_label.length > 0, true);
  assert.equal(json.excluded.resumes[0].kind, 'резюме');
  assert.equal(json.excluded.not_vacancies[0].kind, 'новость');
  assert.equal('kind' in json.results[0], false, 'vacancy records have no kind field');
  const notVacHead = '## Не вакансии: реклама, новости и т.д. (1)';
  const resumeHead = '## Резюме (1)';
  const firstVacancyRow = md.indexOf('| [Senior Python-разработчик]');
  assert.ok(firstVacancyRow > -1);
  assert.ok(md.indexOf(notVacHead) > firstVacancyRow, 'not-vacancy section goes below vacancies');
  assert.ok(md.indexOf(resumeHead) > md.indexOf(notVacHead), 'resume section goes below not-vacancies');
  assert.match(md.slice(md.indexOf(notVacHead)), /\(https:\/\/t\.me\/test\/5\)/);
  assert.match(md.slice(md.indexOf(resumeHead)), /\(https:\/\/t\.me\/test\/4\)/);
  const resumeRow = md.split('\n').find((line) => line.includes('https://t.me/test/4'));
  assert.equal(resumeRow.split('|').length - 2, 9, 'excluded row has 9 columns (Вид first)');
  const excludedHead = '| Вид | Локация | Роль | Грейд | Опыт | Зарплата | Стек | Ссылка | Дата |';
  assert.ok(md.slice(md.indexOf(notVacHead)).includes(excludedHead), 'excluded tables start with Вид');
  assert.match(resumeRow, /\| резюме \|/);
  const notVacRow = md.split('\n').find((line) => line.includes('https://t.me/test/5'));
  assert.match(notVacRow, /\| новость \|/);
  const csvNotVac = 'Не вакансии: реклама, новости и т.д. (1)';
  const csvResume = 'Резюме (1)';
  assert.ok(csv.indexOf('Senior Python-разработчик') < csv.indexOf(csvNotVac));
  assert.ok(csv.indexOf(csvNotVac) < csv.indexOf(csvResume));
  const csvNotVacSection = csv.slice(csv.indexOf(csvNotVac), csv.indexOf(csvResume));
  const csvResumeSection = csv.slice(csv.indexOf(csvResume));
  assert.ok(csvNotVacSection.includes('https://t.me/test/5'));
  assert.ok(csvNotVacSection.includes('Вид,Локация,Роль,Грейд,Опыт,Зарплата,Стек,Ссылка,Дата'));
  assert.ok(csvNotVacSection.includes('новость,'));
  assert.ok(csvResumeSection.includes('https://t.me/test/4'));
  assert.ok(csvResumeSection.includes('резюме,'));
  const listing = (await readdir(dir)).sort();
  const tables = listing.filter((name) => name.startsWith('0_RESULTS')).map((name) => name);
  assert.deepEqual(tables, [
    '0_RESULTS.csv',
    '0_RESULTS.json',
    '0_RESULTS.log',
    '0_RESULTS.md',
    '0_RESULTS.xlsx',
  ]);
  assert.ok(
    listing.indexOf('0_RESULTS.md') < listing.indexOf('test.md'),
    'RESULTS files must sort above the channel dumps',
  );
  const log = await readFile(join(dir, '0_RESULTS.log'), 'utf8');
  assert.match(log, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} Папка: /m);
  assert.match(log, /читаю посты…/);
  assert.match(log, /готово: 3 строк → /);
  await rm(dir, { recursive: true, force: true });
});

test('filters narrow the selection: role, format, text, days', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'results-'));
  await writeFile(join(dir, 'test.md'), SAMPLE, 'utf8');
  runCli([dir, '--role', 'backend', '--format', 'удалёнка', '--text', 'python']);
  let json = JSON.parse(await readFile(join(dir, '0_RESULTS.json'), 'utf8'));
  assert.deepEqual(json.results.map((r) => r.title), ['Middle Python-разработчик']);
  assert.equal(json.excluded.not_vacancies.length, 1, 'filters do not hide excluded posts');
  assert.equal(json.excluded.resumes.length, 1);
  const filteredMd = await readFile(join(dir, '0_RESULTS.md'), 'utf8');
  assert.match(filteredMd, /## Не вакансии: реклама, новости и т\.д\. \(1\)/);
  assert.match(filteredMd, /## Резюме \(1\)/);
  runCli([dir, '--days', '3']);
  json = JSON.parse(await readFile(join(dir, '0_RESULTS.json'), 'utf8'));
  assert.deepEqual(json.results.map((r) => r.title), [
    'Senior Python-разработчик',
    'Middle Python-разработчик',
  ]);
  assert.equal(json.excluded.not_vacancies.length, 1);
  assert.equal(json.excluded.resumes.length, 1);
  await rm(dir, { recursive: true, force: true });
});

test('experience "не важен" is quoted in tables and plain in JSON', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'results-'));
  const md = [
    '# t.me/test — Test',
    '',
    '---',
    card({
      id: 9,
      date: '2026-12-15 10:00 UTC',
      url: 'https://t.me/test/9',
      title: 'Junior Python-разработчик',
      text: 'Junior Python-разработчик\nУдалённо\nОпыт не важен\nЗарплата: от 80 000 ₽\nИщем в команду, отклик: @hr',
    }),
    '',
  ].join('\n');
  await writeFile(join(dir, 'test.md'), md, 'utf8');
  runCli([dir]);
  const json = JSON.parse(await readFile(join(dir, '0_RESULTS.json'), 'utf8'));
  assert.equal(json.results[0].experience, 'не важен');
  const csv = await readFile(join(dir, '0_RESULTS.csv'), 'utf8');
  assert.ok(csv.includes('"""не важен"""'), csv);
  const mdOut = await readFile(join(dir, '0_RESULTS.md'), 'utf8');
  assert.match(mdOut, /"не важен"/);
  await rm(dir, { recursive: true, force: true });
});

test('digest posts with several external links add a row per link with link text', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'results-'));
  const md = [
    '# t.me/test — Test',
    '',
    '---',
    card({
      id: 11,
      date: '2026-12-15 10:00 UTC',
      url: 'https://t.me/test/11',
      title: 'Вакансии недели',
      text: [
        'Вакансии недели',
        'Frontend-разработчик — Acme: https://acme.ru/jobs/frontend',
        'Backend-разработчик — Beta: https://beta.ru/jobs/backend',
        'Отклик: @jobs',
      ].join('\n'),
    }),
    '',
  ].join('\n');
  await writeFile(join(dir, 'test.md'), md, 'utf8');
  runCli([dir]);
  const json = JSON.parse(await readFile(join(dir, '0_RESULTS.json'), 'utf8'));
  const digest = json.results.filter((r) => r.link.includes('acme.ru') || r.link.includes('beta.ru'));
  assert.deepEqual(digest.map((r) => r.link), [
    'https://beta.ru/jobs/backend',
    'https://acme.ru/jobs/frontend',
  ]);
  assert.deepEqual(digest.map((r) => r.link_text), [
    'Backend-разработчик — Beta',
    'Frontend-разработчик — Acme',
  ]);
  await rm(dir, { recursive: true, force: true });
});

test('missing folder and unknown option fail with a Russian message', async () => {
  assert.throws(
    () => runCli(['no-such-folder-xyz']),
    (err) => (err.status === 1 && /Папка не найдена/.test(String(err.stderr))),
  );
  const dir = await mkdtemp(join(tmpdir(), 'results-'));
  assert.throws(
    () => runCli([dir, '--unknown']),
    (err) => (err.status === 1 && /Неизвестный параметр/.test(String(err.stderr))),
  );
  await rm(dir, { recursive: true, force: true });
});

test('--help and README document the results script and its columns', async () => {
  const help = runCli(['--help']);
  for (const token of [
    '--role',
    '--grade',
    '--format',
    '--city',
    '--text',
    '--days',
    '--out',
    '0_RESULTS.json',
    '0_RESULTS.csv',
    '0_RESULTS.xlsx',
    '0_RESULTS.md',
    '0_RESULTS.log',
    'Не вакансии',
    'Резюме',
    'Вид',
    'реклама',
  ]) {
    assert.ok(help.includes(token), `help is missing ${token}`);
  }
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /### Вакансии в таблицу: 0_RESULTS\.json/);
  for (const token of [
    'node scripts/build-results.mjs',
    '0_RESULTS.json',
    '0_RESULTS.csv',
    '0_RESULTS.xlsx',
    '0_RESULTS.md',
    'Локация',
    'Ссылка',
    'Дата',
    'Вид',
    'резюме',
    'не важен',
    'фильтр',
    'Фронтенд / Frontend',
    'XLSX_WIDTHS',
    'XLSX_SECTION_FONT_SIZE',
  ]) {
    assert.ok(readme.includes(token), `README is missing ${token}`);
  }
});

test('0_RESULTS.xlsx is a filterable table for Google Sheets', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'results-'));
  await writeFile(join(dir, 'test.md'), SAMPLE, 'utf8');
  runCli([dir]);
  const entries = unzipEntries(await readFile(join(dir, '0_RESULTS.xlsx')));
  for (const name of [
    '[Content_Types].xml',
    '_rels/.rels',
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/styles.xml',
    'xl/worksheets/sheet1.xml',
    'xl/worksheets/_rels/sheet1.xml.rels',
    'xl/tables/table1.xml',
    'xl/tables/table2.xml',
    'xl/tables/table3.xml',
  ]) {
    assert.ok(entries.has(name), `xlsx is missing ${name}`);
  }
  const sheet = entries.get('xl/worksheets/sheet1.xml').toString('utf8');
  // Header row with all 8 columns, frozen so it stays visible while scrolling.
  for (const column of ['Локация', 'Роль', 'Грейд', 'Опыт', 'Зарплата', 'Стек', 'Ссылка', 'Дата']) {
    assert.ok(sheet.includes(`>${column}<`), `xlsx header is missing ${column}`);
  }
  assert.match(sheet, /<pane[^>]*ySplit="1"[^>]*state="frozen"/);
  assert.ok(!sheet.includes('Текст ссылки'), 'xlsx has no duplicate link-text column');
  assert.ok(sheet.includes('Python, Django'));
  assert.ok(sheet.includes('Фронтенд / Frontend'));
  assert.ok(sheet.includes('Удалённо'));

  // Each table has its own filters: vacancies A1:H4, not-vacancies A7:I8, resumes A11:I12.
  assert.match(sheet, /<tableParts count="3"><tablePart r:id="rId1"\/><tablePart r:id="rId2"\/><tablePart r:id="rId3"\/><\/tableParts>/);
  const table1 = entries.get('xl/tables/table1.xml').toString('utf8');
  const table2 = entries.get('xl/tables/table2.xml').toString('utf8');
  const table3 = entries.get('xl/tables/table3.xml').toString('utf8');
  assert.match(table1, /name="Vacancies"[^>]*ref="A1:H4"[^>]*><autoFilter ref="A1:H4"\/>/);
  assert.match(table2, /name="NotVacancies"[^>]*ref="A7:I8"[^>]*><autoFilter ref="A7:I8"\/>/);
  assert.match(table3, /name="Resumes"[^>]*ref="A11:I12"[^>]*><autoFilter ref="A11:I12"\/>/);
  assert.match(table2, /<tableColumn id="1" name="Вид"\/>/);
  assert.match(table2, /<tableColumn id="9" name="Дата"\/>/);
  const rels = entries.get('xl/worksheets/_rels/sheet1.xml.rels').toString('utf8');
  for (const target of ['../tables/table1.xml', '../tables/table2.xml', '../tables/table3.xml']) {
    assert.ok(rels.includes(`Target="${target}"`), `worksheet rels are missing ${target}`);
  }

  // Excluded section headings are bold 14pt with a taller row; headers are bold.
  const styles = entries.get('xl/styles.xml').toString('utf8');
  assert.match(styles, /<fonts count="3">[\s\S]*<font><b\/><sz val="14"\/>/);
  assert.match(sheet, /<row r="6" ht="22" customHeight="1"><c r="A6" t="inlineStr" s="2">/);
  assert.match(sheet, /<row r="10" ht="22" customHeight="1"><c r="A10" t="inlineStr" s="2">/);
  assert.match(sheet, /<c r="A7" t="inlineStr" s="1">/);
  assert.match(sheet, /<c r="A11" t="inlineStr" s="1">/);

  // Excluded posts stay below the vacancies, inside their own tables.
  const notVacancies = sheet.indexOf('Не вакансии: реклама, новости и т.д. (1)');
  const resumes = sheet.indexOf('Резюме (1)');
  assert.ok(notVacancies > sheet.indexOf('Python, Django'));
  assert.ok(resumes > notVacancies);
  assert.ok(sheet.indexOf('https://t.me/test/4') > resumes);
  assert.ok(sheet.slice(notVacancies).includes('>Вид<'), 'xlsx excluded sections have a Вид column');
  assert.ok(sheet.slice(notVacancies).includes('>новость<'));
  assert.ok(sheet.slice(resumes).includes('>резюме<'));
  // XML-sensitive characters are escaped, not injected raw.
  const workbook = entries.get('xl/workbook.xml').toString('utf8');
  assert.match(workbook, /<sheet [^>]*name="[^"]+"/);
  const contentTypes = entries.get('[Content_Types].xml').toString('utf8');
  assert.match(contentTypes, /PartName="\/xl\/tables\/table1\.xml"[^>]*spreadsheetml\.table\+xml/);
  await rm(dir, { recursive: true, force: true });
});

test('xlsx escaping keeps &, < and > inside cell text', () => {
  const sheet = unzipEntries(
    toXlsx([
      {
        location: 'Москва <центр> & склад',
        role_label: 'Бэкенд',
        grade: 'senior',
        experience: '—',
        salary: 'не указана',
        stack: ['C++ & Rust'],
        link: 'https://t.me/test/21?a=1&b=<2>',
        date: '15.12.2026',
      },
    ]),
  )
    .get('xl/worksheets/sheet1.xml')
    .toString('utf8');
  assert.ok(sheet.includes('Москва &lt;центр&gt; &amp; склад'));
  assert.ok(sheet.includes('https://t.me/test/21?a=1&amp;b=&lt;2&gt;'));
  assert.doesNotMatch(sheet, /<t[^>]*>[^<]*<центр/);
});
