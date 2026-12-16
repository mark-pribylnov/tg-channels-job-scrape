import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const DOCS = [
  'AGENTS.md',
  'docs/manuals/channel-review.ru.md',
  'docs/manuals/channel-classification.ru.md',
];
// Git-ignored working files are mentioned in the docs but are not in the repo.
const IGNORED = new Set([
  'evidence/channels-drop-candidates.md',
  'evidence/channels-drop-candidates.json',
]);
const REPO_PATH = /^(?:docs|evidence|scripts|tests)\//;
const ROOT_FILE =
  /^(?:README\.md|AGENTS\.md|BACKLOG\.md|POST-CV-HERE\.md|start\.mjs|package\.json|channels\.json|channels\.example\.json)$/;

test('repo paths referenced by AGENTS.md and the manuals exist', async () => {
  for (const file of DOCS) {
    const text = await readFile(new URL(file, ROOT), 'utf8');
    for (const match of text.matchAll(/`([^`]+)`/g)) {
      const token = match[1].trim();
      if (!REPO_PATH.test(token) && !ROOT_FILE.test(token)) continue;
      if (/[<>*?]|\.\.\./.test(token)) continue;
      const target = token.replace(/[.,;:)]+$/, '');
      if (IGNORED.has(target)) continue;
      assert.ok(existsSync(new URL(target, ROOT)), `${file}: missing ${target}`);
    }
  }
});
