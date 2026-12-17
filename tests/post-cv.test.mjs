import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// POST-CV-HERE.md is a hand-written directory of places where a candidate can publish a
// resume. This test reads the file as text: it pins the structure the reader is promised
// (sections, eight labelled lines, a check date) and cannot check whether a place is alive,
// cheap or moderated — that is the manual job recorded in the `Проверено` date.

const ROOT = new URL('../', import.meta.url);
const CHECKED_SECTIONS = ['Каналы', 'Чаты', 'Боты', 'Платформы', 'Сервисы'];
const FIELDS = ['Ссылка', 'Как попасть', 'Цена', 'Модерация', 'Кому', 'Аудитория', 'Язык и регион', 'Проверено'];
const read = (file) => readFile(new URL(file, ROOT), 'utf8');

function sections(text) {
  const parts = text.split(/^## /m);
  const map = new Map();
  for (const part of parts.slice(1)) {
    const [heading, ...rest] = part.split('\n');
    map.set(heading.trim(), rest.join('\n'));
  }
  return map;
}

function entries(sectionText) {
  return sectionText.split(/^### /m).slice(1).map((chunk) => {
    const [heading, ...rest] = chunk.split('\n');
    return { heading: heading.trim(), body: rest.join('\n') };
  });
}

test('every checked resume place states the eight required lines and a date', async () => {
  const doc = sections(await read('POST-CV-HERE.md'));
  let count = 0;
  for (const name of CHECKED_SECTIONS) {
    assert.ok(doc.has(name), `missing section: ${name}`);
    for (const entry of entries(doc.get(name))) {
      count += 1;
      for (const field of FIELDS) {
        assert.match(entry.body, new RegExp(`\\*\\*${field}:\\*\\*`), `${entry.heading}: missing ${field}`);
      }
      assert.match(entry.body, /\*\*Проверено:\*\* \d{4}-\d{2}-\d{2}/, `${entry.heading}: missing check date`);
    }
  }
  assert.ok(count >= 8, `expected at least 8 checked places, found ${count}`);
});

test('paused places state when and why they closed', async () => {
  const doc = sections(await read('POST-CV-HERE.md'));
  assert.ok(doc.has('Приостановленные'), 'missing section: Приостановленные');
  for (const entry of entries(doc.get('Приостановленные'))) {
    assert.match(entry.body, /\*\*Закрыто:\*\* \d{4}-\d{2}-\d{2}/, `${entry.heading}: missing closure date`);
    assert.match(entry.body, /\*\*Причина:\*\*/, `${entry.heading}: missing reason`);
  }
});

test('candidates are visibly unverified', async () => {
  const doc = sections(await read('POST-CV-HERE.md'));
  assert.ok(doc.has('Кандидаты'), 'missing section: Кандидаты');
  const guide = doc.get('Как читать список');
  assert.match(guide, /содержит слова\s+«не проверено»/, 'the guide must describe the candidate format the bullets actually use');
  const bullets = doc.get('Кандидаты').split('\n').filter((line) => line.startsWith('- '));
  assert.ok(bullets.length > 0, 'Кандидаты must list at least one place');
  for (const bullet of bullets) {
    assert.match(bullet, /не проверено/, `candidate is not labelled unverified: ${bullet}`);
    assert.match(bullet, /\d{4}-\d{2}-\d{2}/, `candidate has no attempt date: ${bullet}`);
  }
});

test('the directory stays separate from channels.json and is linked from README', async () => {
  const text = await read('POST-CV-HERE.md');
  const doc = sections(text);
  const intro = text.split(/^## /m)[0];
  const separate = /не добавляются в `channels\.json`/;
  assert.match(intro, separate, 'intro must say these places do not go into channels.json');
  assert.ok(doc.has('Пополнение'), 'missing section: Пополнение');
  assert.match(doc.get('Пополнение'), separate, 'Пополнение must repeat that these places do not go into channels.json');
  const readme = (await read('README-2.md')) + (await read('README.md'));
  assert.match(readme, /POST-CV-HERE\.md/);
  assert.match(readme, /отдельный список/, 'README needs its own pointer sentence, not only the file table row');
});
