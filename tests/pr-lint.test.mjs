import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePullRequest } from '../scripts/check-pr.mjs';

const OPEN = { state: 'open', isPullRequest: false };
const base = {
  title: 'feat(#7): send /start through the existing session',
  branch: 'feat/7-bot-start-check',
  body: 'Summary\n\nCloses #7',
  issueState: OPEN,
};

function check(overrides = {}) {
  return validatePullRequest({ ...base, ...overrides });
}

test('a valid issue-linked PR passes everything', () => {
  const r = check();
  assert.equal(r.ok, true, r.errors.join('; '));
});

test('Fixes and Resolves are accepted as closing keywords', () => {
  for (const kw of ['Fixes #7', 'Resolves #7', 'Closes: #7', 'CLOSES #7']) {
    const r = check({ body: kw });
    assert.equal(r.ok, true, `${kw}: ${r.errors.join('; ')}`);
  }
});

test('multiple closing keywords are accepted', () => {
  const r = check({ body: 'Closes #7, closes #12' });
  assert.equal(r.ok, true, r.errors.join('; '));
});

test('a branch with a different issue number fails', () => {
  const r = check({ branch: 'feat/8-bot-start-check' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('does not match title issue')));
});

test('a branch with a different type fails', () => {
  const r = check({ branch: 'fix/7-bot-start-check' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('does not match title type')));
});

test('a malformed branch fails', () => {
  for (const branch of ['7-bot-start-check', 'feat/7', 'feat/7-Bot_Start', 'feat/7-']) {
    const r = check({ branch });
    assert.equal(r.ok, false, branch);
    assert.ok(r.errors.some((e) => e.includes('branch must match')), `${branch}: ${r.errors.join('; ')}`);
  }
});

test('a missing branch fails', () => {
  const r = check({ branch: '' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('branch is required')));
});

test('a missing Closes line fails', () => {
  const r = check({ body: 'no linked issue here' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes("Closes #7")));
});

test('Closes for a different issue fails', () => {
  const r = check({ body: 'Closes #8' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes("Closes #7")));
});

test('Closes inside an HTML comment does not count', () => {
  const r = check({ body: '<!-- Closes #7 -->' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes("Closes #7")));
});

test('a no-issue docs PR passes without Closes', () => {
  const r = validatePullRequest({
    title: 'docs: fix the typo in the README',
    branch: 'docs/fix-readme-typo',
    body: '',
    issueState: undefined,
  });
  assert.equal(r.ok, true, r.errors.join('; '));
});

test('a no-issue docs PR must have the docs branch prefix', () => {
  const r = validatePullRequest({
    title: 'docs: fix the typo in the README',
    branch: 'chore/fix-readme-typo',
    body: '',
    issueState: undefined,
  });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes("branch must start with 'docs/'")));
});

test('an optional type with a scope still needs Closes', () => {
  const r = validatePullRequest({
    title: 'docs(#18): explain the services directory',
    branch: 'docs/18-services-manual',
    body: '',
    issueState: OPEN,
  });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('Closes #18')));
});

test('an issue-required type without a scope fails', () => {
  const r = validatePullRequest({
    title: 'feat: missing issue',
    branch: 'feat/7-bot-start-check',
    body: 'Closes #7',
    issueState: OPEN,
  });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('issue is required')));
});

test('issue state must be open, exist and not be a pull request', () => {
  const closed = check({ issueState: { state: 'closed', isPullRequest: false } });
  assert.equal(closed.ok, false);
  assert.ok(closed.errors.some((e) => e.includes('is closed')));

  const pr = check({ issueState: { state: 'open', isPullRequest: true } });
  assert.equal(pr.ok, false);
  assert.ok(pr.errors.some((e) => e.includes('pull request, not an issue')));

  const missing = check({ issueState: { notFound: true } });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((e) => e.includes('was not found')));
});
