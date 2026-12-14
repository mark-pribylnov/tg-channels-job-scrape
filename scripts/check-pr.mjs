// pr-lint: validate a pull request title, branch and linked issue.
// Used by the `pr-lint` CI job and locally:
//   node scripts/check-pr.mjs --title "feat(#7): ..." --branch "feat/7-..." --body "Closes #7"
// (`npm run lint:pr` works too when PR_TITLE/PR_HEAD_REF/PR_BODY are set; npm 11 eats --title.)
// No dependencies; Node 22 built-ins only.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const TYPES = [
  'feat', 'fix', 'docs', 'test', 'chore', 'refactor', 'perf', 'build', 'ci', 'style',
  'revert', 'data',
];

export const ISSUE_REQUIRED_TYPES = ['feat', 'fix', 'data', 'refactor', 'perf'];

const TITLE_RE = /^([a-z]+)(?:\(#([1-9]\d*)\))?(!)?: (.+)$/;
const CLOSING_RE = /\b(?:close|closes|closed|fix|fixes|fixed|resolve|resolves|resolved)\s*:?\s*#(\d+)\b/gi;
const MAX_TITLE = 72;

export function parseTitle(title) {
  const empty = { ok: false, errors: ['title is required'], type: null, issue: null, breaking: false, summary: '' };
  if (typeof title !== 'string' || title.trim() === '') return empty;

  const match = TITLE_RE.exec(title);
  if (!match) {
    return {
      ...empty,
      errors: ["title must match '<type>(#<issue>): <summary>' or '<type>: <summary>'"],
    };
  }

  const [, type, issueStr, bang, summary] = match;
  const issue = issueStr ? Number(issueStr) : null;
  const breaking = Boolean(bang);
  const errors = [];

  if (!TYPES.includes(type)) errors.push(`unknown type '${type}'`);
  if (!/^[a-z]/.test(summary)) errors.push('summary must start with a lowercase letter');
  if (summary.endsWith('.')) errors.push('summary must not end with a period');
  if (title.length > MAX_TITLE) {
    errors.push(`title is ${title.length} characters; the maximum is ${MAX_TITLE}`);
  }
  if (issue === null && ISSUE_REQUIRED_TYPES.includes(type)) {
    errors.push(`an issue is required for type '${type}'`);
  }

  return { ok: errors.length === 0, errors, type, issue, breaking, summary };
}

export function validatePullRequest({ title, branch, body = '', issueState } = {}) {
  const parsed = parseTitle(title);
  const errors = [...parsed.errors];
  const known = Boolean(parsed.type && TYPES.includes(parsed.type));

  if (!branch || typeof branch !== 'string') {
    errors.push('branch is required');
  } else if (known) {
    if (parsed.issue !== null) {
      const m = /^([a-z]+)\/(\d+)-([a-z0-9][a-z0-9-]*)$/.exec(branch);
      if (!m) {
        errors.push("branch must match '<type>/<issue>-<slug>'");
      } else if (m[1] !== parsed.type) {
        errors.push(`branch type '${m[1]}' does not match title type '${parsed.type}'`);
      } else if (m[2] !== String(parsed.issue)) {
        errors.push(`branch issue #${m[2]} does not match title issue #${parsed.issue}`);
      }
    } else {
      const re = new RegExp(`^${parsed.type}/[a-z0-9][a-z0-9-]*$`);
      if (!re.test(branch)) {
        errors.push(`branch must start with '${parsed.type}/' and use a lowercase slug`);
      }
    }
  }

  if (known && parsed.issue !== null) {
    const stripped = String(body ?? '').replace(/<!--[\s\S]*?-->/g, '');
    const linked = new Set();
    for (const m of stripped.matchAll(CLOSING_RE)) linked.add(Number(m[1]));
    if (!linked.has(parsed.issue)) {
      errors.push(`PR body must contain 'Closes #${parsed.issue}'`);
    }

    if (issueState) {
      if (issueState.notFound) {
        errors.push(`issue #${parsed.issue} was not found`);
      } else if (issueState.isPullRequest) {
        errors.push(`#${parsed.issue} is a pull request, not an issue`);
      } else if (issueState.state !== 'open') {
        errors.push(`issue #${parsed.issue} is closed`);
      }
    }
  }

  return { ok: errors.length === 0, errors, parsed };
}

export async function fetchIssueState(repo, issue, token) {
  const res = await fetch(`https://api.github.com/repos/${repo}/issues/${issue}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'opencode-pr-lint',
    },
  });
  if (res.status === 404) return { notFound: true };
  if (!res.ok) throw new Error(`GET /repos/${repo}/issues/${issue} returned HTTP ${res.status}`);
  const data = await res.json();
  return { state: data.state, isPullRequest: Boolean(data.pull_request) };
}

function argValue(args, name) {
  const i = args.indexOf(name);
  if (i < 0 || i + 1 >= args.length) return undefined;
  return args[i + 1];
}

async function main() {
  const args = process.argv.slice(2);
  const title = argValue(args, '--title') ?? process.env.PR_TITLE ?? '';
  const branch = argValue(args, '--branch') ?? process.env.PR_HEAD_REF ?? '';
  let body = argValue(args, '--body') ?? process.env.PR_BODY ?? '';
  const bodyFile = argValue(args, '--body-file');
  if (bodyFile) body = readFileSync(bodyFile, 'utf8');

  const parsed = parseTitle(title);
  let issueState;
  let apiError;

  if (parsed.issue !== null) {
    const repo = process.env.GITHUB_REPOSITORY;
    const token = process.env.GITHUB_TOKEN;
    if (repo && token) {
      try {
        issueState = await fetchIssueState(repo, parsed.issue, token);
      } catch (err) {
        apiError = err.message;
      }
    } else {
      console.error('pr-lint: warning: GITHUB_TOKEN and GITHUB_REPOSITORY are not set; skipping the issue existence check');
    }
  }

  const result = validatePullRequest({ title, branch, body, issueState });
  if (apiError) result.errors.push(apiError);

  if (result.errors.length > 0) {
    console.error('pr-lint: FAILED');
    for (const error of result.errors) console.error(`- ${error}`);
    process.exitCode = 1;
    return;
  }
  console.log('pr-lint: OK');
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) await main();
