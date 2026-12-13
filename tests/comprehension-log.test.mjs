import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

// BL-9: the skill and its log are a small, explicit contract.
// The skill must stay short, fire only on an explicit misunderstanding, and the
// log must stay a table that parses.

const ROOT = new URL('../', import.meta.url);
const SKILL = '.opencode/skills/explain-plainly/SKILL.md';
const LOG = 'docs/comprehension-log.md';
const MAX_SKILL_LINES = 60;

// Every wording the user uses when they did not understand something.
const TRIGGERS = ['не понял', 'не понимаю', 'что это', 'это что значит', 'переведи', 'what is'];

const COLUMNS = [
  'date',
  'the phrase that failed',
  'where it appeared',
  'what it actually meant',
  'plain Russian',
  'plain English',
  'what to say next time',
];

async function read(rel) {
  return readFile(new URL(rel, ROOT), 'utf8');
}

function splitRows(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('|') && line.endsWith('|'));
}

function cells(row) {
  return row.slice(1, -1).split('|').map((cell) => cell.trim());
}

test('explain-plainly skill is short and fires only on an explicit misunderstanding', async () => {
  assert.ok(existsSync(new URL(SKILL, ROOT)), `${SKILL} must exist`);
  const text = await read(SKILL);
  const lines = text.split(/\r?\n/);
  assert.ok(
    lines.length <= MAX_SKILL_LINES,
    `${SKILL} must stay at ${MAX_SKILL_LINES} lines or fewer, got ${lines.length}`,
  );

  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(frontmatter, `${SKILL} must start with YAML frontmatter`);
  const descriptionLine = frontmatter[1]
    .split(/\r?\n/)
    .find((line) => line.startsWith('description:'));
  assert.ok(descriptionLine, `${SKILL} frontmatter must have a description`);
  const description = descriptionLine.slice('description:'.length).trim();

  for (const trigger of TRIGGERS) {
    assert.ok(
      description.includes(trigger),
      `description must name the explicit trigger «${trigger}»`,
    );
  }
  assert.match(
    description,
    /only|do not use/i,
    'description must say it fires only on an explicit signal, not on every technical term',
  );
});

test('AGENTS.md points at the skill', async () => {
  const agents = await read('AGENTS.md');
  assert.match(
    agents,
    /explain-plainly/,
    'AGENTS.md must tell the agent to use the explain-plainly skill on explicit misunderstanding',
  );
});

test('comprehension log is one dated row per event', async () => {
  assert.ok(existsSync(new URL(LOG, ROOT)), `${LOG} must exist`);
  const rows = splitRows(await read(LOG));
  assert.ok(rows.length >= 3, 'the log needs a header, a separator and at least one event');

  assert.deepEqual(cells(rows[0]), COLUMNS, 'the log header must keep the agreed columns');
  assert.ok(
    cells(rows[1]).every((cell) => /^:?-{3,}:?$/.test(cell)),
    'the second row must be the markdown table separator',
  );

  const events = rows.slice(2);
  for (const row of events) {
    const event = cells(row);
    assert.equal(event.length, COLUMNS.length, `a log row must have 7 cells: ${row}`);
    assert.match(event[0], /^\d{4}-\d{2}-\d{2}$/, `the first cell must be an ISO date: ${row}`);
  }
});

test('comprehension log is seeded with the invented-name event', async () => {
  const events = splitRows(await read(LOG)).slice(2).map(cells);
  const seed = events.find((event) => event[1] === '`придуманное имя файла`');
  assert.ok(seed, 'the 2026-12-13 invented-name event must be the seed entry');
  assert.equal(seed[0], '2026-12-13');
  assert.match(seed[6], /invites-not-read-yet\.json/);
  assert.match(seed[6], /metaphor/i);
});

test('comprehension log rows carry no secrets, invite tokens or phone numbers', async () => {
  const events = splitRows(await read(LOG)).slice(2);
  for (const row of events) {
    assert.doesNotMatch(row, /t\.me\/\+|telegram\.me\/\+|joinchat\//i, `invite token in: ${row}`);
    assert.doesNotMatch(row, /\+\d[\d\s()-]{8,}\d/, `phone number in: ${row}`);
  }
});
