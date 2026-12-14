import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (file) => readFile(new URL(file, ROOT), 'utf8');

test('BACKLOG.md is a stub that points at GitHub Issues', async () => {
  const text = await read('BACKLOG.md');
  assert.doesNotMatch(text, /^## BL-\d+/m, 'open items moved to GitHub Issues');
  assert.match(text, /github\.com\/mark-pribylnov\/tg-channels-job-scrape\/issues/);
  assert.match(text, /docs\/issues\.md/);
  assert.match(text, /Do not add new items/);
});

test('docs/DONE.md is frozen and the legacy BL-11..BL-17 are not in it', async () => {
  const text = await read('docs/DONE.md');
  assert.match(text, /Frozen 2026-12-14/);
  assert.match(text, /docs\/issues\.md/);
  for (const id of ['BL-11', 'BL-12', 'BL-13', 'BL-14', 'BL-15', 'BL-16', 'BL-17']) {
    assert.doesNotMatch(text, new RegExp(`^## ${id} `, 'm'), `${id} is still open in GitHub Issues`);
  }
});

test('docs/issues.md maps BL-11..BL-17 to their GitHub issues', async () => {
  const text = await read('docs/issues.md');
  const expected = {
    'BL-11': 2,
    'BL-12': 3,
    'BL-13': 4,
    'BL-14': 5,
    'BL-15': 6,
    'BL-16': 8,
    'BL-17': 9,
  };
  for (const [id, issue] of Object.entries(expected)) {
    const row = new RegExp(`^\\| ${id} \\| \\[#${issue}\\]\\(https://github\\.com/mark-pribylnov/tg-channels-job-scrape/issues/${issue}\\) \\| (—|\\[#\\d+\\]\\(https://github\\.com/mark-pribylnov/tg-channels-job-scrape/pull/\\d+\\)) \\|$`, 'm');
    assert.match(text, row, `${id} row must map to issue #${issue} with — or a PR link`);
  }
  assert.match(text, /only id used in branches, commits and pull requests/i);
});

test('the old BACKLOG test is gone', () => {
  assert.equal(existsSync(new URL('tests/backlog.test.mjs', ROOT)), false);
});

test('the PR template asks for Closes #', async () => {
  const text = await read('.github/pull_request_template.md');
  assert.match(text, /^Closes #/m);
  assert.match(text, /npm run verify:services/);
});

test('CI pins Node 22 and runs the test, verify, verify:services and pr-lint checks', async () => {
  const text = await read('.github/workflows/ci.yml');
  assert.match(text, /node-version: 22/);
  assert.match(text, /npm ci/);
  assert.match(text, /npm test/);
  assert.match(text, /npm run verify$/m);
  assert.match(text, /npm run verify:services/);
  assert.match(text, /pr-lint/);
  assert.match(text, /node scripts\/check-pr\.mjs/);
  assert.match(text, /types: \[opened, edited, synchronize, reopened\]/);
  assert.match(text, /issues: read/);
});

test('AGENTS.md states the no-direct-main rule, the issue policy and the conventions', async () => {
  const text = await read('AGENTS.md');
  assert.match(text, /No direct commits to `main`/);
  assert.match(text, /GitHub Issues is the only source of open work/);
  assert.match(text, /docs\/issues\.md/);
  assert.match(text, /feat.*fix.*data.*refactor.*perf/);
  assert.match(text, /docs.*chore.*test.*build.*ci.*style.*revert/);
  assert.match(text, /<type>\/<issue-number>-<slug>/);
  assert.match(text, /<type>\(#<issue-number>\): /);
  assert.doesNotMatch(text, /may go directly on `main`/);
  assert.match(text, /pr-lint/);
  assert.match(text, /Closes #/);
});

test('both workflow manuals exist with the setup, PR and troubleshooting facts', async () => {
  for (const file of ['docs/manuals/en/git-workflow.md', 'docs/manuals/git-workflow.md']) {
    const text = await read(file);
    for (const needle of [
      'GITHUB_PERSONAL_ACCESS_TOKEN',
      'github-mcp-server',
      'Closes #',
      'pr-lint',
      'node scripts/check-pr.mjs',
      'squash',
      'main',
    ]) {
      assert.ok(text.includes(needle), `${file}: missing ${needle}`);
    }
  }
});

test('the project skill records the workflow conventions', async () => {
  const text = await read('.opencode/skills/github-production-workflow/SKILL.md');
  assert.match(text, /No direct|Never commit to `main`/);
  assert.match(text, /Closes #N/);
  assert.match(text, /pr-lint/);
});

test('AGENTS.md separates the plan-approval handoff from the post-merge completion report', async () => {
  const text = await read('AGENTS.md');
  assert.match(text, /^### Handoff after plan approval$/m);
  assert.match(text, /^### Completion report after squash merge$/m);
  assert.match(text, /only when a plan is approved and implementation has not started/m);
  assert.doesNotMatch(text, /the same message lists the cleanup/);
});
