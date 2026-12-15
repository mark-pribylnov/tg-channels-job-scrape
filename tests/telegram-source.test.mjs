import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInviteSource, createPublicGroupSource } from '../scripts/telegram-source.mjs';

test('a group is refused before joining', async () => {
  const api = {
    inspectInvite: async () => ({ type: 'group', title: 'chat' }),
    joinInvite: async () => { throw new Error('must not join'); },
  };
  const source = createInviteSource({ api, hash: 'h', join: true });
  await assert.rejects(() => source.page(null), /это группа — не вступаю/);
});

test('a channel without membership is refused unless --join is given', async () => {
  const api = {
    inspectInvite: async () => ({ type: 'channel', title: 'Jobs' }),
    joinInvite: async () => { throw new Error('must not join'); },
  };
  const source = createInviteSource({ api, hash: 'h' });
  await assert.rejects(() => source.page(null), /не участник — добавьте --join или вступите вручную/);
});

test('pages walk back by message id and stop at an empty page', async () => {
  const api = {
    inspectInvite: async () => ({ type: 'already', title: 'Jobs' }),
    resolveChannel: async () => ({ id: 99, accessHash: 5, title: 'Jobs', hiddenPrehistory: false }),
    fetchHistory: async ({ offsetId }) => (offsetId
      ? { messages: [{ id: 10, date: 1765000000, message: 'a' }], count: 1 }
      : { messages: [{ id: 20, date: 1765000100, message: 'b' }, { id: 21, date: 1765000200, message: 'c' }], count: 2 }),
  };
  const source = createInviteSource({ api, hash: 'h' });
  const first = await source.page(null);
  assert.deepEqual(first.posts.map((p) => p.id), [20, 21]);
  assert.equal(first.nextBefore, 20);
  assert.equal(first.end, false);
  const second = await source.page(20);
  assert.deepEqual(second.posts.map((p) => p.id), [10]);
  assert.equal(second.end, false);
  const third = await source.page(10);
  assert.deepEqual(third.posts, []);
  assert.equal(third.end, true);
});

test('FLOOD_WAIT is waited out, then retried', async () => {
  const waits = [];
  let calls = 0;
  const api = {
    inspectInvite: async () => ({ type: 'already', title: 'Jobs' }),
    resolveChannel: async () => ({ id: 99, accessHash: 5, title: 'Jobs', hiddenPrehistory: true }),
    fetchHistory: async () => {
      if (calls++ === 0) { const e = new Error('FLOOD_WAIT_3'); e.seconds = 3; throw e; }
      return { messages: [], count: 0 };
    },
  };
  const source = createInviteSource({ api, hash: 'h', sleep: async (ms) => waits.push(ms) });
  const page = await source.page(null);
  assert.deepEqual(waits, [3000]);
  assert.equal(page.hiddenPrehistory, true);
});

test('a flood wait that never clears becomes the documented reason', async () => {
  const api = {
    inspectInvite: async () => ({ type: 'already' }),
    resolveChannel: async () => ({ id: 99, accessHash: 5, title: 'Jobs', hiddenPrehistory: false }),
    fetchHistory: async () => {
      const e = new Error('FLOOD_WAIT_9');
      e.seconds = 9;
      throw e;
    },
  };
  const source = createInviteSource({ api, hash: 'h', sleep: async () => {} });
  await assert.rejects(() => source.page(null), /Telegram просит подождать 9 с/);
});

test('a public group source resolves once and pages back by message id', async () => {
  let resolves = 0;
  const api = {
    resolvePublicGroup: async (handle) => {
      resolves++;
      assert.equal(handle, 'front_end_jobs');
      return { id: 77, accessHash: 9, title: 'Front-End Developer Jobs' };
    },
    fetchHistory: async ({ offsetId }) => (offsetId
      ? { messages: [{ id: 10, date: 1765000000, message: 'a' }], count: 1 }
      : { messages: [{ id: 20, date: 1765000100, message: 'b' }, { id: 21, date: 1765000200, message: 'c' }], count: 2 }),
  };
  const source = createPublicGroupSource({ api, handle: 'front_end_jobs' });
  const first = await source.page(null);
  assert.equal(resolves, 1);
  assert.equal(first.title, 'Front-End Developer Jobs');
  assert.deepEqual(first.posts.map((p) => p.id), [20, 21]);
  assert.equal(first.nextBefore, 20);
  assert.equal(first.end, false);
  const second = await source.page(20);
  assert.deepEqual(second.posts.map((p) => p.id), [10]);
  const third = await source.page(10);
  assert.deepEqual(third.posts, []);
  assert.equal(third.end, true);
  assert.equal(resolves, 1);
});

test('a public group source dedupes a repeated boundary post', async () => {
  const api = {
    resolvePublicGroup: async () => ({ id: 77, accessHash: 9, title: 'G' }),
    fetchHistory: async () => ({ messages: [{ id: 20, date: 1765000100, message: 'b' }], count: 1 }),
  };
  const source = createPublicGroupSource({ api, handle: 'g' });
  assert.equal((await source.page(null)).posts.length, 1);
  assert.deepEqual((await source.page(null)).posts, []);
});

test('a public group source waits out FLOOD_WAIT and retries', async () => {
  const waits = [];
  let calls = 0;
  const api = {
    resolvePublicGroup: async () => ({ id: 77, accessHash: 9, title: 'G' }),
    fetchHistory: async () => {
      if (calls++ === 0) { const e = new Error('FLOOD_WAIT_3'); e.seconds = 3; throw e; }
      return { messages: [], count: 0 };
    },
  };
  const source = createPublicGroupSource({ api, handle: 'g', sleep: async (ms) => waits.push(ms) });
  await source.page(null);
  assert.deepEqual(waits, [3000]);
});
