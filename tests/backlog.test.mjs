import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The backlog is open work only: a finished item is moved to docs/DONE.md in the same
// commit that finishes it, and keeps its BL-* id. These tests make that a build failure
// instead of something the next agent has to remember.

const ROOT = new URL('../', import.meta.url);
const HEADING = /^## (BL-\d+) — /gm;

function splitItems(text) {
  const starts = [...text.matchAll(HEADING)];
  return starts.map((match, index) => {
    const from = match.index;
    const to = index + 1 < starts.length ? starts[index + 1].index : text.length;
    return { id: match[1], body: text.slice(from, to) };
  });
}

const read = (file) => readFile(new URL(file, ROOT), 'utf8');

test('BACKLOG.md lists open work only', async () => {
  const items = splitItems(await read('BACKLOG.md'));
  assert.ok(items.length > 0, 'BACKLOG.md must still list open items');
  for (const { id, body } of items) {
    assert.match(body, /\*\*Status:\*\* open\b/, `${id}: expected "**Status:** open"`);
    assert.doesNotMatch(body, /\*\*Status:\*\* done\b/, `${id}: done items belong in docs/DONE.md`);
  }
  assert.equal(new Set(items.map((item) => item.id)).size, items.length, 'duplicate BL id in BACKLOG.md');
});

test('completed items are recorded in docs/DONE.md with their id', async () => {
  const items = splitItems(await read('docs/DONE.md'));
  assert.ok(items.length > 0, 'docs/DONE.md must list completed items');
  for (const { id, body } of items) {
    assert.match(body, /\*\*Status:\*\* done\b/, `${id}: expected "**Status:** done"`);
  }
  assert.equal(new Set(items.map((item) => item.id)).size, items.length, 'duplicate BL id in docs/DONE.md');
});

test('no BL id is both open and done', async () => {
  const open = new Set(splitItems(await read('BACKLOG.md')).map((item) => item.id));
  const done = new Set(splitItems(await read('docs/DONE.md')).map((item) => item.id));
  const both = [...open].filter((id) => done.has(id));
  assert.deepEqual(both, [], `moved items must leave BACKLOG.md: ${both.join(', ')}`);
});
