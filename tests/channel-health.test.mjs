import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_TTL_DAYS,
  DEFAULT_LIMIT,
  STRIKE_GAP_MS,
  isoDate,
  isDue,
  selectDue,
  applyOutcome,
  confirmable,
  propose,
  needsHumanRows,
  renderChannelReport,
  validateHealth,
  runChannelHealth,
} from '../scripts/channel-health.mjs';
import { STATUS } from '../scripts/check-channels-core.mjs';

const now = new Date('2026-12-14T12:00:00Z');
const row = (url, status, reason = 'x') => ({ url, status, reason });
const group = (health, urls = ['u1']) => ({
  role: 'a',
  label: 'A',
  channels: urls,
  sources: Object.fromEntries(urls.map((url) => [url, ['s']])),
  ...(health ? { health } : {}),
});

test('constants and isoDate', () => {
  assert.equal(AUTO_TTL_DAYS, 30);
  assert.equal(DEFAULT_LIMIT, 15);
  assert.equal(STRIKE_GAP_MS, 86_400_000);
  assert.equal(isoDate(now), '2026-12-14');
});

test('isDue: no health and stale health are due, fresh is not, force wins', () => {
  assert.equal(isDue(undefined, now), true);
  assert.equal(isDue({ checkedAt: '2026-12-14' }, now), false);
  assert.equal(isDue({ checkedAt: '2026-12-14' }, new Date('2026-12-15T12:00:00Z')), false);
  assert.equal(isDue({ checkedAt: '2026-12-14' }, new Date('2027-01-14T12:00:00Z')), true);
  assert.equal(isDue({ checkedAt: '2026-12-14' }, now, { force: true }), true);
});

test('isDue: a proposed entry is not due unless forced', () => {
  const health = {
    checkedAt: '2026-10-01',
    failures: [{ at: '2026-10-02T10:00:00Z', reason: 'a' }],
    proposedAt: '2026-10-02',
  };
  assert.equal(isDue(health, now), false);
  assert.equal(isDue(health, now, { force: true }), true);
});

test('selectDue with force checks every live URL regardless of limit', () => {
  const urls = Array.from({ length: 20 }, (_, index) => `u${index + 1}`);
  const gs = [group(undefined, urls)];
  assert.equal(selectDue(gs, now).length, 15);
  assert.equal(selectDue(gs, now, { force: true }).length, 20);
});

test('selectDue dedupes URLs, respects limit and carries each group health', () => {
  const gs = [
    { role: 'a', label: 'A', channels: ['u1', 'u2'], sources: {}, health: { u1: { checkedAt: '2026-12-14' } } },
    { role: 'b', label: 'B', channels: ['u2', 'u3'], sources: {} },
  ];
  const due = selectDue(gs, now, { limit: 0 });
  assert.deepEqual(due.map((d) => d.url), ['u2', 'u3']);
  assert.equal(due[0].group, gs[0]);
  assert.equal(due[0].health, undefined);
  assert.deepEqual(selectDue(gs, now, { limit: 0, force: true }).map((d) => d.url), ['u1', 'u2', 'u3']);

  const all = [group(undefined, ['u1', 'u2', 'u3'])];
  assert.deepEqual(selectDue(all, now, { limit: 2 }).map((d) => d.url), ['u1', 'u2']);
  assert.equal(selectDue(all, now, {}).length, 3);
});

test('applyOutcome never mutates its input', () => {
  const health = { checkedAt: '2026-12-13', failures: [{ at: '2026-12-13T11:00:00Z', reason: 'old' }], proposedAt: null };
  const before = JSON.stringify(health);
  const out = applyOutcome(health, row('u1', STATUS.BROKEN, 'b'), now);
  assert.equal(JSON.stringify(health), before);
  assert.notEqual(out, health);
});

test('applyOutcome: OK clears strikes and the proposal', () => {
  const health = {
    checkedAt: '2026-12-13',
    failures: [
      { at: '2026-12-12T10:00:00Z', reason: 'a' },
      { at: '2026-12-14T10:00:00Z', reason: 'b' },
    ],
    proposedAt: '2026-12-14',
  };
  assert.deepEqual(applyOutcome(health, row('u1', STATUS.OK, 'public'), now), {
    checkedAt: '2026-12-14',
    failures: [],
    proposedAt: null,
  });
});

test('applyOutcome: UNVERIFIED stamps the date without adding a strike', () => {
  const failures = [{ at: '2026-12-13T11:00:00Z', reason: 'old' }];
  const out = applyOutcome(
    { checkedAt: '2026-12-13', failures, proposedAt: null },
    row('u1', STATUS.UNVERIFIED, 'unverified-contact'),
    now,
  );
  assert.equal(out.checkedAt, '2026-12-14');
  assert.deepEqual(out.failures, failures);
  assert.equal(out.failures.length, 1);
});

