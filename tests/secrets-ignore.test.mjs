import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// This file holds secrets (API keys). Never read its contents here.
const SECRETS_FILE = '.opencode/opencode.json';
const repoRoot = fileURLToPath(new URL('..', import.meta.url));

function git(args) {
  try {
    return {
      status: 0,
      stdout: execFileSync('git', args, {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }),
    };
  } catch (err) {
    return { status: err.status ?? 1, stdout: err.stdout ?? '' };
  }
}

test(`${SECRETS_FILE} is ignored by a rule in .gitignore`, () => {
  const result = git(['check-ignore', '-v', '--', SECRETS_FILE]);
  assert.equal(
    result.status,
    0,
    `${SECRETS_FILE} must be gitignored so its secrets never get committed`,
  );
  assert.match(
    result.stdout,
    /^\.gitignore:\d+:/,
    `the ignore rule for ${SECRETS_FILE} must live in .gitignore, got: ${result.stdout.trim()}`,
  );
});

test(`${SECRETS_FILE} is never tracked, committed or pushed`, () => {
  const tracked = git(['ls-files', '--error-unmatch', '--', SECRETS_FILE]);
  assert.notEqual(
    tracked.status,
    0,
    `${SECRETS_FILE} is tracked by git - remove it from the index before committing`,
  );

  // --all covers local and remote-tracking branches, so a pushed commit shows up too.
  const history = git(['log', '--all', '--format=%H', '--', SECRETS_FILE]);
  assert.equal(history.status, 0, 'git log failed while checking the history');
  assert.equal(
    history.stdout.trim(),
    '',
    `${SECRETS_FILE} appears in git history and may already have been pushed`,
  );
});
