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
  for (const file of ['docs/manuals/en/git-workflow.en.md', 'docs/manuals/git-workflow.ru.md']) {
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
  assert.match(text, /WAIT —/);
  assert.match(text, /handoff/);
});

test('AGENTS.md defines the three agent status lines and the DONE conditions', async () => {
  const text = await read('AGENTS.md');
  assert.match(text, /^## Agent status messages$/m);
  assert.match(text, /`WAIT — <what is still running and what happens next>`/);
  assert.match(text, /`YOUR TURN — <the question or decision, with options and consequences if any>`/);
  assert.match(text, /`DONE — <the result>\. You can close this session\.`/);
  assert.match(text, /Name what is still running/);
  assert.match(text, /another message will follow/);
  assert.match(text, /squash-merged/);
  assert.match(text, /linked issue is closed/);
  assert.match(text, /worktree is removed/);
  assert.match(text, /branch is deleted/);
  assert.match(text, /`git status` is clean on `main`/);
  assert.match(text, /no background work is still\s+running/);
  assert.match(text, /no question is open/);
  assert.match(text, /if cleanup or a review is still running, send `WAIT`/);
});

test('AGENTS.md no longer carries the handoff section and points at the handoff skill', async () => {
  const text = await read('AGENTS.md');
  assert.doesNotMatch(text, /^## Handoffs between sessions$/m);
  assert.doesNotMatch(text, /^### Handoff after plan approval$/m);
  assert.doesNotMatch(text, /^### Completion report after squash merge$/m);
  assert.match(text, /\.opencode\/skills\/handoff\/SKILL\.md/);
  assert.match(text, /not run automatically after plan approval/);
});

test('the handoff skill reads real git state and posts the eight blocks', async () => {
  const text = await read('.opencode/skills/handoff/SKILL.md');
  assert.match(text, /^name: handoff$/m);
  assert.match(text, /when the user asks for a handoff/i);
  assert.match(text, /not run automatically after\s+plan approval/i);
  assert.match(text, /git worktree list/);
  assert.match(text, /git -C <worktree> status --short/);
  assert.match(text, /git -C <worktree> log --oneline -3/);
  for (const block of ['Worktree', 'Branch', 'Issue / PR', 'Already done', 'Start', 'Commands', 'Human approval', 'Finish']) {
    assert.match(text, new RegExp(`\\*\\*${block}:\\*\\*`), `missing ${block} block`);
  }
  assert.match(text, /npx -y node@22 scripts\/run-tests\.mjs/);
  assert.match(text, /npm run verify/);
  assert.match(text, /npm run verify:services/);
  assert.match(text, /branch is already merged/);
});

test('both workflow manuals describe the agent status lines and the handoff skill', async () => {
  for (const file of ['docs/manuals/en/git-workflow.en.md', 'docs/manuals/git-workflow.ru.md']) {
    const text = await read(file);
    for (const needle of ['WAIT —', 'YOUR TURN —', 'DONE —', 'handoff']) {
      assert.ok(text.includes(needle), `${file}: missing ${needle}`);
    }
  }
});

test('the Hermes project skills mirror the OpenCode skills', async () => {
  const skillDirs = ['explain-plainly', 'github-production-workflow', 'handoff', 'try-another-path'];
  const frontmatter = (text) => {
    const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert.ok(match, 'SKILL.md must start with YAML frontmatter');
    return match[1].replace(/\r\n/g, '\n').trim();
  };
  for (const dir of skillDirs) {
    const opencode = await read(`.opencode/skills/${dir}/SKILL.md`);
    const hermes = await read(`.hermes/skills/${dir}/SKILL.md`);
    assert.equal(frontmatter(hermes), frontmatter(opencode), `${dir}: frontmatter must match`);
  }
  const gitignore = await read('.gitignore');
  assert.match(gitignore, /^\.hermes\/\*$/m, '.hermes runtime state must be ignored');
  assert.match(gitignore, /^!\.hermes\/skills\/$/m, '.hermes/skills/ must stay tracked');
  const agents = await read('AGENTS.md');
  assert.match(agents, /\.hermes\/skills\//);
  assert.match(agents, /hermes skills trust/);
});

test('both workflow manuals describe the Hermes project skills and the trust command', async () => {
  for (const file of ['docs/manuals/en/git-workflow.en.md', 'docs/manuals/git-workflow.ru.md']) {
    const text = await read(file);
    for (const needle of ['.hermes/skills/', 'hermes skills trust', 'trusted_project_dirs']) {
      assert.ok(text.includes(needle), `${file}: missing ${needle}`);
    }
  }
});

test('docs and skills require deleting stale branches and worktrees', async () => {
  const agents = await read('AGENTS.md');
  assert.match(agents, /A branch is stale when its work is already on `main`/);
  assert.match(agents, /git diff main <branch>/);
  assert.match(agents, /git fetch origin --prune/);
  assert.match(agents, /git worktree remove/);
  assert.match(agents, /opencode\/worktree\//);
  for (const file of ['docs/manuals/en/git-workflow.en.md', 'docs/manuals/git-workflow.ru.md']) {
    const text = await read(file);
    assert.match(text, /git diff main <branch>/, `${file}: missing squash-merge stale branch check`);
    assert.match(text, /git fetch origin --prune/, `${file}: missing prune`);
    assert.match(text, /opencode\/worktree\//, `${file}: missing leftover harness worktree directory`);
  }
  for (const file of [
    '.opencode/skills/github-production-workflow/SKILL.md',
    '.hermes/skills/github-production-workflow/SKILL.md',
  ]) {
    const text = await read(file);
    assert.match(text, /git diff main <branch>/, `${file}: missing stale branch check`);
    assert.match(text, /git fetch origin --prune/, `${file}: missing prune`);
  }
});
