import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionPath, credentials, redact, friendlyError } from '../scripts/telegram-client.mjs';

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

test('known Telegram failures become readable reasons', () => {
  assert.equal(friendlyError(new Error('INVITE_HASH_EXPIRED')),
    'ссылка-приглашение недействительна или истекла — возьмите новую у админа канала');
  assert.equal(friendlyError(new Error('AUTH_KEY_UNREGISTERED')),
    'сессия недействительна — выполните node start.mjs --login');
  assert.equal(friendlyError(new Error('CHANNELS_TOO_MUCH')),
    'в аккаунте слишком много каналов — лимит Telegram');
  assert.equal(friendlyError(new Error('FLOOD_WAIT_42')), 'Telegram просит подождать 42 с');
  assert.match(friendlyError(new Error('что-то другое')), /что-то другое/);
});
