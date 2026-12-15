import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionPath, credentials, redact, friendlyError, askCode, toError, clientParams, applyKeystrokes, renderHiddenInput, loginQr, loginTokenUrl, createClientApi, inspectInvite, joinInvite, resolvePublicGroup } from '../scripts/telegram-client.mjs';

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

test('a resend that Telegram refuses keeps waiting for the code', async () => {
  const asked = [];
  const prompt = async (question) => {
    asked.push(question);
    return asked.length === 1 ? 'resend' : '777777';
  };
  const info = {
    type: 'app',
    resend: async () => {
      throw new Error('The login code cannot be resent');
    },
  };
  assert.equal(await askCode(prompt, info), '777777');
  assert.doesNotMatch(asked[1], /resend/);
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

test('the login code prompt says where the code arrives and can request a resend', async () => {
  const asked = [];
  const prompt = async (question) => {
    asked.push(question);
    return asked.length === 1 ? 'resend' : '12345';
  };
  let resent = 0;
  const info = {
    type: 'sms',
    resend: async () => {
      resent++;
      return { type: 'call', resend: async () => { resent++; return { type: 'sms' }; } };
    },
  };
  assert.equal(await askCode(prompt, info), '12345');
  assert.equal(resent, 1);
  assert.match(asked[0], /SMS/);
  assert.match(asked[1], /звонок/);
});

test('a code that never arrived asks for a new login instead of hanging', async () => {
  await assert.rejects(() => askCode(async () => 'resend', {}), /повторите node start\.mjs --login/);
});

test('a flood wait keeps its seconds across the wrapper, so the source can retry', () => {
  const raw = Object.assign(new Error('FLOOD_WAIT_120'), { seconds: 120 });
  const wrapped = toError(raw);
  assert.equal(wrapped.seconds, 120);
  assert.match(wrapped.message, /FLOOD_WAIT_120/);
});

test('the client never writes library chatter to the console', () => {
  assert.equal(clientParams().baseLogger.logLevel, 'error');
});

test('a hidden prompt buffers keystrokes and never echoes the password', () => {
  assert.deepEqual(applyKeystrokes('', 'ab'), { value: 'ab', done: false, cancel: false });
  assert.deepEqual(applyKeystrokes('ab', '\u007fc'), { value: 'ac', done: false, cancel: false });
  assert.deepEqual(applyKeystrokes('secret', '\r'), { value: 'secret', done: true, cancel: false });
  assert.deepEqual(applyKeystrokes('x', '\u0003'), { value: 'x', done: false, cancel: true });
});

test('a hidden prompt still shows that keys are landing', () => {
  assert.equal(renderHiddenInput('', ''), '');
  assert.equal(renderHiddenInput('', 'a'), '*');
  assert.equal(renderHiddenInput('a', 'ab'), '*');
  assert.equal(renderHiddenInput('ab', 'a'), '\b \b');
});

test('the QR login token becomes the tg://login URL', () => {
  assert.equal(loginTokenUrl(Buffer.from('hello')), 'tg://login?token=aGVsbG8');
  assert.equal(loginTokenUrl('hello'), 'tg://login?token=aGVsbG8');
  assert.equal(loginTokenUrl(new Uint8Array([104, 105])), 'tg://login?token=aGk');
});

test('QR login needs credentials, like the phone login', async () => {
  await assert.rejects(
    () => loginQr({ env: {}, renderQr: () => {} }),
    /нет TG_API_ID\/TG_API_HASH/,
  );
});

test('createClientApi binds the invite wrappers to a raw client', async () => {
  const seen = [];
  const client = {
    checkChatInvite: async (url) => {
      seen.push(['checkChatInvite', url]);
      return { className: 'ChatInviteChannel', title: 'Jobs', broadcast: true, participantsCount: 5 };
    },
    invoke: async (request) => {
      seen.push(['invoke', request.className]);
      return { messages: [], count: 0, fullChat: { hiddenPrehistory: false } };
    },
  };
  const api = createClientApi(client);
  for (const name of ['inspectInvite', 'joinInvite', 'resolveChannel', 'fetchHistory', 'resolvePublicGroup', 'disconnect']) {
    assert.equal(typeof api[name], 'function', name);
  }
  const info = await api.inspectInvite('abc');
  assert.equal(info.type, 'channel');
  assert.equal(info.title, 'Jobs');
  assert.deepEqual(seen[0], ['checkChatInvite', 'https://t.me/+abc']);
});

test('resolvePublicGroup accepts a megagroup Channel', async () => {
  const seen = [];
  const client = {
    invoke: async (request) => {
      seen.push(request);
      return {
        peer: { className: 'PeerChannel', channelId: 77 },
        chats: [{ className: 'Channel', id: 77, accessHash: 9, title: 'Front-End Developer Jobs', megagroup: true }],
      };
    },
  };
  const group = await resolvePublicGroup(client, 'front_end_jobs');
  assert.equal(seen[0].className, 'contacts.ResolveUsername');
  assert.equal(seen[0].username, 'front_end_jobs');
  assert.deepEqual(group, { id: 77, accessHash: 9, title: 'Front-End Developer Jobs' });
});

test('resolvePublicGroup rejects a broadcast channel with the documented reason', async () => {
  const client = {
    invoke: async () => ({
      peer: { className: 'PeerChannel', channelId: 5 },
      chats: [{ className: 'Channel', id: 5, accessHash: 1, title: 'Channel', megagroup: false }],
    }),
  };
  await assert.rejects(() => resolvePublicGroup(client, 'some_channel'), /это публичный канал, а не группа/);
});

test('resolvePublicGroup maps an unknown username to the not-found reason', async () => {
  for (const errorMessage of ['USERNAME_NOT_OCCUPIED', 'USERNAME_INVALID']) {
    const client = {
      invoke: async () => {
        const err = new Error(errorMessage);
        err.errorMessage = errorMessage;
        throw err;
      },
    };
    await assert.rejects(() => resolvePublicGroup(client, 'missing'), /публичная группа с таким именем не найдена/);
  }
});

test('resolvePublicGroup rejects a user/bot result as not a group', async () => {
  const client = {
    invoke: async () => ({
      peer: { className: 'PeerUser', userId: 1 },
      users: [{ className: 'User', id: 1 }],
      chats: [],
    }),
  };
  await assert.rejects(() => resolvePublicGroup(client, 'some_bot'), /публичная группа с таким именем не найдена/);
});

test('createClientApi binds /start to the raw client', async () => {
  const seen = [];
  const client = {
    sendMessage: async (peer, options) => {
      seen.push([peer, options.message]);
      return { date: 100 };
    },
    getMessages: async () => [
      { out: true, message: '/start', date: 100 },
      { out: false, message: 'Пришлите резюме', date: 101 },
    ],
    disconnect: async () => {},
  };
  const api = createClientApi(client);
  assert.equal(typeof api.sendStart, 'function');
  const reply = await api.sendStart('jobs_bot', { timeoutMs: 100, pollMs: 1, sleep: async () => {} });
  assert.deepEqual(seen[0], ['@jobs_bot', '/start']);
  assert.deepEqual(reply, { reply: 'Пришлите резюме', replyAt: new Date(101 * 1000).toISOString().slice(0, 10) });
});

test('a peeked broadcast channel is a channel, not a group', async () => {
  const client = {
    checkChatInvite: async () => ({
      className: 'ChatInvitePeek',
      chat: { className: 'Channel', id: 1, accessHash: 2, title: 'Jobs', megagroup: false, broadcast: true },
    }),
  };
  const info = await inspectInvite(client, 'h');
  assert.equal(info.type, 'channel');
  assert.equal(info.title, 'Jobs');
});

test('a peeked megagroup stays a group and is refused', async () => {
  const client = {
    checkChatInvite: async () => ({
      className: 'ChatInvitePeek',
      chat: { className: 'Channel', id: 1, accessHash: 2, title: 'Chat', megagroup: true },
    }),
  };
  const info = await inspectInvite(client, 'h');
  assert.equal(info.type, 'group');
});

test('a join that needs admin approval is a pending request, not an error', async () => {
  const client = {
    importChatInvite: async () => {
      const err = new Error('You have successfully requested to join this chat or channel. (caused by messages.ImportChatInvite)');
      err.errorMessage = 'INVITE_REQUEST_SENT';
      throw err;
    },
  };
  const result = await joinInvite(client, 'h');
  assert.equal(result.status, 'request');
});

test('the "requested to join" wording alone also counts as a pending request', async () => {
  const client = {
    importChatInvite: async () => {
      throw new Error('You have successfully requested to join this chat or channel.');
    },
  };
  const result = await joinInvite(client, 'h');
  assert.equal(result.status, 'request');
});

test('a real join failure still becomes a readable error', async () => {
  const client = {
    importChatInvite: async () => {
      const err = new Error('INVITE_HASH_EXPIRED');
      err.errorMessage = 'INVITE_HASH_EXPIRED';
      throw err;
    },
  };
  await assert.rejects(() => joinInvite(client, 'h'), /недействительна|истекла/);
});