test('applyOutcome: BROKEN adds one full-timestamp strike, gated by 24h', () => {
  const first = applyOutcome(undefined, row('u1', STATUS.BROKEN, 'username does not exist'), now);
  assert.equal(first.failures.length, 1);
  assert.equal(first.failures[0].at, now.toISOString());
  assert.match(first.failures[0].at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(first.failures[0].reason, 'username does not exist');

  const strikeAt = (at) => ({ checkedAt: '2026-12-13', failures: [{ at, reason: 'old' }], proposedAt: null });
  assert.equal(applyOutcome(strikeAt('2026-12-13T13:00:00Z'), row('u1', STATUS.BROKEN, 'b'), now).failures.length, 1); // 23 h
  assert.equal(applyOutcome(strikeAt('2026-12-13T11:00:00Z'), row('u1', STATUS.BROKEN, 'b'), now).failures.length, 2); // 25 h
  const capped = applyOutcome(
    {
      checkedAt: '2026-12-13',
      failures: [
        { at: '2026-12-11T10:00:00Z', reason: 'a' },
        { at: '2026-12-12T10:00:00Z', reason: 'b' },
      ],
      proposedAt: null,
    },
    row('u1', STATUS.BROKEN, 'c'),
    now,
  );
  assert.equal(capped.failures.length, 2);
});

test('confirmable requires two strikes at least 24h apart and no proposal', () => {
  const two = {
    checkedAt: '2026-12-14',
    failures: [
      { at: '2026-12-12T10:00:00Z', reason: 'a' },
      { at: '2026-12-14T10:00:00Z', reason: 'b' },
    ],
    proposedAt: null,
  };
  assert.equal(confirmable(two, now), true);
  assert.equal(confirmable({ ...two, proposedAt: '2026-12-14' }, now), false);
  assert.equal(confirmable({ ...two, failures: [two.failures[0]] }, now), false);
  assert.equal(
    confirmable(
      { ...two, failures: [{ at: '2026-12-12T10:00:00Z', reason: 'a' }, { at: '2026-12-12T20:00:00Z', reason: 'b' }] },
      now,
    ),
    false,
  );
});

test('propose stamps one proposal and is idempotent', () => {
  const health = {
    checkedAt: '2026-12-14',
    failures: [
      { at: '2026-12-12T10:00:00Z', reason: 'a' },
      { at: '2026-12-14T10:00:00Z', reason: 'b' },
    ],
    proposedAt: null,
  };
  const input = [group({ 'https://t.me/dead': health }, ['https://t.me/dead'])];
  const first = propose(input, now);
  assert.equal(first.groups[0].health['https://t.me/dead'].proposedAt, '2026-12-14');
  assert.equal(health.proposedAt, null);
  assert.equal(first.proposals.length, 1);
  assert.deepEqual(first.proposals[0], {
    url: 'https://t.me/dead',
    role: 'a',
    reason: 'b',
    dates: ['2026-12-12T10:00:00Z', '2026-12-14T10:00:00Z'],
    proposedAt: '2026-12-14',
  });
  assert.equal(propose(first.groups, now).proposals.length, 0);
});

test('needsHumanRows keeps only UNVERIFIED rows with their reason', () => {
  assert.deepEqual(
    needsHumanRows([
      row('u1', STATUS.OK),
      { url: 'u2', status: STATUS.UNVERIFIED, reason: 'unverified-contact' },
      row('u3', STATUS.BROKEN, 'username does not exist'),
    ]),
    [{ url: 'u2', reason: 'unverified-contact' }],
  );
});

test('renderChannelReport lists the verdict commands for proposals and soft rows', () => {
  const md = renderChannelReport({
    proposals: [{
      url: 'https://t.me/dead',
      role: 'backend',
      reason: 'username does not exist',
      dates: ['2026-12-12T10:00:00Z', '2026-12-14T10:00:00Z'],
      proposedAt: '2026-12-14',
    }],
    soft: [{ url: 'https://t.me/soft', reason: 'unverified-contact' }],
  });
  assert.match(md, /mark-channel\.mjs/);
  assert.match(md, /https:\/\/t\.me\/dead/);
  assert.match(md, /--drop --reason/);
  assert.match(md, /https:\/\/t\.me\/soft/);
});

test('validateHealth accepts a missing health map and rejects bad shapes', () => {
  assert.deepEqual(validateHealth([{ role: 'a', label: 'A', channels: ['u1'], sources: {} }]), []);
  assert.deepEqual(validateHealth([group({})]), []);
  const bad = [{
    role: 'a',
    label: 'A',
    channels: ['u1'],
    sources: {},
    health: {
      u2: { checkedAt: '2026-12-14', failures: [], proposedAt: null },
      u1: {
        checkedAt: '14-12-2026',
        failures: [
          { at: '2026-12-13', reason: 'a' },
          { at: '2026-12-12T10:00:00Z', reason: 'b' },
          { at: '2026-12-11T10:00:00Z', reason: 'c' },
        ],
        proposedAt: 'bad',
      },
    },
  }];
  const errors = validateHealth(bad);
  assert.ok(errors.some((error) => /u2/.test(error)));
  assert.ok(errors.some((error) => /checkedAt/.test(error)));
  assert.ok(errors.some((error) => /failures/.test(error)));
  assert.ok(errors.some((error) => /at/.test(error)));
  assert.ok(errors.some((error) => /proposedAt/.test(error)));

  const early = [group({ u1: { checkedAt: '2026-12-14', failures: [{ at: '2026-12-13T10:00:00Z', reason: 'a' }], proposedAt: '2026-12-14' } })];
  assert.ok(validateHealth(early).some((error) => /proposedAt/.test(error)));
});

test('runChannelHealth rechecks suspects and writes health without mutating input', async () => {
  const input = [group(undefined, ['https://t.me/ok', 'https://t.me/bad'])];
  const check = async (url) =>
    url.endsWith('/ok')
      ? row(url, STATUS.OK, 'public')
      : row(url, STATUS.BROKEN, 'username does not exist');
  const rechecked = [];
  const recheck = async (rows, opts) => {
    rechecked.push(rows.map((item) => item.url));
    assert.equal(typeof opts.log, 'function');
  };
  const out = await runChannelHealth({ groups: input, check, recheck, now, limit: 0, log: () => {} });

  assert.equal(out.checked, 2);
  assert.equal(out.failed, 1);
  assert.deepEqual(out.soft, []);
  assert.deepEqual(rechecked, [['https://t.me/bad']]);
  assert.equal(out.groups[0].health['https://t.me/ok'].checkedAt, '2026-12-14');
  assert.deepEqual(out.groups[0].health['https://t.me/ok'].failures, []);
  assert.equal(out.groups[0].health['https://t.me/bad'].failures.length, 1);
  assert.equal(input[0].health, undefined);
});

test('runChannelHealth: a BROKEN row flipped to OK by recheck clears strikes', async () => {
  const input = [group(undefined, ['https://t.me/flip'])];
  const check = async (url) => row(url, STATUS.BROKEN, 'username does not exist');
  const recheck = async (rows) => {
    rows[0].status = STATUS.OK;
    rows[0].reason = 'recheck confirms';
  };
  const out = await runChannelHealth({ groups: input, check, recheck, now, limit: 0 });
  assert.deepEqual(out.groups[0].health['https://t.me/flip'].failures, []);
  assert.equal(out.failed, 0);
});

test('runChannelHealth keeps an already-proposed entry in proposals on the next check', async () => {
  const pendingUrl = 'https://t.me/pending';
  const otherUrl = 'https://t.me/other';
  const input = [
    {
      role: 'a',
      label: 'A',
      channels: [pendingUrl],
      sources: { [pendingUrl]: ['s'] },
      health: {
        [pendingUrl]: {
          checkedAt: '2026-10-01',
          failures: [
            { at: '2026-10-01T10:00:00Z', reason: 'a' },
            { at: '2026-10-02T10:00:00Z', reason: 'b' },
          ],
          proposedAt: '2026-10-02',
        },
      },
    },
    { role: 'b', label: 'B', channels: [otherUrl], sources: { [otherUrl]: ['s'] } },
  ];
  const check = async (url) => row(url, STATUS.OK, 'public');
  const out = await runChannelHealth({ groups: input, check, recheck: async () => {}, now, limit: 0 });

  assert.equal(out.checked, 1);
  assert.equal(out.proposals.length, 1);
  assert.equal(out.proposals[0].url, pendingUrl);
  assert.equal(out.proposals[0].proposedAt, '2026-10-02');
  assert.equal(out.groups[0].health[pendingUrl].checkedAt, '2026-10-01');
  assert.equal(out.groups[1].health[otherUrl].checkedAt, '2026-12-14');
});

test('runChannelHealth surfaces confirmed proposals from existing strikes', async () => {
  const url = 'https://t.me/dead';
  const input = [group({
    [url]: {
      checkedAt: '2026-11-01',
      failures: [
        { at: '2026-12-12T10:00:00Z', reason: 'a' },
        { at: '2026-12-14T10:00:00Z', reason: 'b' },
      ],
      proposedAt: null,
    },
  }, [url])];
  const check = async (target) => row(target, STATUS.BROKEN, 'username does not exist');
  const out = await runChannelHealth({ groups: input, check, recheck: async () => {}, now, limit: 0 });
  assert.equal(out.proposals.length, 1);
  assert.equal(out.proposals[0].url, url);
  assert.equal(out.groups[0].health[url].proposedAt, '2026-12-14');
});

test('runChannelHealth logs the channel before the check request starts', async () => {
  const input = [group(undefined, ['https://t.me/a'])];
  const lines = [];
  let linesAtCheck = [];
  const check = async (url) => {
    linesAtCheck = [...lines];
    return row(url, STATUS.OK, 'public');
  };
  await runChannelHealth({ groups: input, check, now, limit: 0, log: (line) => lines.push(line) });
  assert.deepEqual(linesAtCheck, ['проверяю канал https://t.me/a']);
  assert.deepEqual(lines, ['проверяю канал https://t.me/a', 'OK https://t.me/a | public']);
});
