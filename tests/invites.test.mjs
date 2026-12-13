import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { parseInviteLink, channelRefFromInput, inviteFolderKey, loadNotReadYet, notReadYetIndex }
  from '../scripts/invites.mjs';

test('parses every invite form to the same hash', () => {
  const hash = 'pK3bY69vzClkZDdi';
  for (const input of [
    'https://t.me/+pK3bY69vzClkZDdi',
    't.me/+pK3bY69vzClkZDdi/',
    'https://www.telegram.me/+pK3bY69vzClkZDdi?single',
    'https://t.me/joinchat/pK3bY69vzClkZDdi',
  ]) {
    assert.deepEqual(parseInviteLink(input)?.hash, hash, input);
  }
});

test('joinchat links never look like a channel named joinchat', () => {
  const ref = channelRefFromInput('https://t.me/joinchat/M1ptF1Zse90yMjYy');
  assert.equal(ref.kind, 'invite');
  assert.equal(ref.hash, 'M1ptF1Zse90yMjYy');
  assert.notEqual(ref.handle, 'joinchat');
});

test('public inputs stay public', () => {
  assert.deepEqual(channelRefFromInput('@workvc'), { kind: 'public', handle: 'workvc' });
  assert.deepEqual(channelRefFromInput('https://t.me/s/progjob'), { kind: 'public', handle: 'progjob' });
  assert.equal(parseInviteLink('https://t.me/workvc'), null);
  assert.equal(parseInviteLink('https://t.me/addlist/abc'), null);
});

test('an unread group invite is marked as a group, an unread channel is not', () => {
  const index = notReadYetIndex({
    why: 'test',
    invites: [
      { url: 'https://t.me/+aaaa', kind: 'group', title: 'chat' },
      { url: 'https://t.me/+bbbb', kind: 'channel', title: 'jobs' },
    ],
  });
  assert.equal(channelRefFromInput('https://t.me/+aaaa', index).group, true);
  assert.equal(channelRefFromInput('https://t.me/+bbbb', index).group, false);
  assert.equal(channelRefFromInput('https://t.me/+cccc', index).group, false);
});

test('folder key uses the channel id, never the invite hash', () => {
  assert.equal(inviteFolderKey(1234567890), 'invite_1234567890');
});

test('loadNotReadYet rejects a file without an invites array', () => {
  const bad = fileURLToPath(new URL('./fixtures/not-read-yet-bad.json', import.meta.url));
  assert.throws(() => loadNotReadYet(bad), /invites/);
});
