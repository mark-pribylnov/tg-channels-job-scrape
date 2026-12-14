import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { verifyChannels } from '../scripts/verify-channels.mjs';

const LIVE = 'https://t.me/a';

function fixture(overrides = {}) {
  const groups = [
    {
      role: 'backend',
      label: 'Backend',
      channels: [LIVE],
      sources: { [LIVE]: ['https://source'] },
    },
  ];
  const byRole = { roles: [{ role: 'backend', channels: [{ url: LIVE }] }] };
  const byRoleRaw = JSON.stringify(byRole);
  const hash = createHash('sha256').update(byRoleRaw).digest('hex');
  return {
    groups,
    kept: { kept: [] },
    removed: { removed: [] },
    byRole,
    byRoleRaw,
    audit: `SHA-256 of \`channels-by-role.json\`: \`${hash}\``,
    check: [{ url: LIVE, status: 'OK' }],
    ...overrides,
  };
}

test('passes a consistent dataset', () => {
  const result = verifyChannels(fixture());
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.stats, { links: 1, roles: 1, kept: 0, removed: 0, checkRows: 1 });
});

test('rejects an unclassified group unless it is explicitly allowed', () => {
  const groups = [
    ...fixture().groups,
    { role: 'unclassified', label: 'Unclassified / New', channels: [], sources: {} },
  ];
  assert.match(verifyChannels(fixture({ groups })).errors.join('\n'), /unclassified/);
  assert.deepEqual(verifyChannels(fixture({ groups, allowUnclassified: true })).errors, []);
});

test('rejects duplicate links across roles', () => {
  const groups = [
    ...fixture().groups,
    { role: 'qa', label: 'QA', channels: [LIVE], sources: { [LIVE]: ['https://source'] } },
  ];
  assert.match(verifyChannels(fixture({ groups })).errors.join('\n'), /duplicate/);
});

test('rejects keeps that are missing and removals that are still live', () => {
  const kept = {
    kept: [
      { url: 'https://t.me/missing', verdict: 'keep', reason: 'kept', reviewedAt: '2026-12-13' },
    ],
  };
  const removed = {
    removed: [{ url: LIVE, reason: 'no jobs', removedAt: '2026-12-13' }],
  };
  const errors = verifyChannels(fixture({ kept, removed })).errors.join('\n');
  assert.match(errors, /kept https:\/\/t\.me\/missing: not present/);
  assert.match(errors, /removed https:\/\/t\.me\/a: still present/);
});

test('rejects evidence that does not cover channels.json', () => {
  const byRole = { roles: [{ role: 'backend', channels: [{ url: 'https://t.me/other' }] }] };
  const byRoleRaw = JSON.stringify(byRole);
  const hash = createHash('sha256').update(byRoleRaw).digest('hex');
  const audit = `SHA-256 of \`channels-by-role.json\`: \`${hash}\``;
  const errors = verifyChannels(fixture({ byRole, byRoleRaw, audit })).errors.join('\n');
  assert.match(errors, /channels-by-role\.json: missing https:\/\/t\.me\/a/);
  assert.match(errors, /channels-by-role\.json: extra https:\/\/t\.me\/other/);
});

test('rejects a by-role role that disagrees with channels.json', () => {
  const byRole = { roles: [{ role: 'hr', channels: [{ url: LIVE }] }] };
  const byRoleRaw = JSON.stringify(byRole);
  const hash = createHash('sha256').update(byRoleRaw).digest('hex');
  const audit = `SHA-256 of \`channels-by-role.json\`: \`${hash}\``;
  const errors = verifyChannels(fixture({ byRole, byRoleRaw, audit })).errors.join('\n');
  assert.match(errors, /group hr does not match channels\.json backend/);
});

test('rejects an audit hash mismatch and a broken live link', () => {
  const audit = `SHA-256 of \`channels-by-role.json\`: \`${'0'.repeat(64)}\``;
  const check = [{ url: LIVE, status: 'BROKEN', reason: 'username does not exist' }];
  const errors = verifyChannels(fixture({ audit, check })).errors.join('\n');
  assert.match(errors, /hash mismatch/);
  assert.match(errors, /BROKEN but still in channels\.json/);
});

test('warns when the live check predates the current links', () => {
  const result = verifyChannels(fixture({ check: [] }));
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings.join('\n'), /not in the last check/);
});

const NOT_READ_YET = {
  why: 'test',
  invites: [
    { url: 'https://t.me/+abc', kind: 'channel', title: 'Jobs', subscribers: 1, checkedAt: '2026-12-13' },
  ],
};

