import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTitle, TYPES, ISSUE_REQUIRED_TYPES } from '../scripts/check-pr.mjs';

test('the type list and the issue-required list match the workflow', () => {
  assert.deepEqual(TYPES, [
    'feat', 'fix', 'docs', 'test', 'chore', 'refactor', 'perf', 'build', 'ci', 'style',
    'revert', 'data',
  ]);
  assert.deepEqual(ISSUE_REQUIRED_TYPES, ['feat', 'fix', 'data', 'refactor', 'perf']);
});

test('accepts an issue-linked title', () => {
  const r = parseTitle('feat(#7): send /start through the existing session');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.type, 'feat');
  assert.equal(r.issue, 7);
  assert.equal(r.breaking, false);
  assert.equal(r.summary, 'send /start through the existing session');
});

test('accepts a breaking marker', () => {
  const r = parseTitle('fix(#12)!: treat a Contact page as unverified');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.breaking, true);
});

test('accepts a no-issue docs or chore title', () => {
  for (const title of ['docs: fix the typo in the README', 'chore: update .gitignore']) {
    const r = parseTitle(title);
    assert.equal(r.ok, true, `${title}: ${JSON.stringify(r.errors)}`);
    assert.equal(r.issue, null);
  }
});

test('accepts an optional-issue type with an issue scope', () => {
  const r = parseTitle('docs(#18): explain the services directory');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.type, 'docs');
  assert.equal(r.issue, 18);
});

test('rejects malformed titles with a clear reason', () => {
  const cases = [
    ['feat: missing issue', 'issue is required'],
    ['feature(#7): unknown type', 'unknown type'],
    ['feat(#7): Add uppercase', 'lowercase'],
    ['feat(#7): ends with period.', 'period'],
    ['feat(BL-12): legacy scope', 'must match'],
    ['feat(#0): zero is not an issue', 'must match'],
    ['feat(#7): ', 'must match'],
    [`docs: ${'a'.repeat(70)}`, 'maximum is 72'],
    ['Docs: uppercase type', 'must match'],
  ];
  for (const [title, needle] of cases) {
    const r = parseTitle(title);
    assert.equal(r.ok, false, `expected reject: ${title}`);
    assert.ok(r.errors.some((e) => e.includes(needle)), `${title}: ${r.errors.join('; ')}`);
  }
});
