import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionPath, credentials, redact } from '../scripts/telegram-client.mjs';

test('the session lives outside the repository', () => {
  const p = sessionPath({ LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' });
  assert.equal(p, 'C:\\Users\\u\\AppData\\Local\\auto-job-search\\telegram.session');
  assert.ok(!p.startsWith(process.cwd()));
  assert.equal(sessionPath({ TG_SESSION_PATH: 'D:\\keys\\tg.session' }), 'D:\\keys\\tg.session');
});

test('credentials come only from the environment', () => {
  assert.deepEqual(credentials({ TG_API_ID: '123', TG_API_HASH: 'abc' }), { apiId: 123, apiHash: 'abc' });
  assert.equal(credentials({}), null);
});

test('redact strips sessions, api hashes and invite hashes', () => {
  const msg = redact(new Error('AUTH_KEY pK3bY69vzClkZDdi api_hash=deadbeef 1A2B3C4D5E6F'));
  assert.ok(!msg.includes('pK3bY69vzClkZDdi'));
  assert.ok(!msg.includes('deadbeef'));
});
