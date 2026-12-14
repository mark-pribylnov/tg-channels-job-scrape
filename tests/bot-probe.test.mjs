import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBotProbe, createSessionBotProbe } from '../scripts/bot-probe.mjs';

test('a first bot reply is recorded with its date and the session method', async () => {
  const api = { sendStart: async () => ({ reply: 'Пришлите резюме', replyAt: '2026-12-14' }) };
  const { probe } = createBotProbe({ api });
  assert.deepEqual(await probe('jobs_bot'), {
    answered: true,
    method: 'session',
    reply: 'Пришлите резюме',
    replyAt: '2026-12-14',
  });
});

test('FLOOD_WAIT is waited out and the start is retried', async () => {
  const waits = [];
  let calls = 0;
  const api = {
    sendStart: async () => {
      calls++;
      if (calls === 1) {
        const err = new Error('FLOOD_WAIT_3');
        err.seconds = 3;
        throw err;
      }
      return { reply: 'ok', replyAt: '2026-12-14' };
    },
  };
  const { probe } = createBotProbe({ api, sleep: async (ms) => waits.push(ms) });
  const result = await probe('jobs_bot');
  assert.equal(result.answered, true);
  assert.deepEqual(waits, [3000]);
  assert.equal(calls, 2);
});

test('a silent bot is reported after two bounded attempts', async () => {
  let calls = 0;
  const api = { sendStart: async () => { calls++; return null; } };
  const { probe } = createBotProbe({ api });
  const result = await probe('jobs_bot');
  assert.equal(result.answered, false);
  assert.equal(result.method, 'session');
  assert.match(result.reason, /не ответил/);
  assert.equal(calls, 2);
});

test('a missing session yields a documented reason and never throws', async () => {
  const env = {
    TG_SESSION_PATH: join(tmpdir(), `missing-${process.pid}-${Date.now()}.session`),
    TG_API_ID: '123',
    TG_API_HASH: 'hash',
  };
  const { probe } = await createSessionBotProbe({ env });
  const result = await probe('jobs_bot');
  assert.equal(result.answered, null);
  assert.equal(result.method, 'session');
  assert.match(result.reason, /--login/);
});