test('accepts the invites-not-read-yet seed file', () => {
  const result = verifyChannels(fixture({ notReadYet: NOT_READ_YET }));
  assert.deepEqual(result.errors, []);
});

test('rejects a bad invites-not-read-yet entry', () => {
  const errors = (notReadYet) => verifyChannels(fixture({ notReadYet })).errors.join('\n');
  assert.match(errors({ ...NOT_READ_YET, invites: [...NOT_READ_YET.invites, { ...NOT_READ_YET.invites[0] }] }), /duplicate/);
  assert.match(errors({ ...NOT_READ_YET, invites: [{ ...NOT_READ_YET.invites[0], kind: 'chat' }] }), /kind must be channel or group/);
  assert.match(errors({ ...NOT_READ_YET, invites: [{ ...NOT_READ_YET.invites[0], url: 'https://example.com/+abc' }] }), /not a telegram link/);
  assert.match(errors({ ...NOT_READ_YET, invites: [{ ...NOT_READ_YET.invites[0], url: 'https://t.me/workvc' }] }), /not an invite link/);
  assert.match(errors({ ...NOT_READ_YET, invites: [{ ...NOT_READ_YET.invites[0], checkedAt: '13.12.2026' }] }), /checkedAt/);
  assert.match(errors({ why: 'x' }), /missing invites array/);
});

test('an unread group must not be in channels.json, an unread invite not in removed', () => {
  const errors = (notReadYet, removed) => verifyChannels(fixture({ notReadYet, removed })).errors.join('\n');
  assert.match(
    errors({ ...NOT_READ_YET, invites: [{ ...NOT_READ_YET.invites[0], url: LIVE, kind: 'group' }] }),
    /group still present in channels\.json/,
  );
  assert.match(
    errors(NOT_READ_YET, { removed: [{ url: 'https://t.me/+abc', reason: 'gone', removedAt: '2026-12-13' }] }),
    /also in removed-channels\.json/,
  );
});

test('validates the optional health map and rejects bad shapes', () => {
  const withHealth = (health) => {
    const groups = [{ ...fixture().groups[0], health }];
    return verifyChannels(fixture({ groups })).errors.join('\n');
  };

  assert.deepEqual(verifyChannels(fixture()).errors, []);
  assert.deepEqual(verifyChannels(fixture({ groups: [{ ...fixture().groups[0], health: {} }] })).errors, []);

  assert.match(
    withHealth({ 'https://t.me/other': { checkedAt: '2026-12-14', failures: [], proposedAt: null } }),
    /health/,
  );
  assert.match(withHealth({ [LIVE]: { checkedAt: '14.12.2026', failures: [], proposedAt: null } }), /checkedAt/);
  assert.match(
    withHealth({ [LIVE]: { checkedAt: '2026-12-14', failures: [{ at: '2026-12-13', reason: 'x' }], proposedAt: null } }),
    /at/,
  );
  assert.match(
    withHealth({
      [LIVE]: {
        checkedAt: '2026-12-14',
        failures: [
          { at: '2026-12-11T10:00:00Z', reason: 'a' },
          { at: '2026-12-12T10:00:00Z', reason: 'b' },
          { at: '2026-12-13T10:00:00Z', reason: 'c' },
        ],
        proposedAt: null,
      },
    }),
    /failures/,
  );
  assert.match(
    withHealth({
      [LIVE]: {
        checkedAt: '2026-12-14',
        failures: [{ at: '2026-12-13T10:00:00Z', reason: 'a' }],
        proposedAt: '2026-12-14',
      },
    }),
    /proposedAt/,
  );

  const valid = verifyChannels(fixture({
    groups: [{
      ...fixture().groups[0],
      health: {
        [LIVE]: {
          checkedAt: '2026-12-14',
          failures: [
            { at: '2026-12-12T10:00:00Z', reason: 'a' },
            { at: '2026-12-14T10:00:00Z', reason: 'b' },
          ],
          proposedAt: '2026-12-14',
        },
      },
    }],
  }));
  assert.deepEqual(valid.errors, []);
});

test('warns on an UNVERIFIED live check and rejects an unknown status', () => {
  const unverified = verifyChannels(
    fixture({ check: [{ url: LIVE, status: 'UNVERIFIED', reason: 'unverified-contact' }] }),
  );
  assert.deepEqual(unverified.errors, []);
  assert.match(unverified.warnings.join('\n'), /UNVERIFIED/);

  const unknown = verifyChannels(
    fixture({ check: [{ url: LIVE, status: 'MAYBE', reason: 'x' }] }),
  );
  assert.match(unknown.errors.join('\n'), /unknown status MAYBE/);
});
