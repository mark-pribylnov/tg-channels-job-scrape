// Invite links (t.me/+h, t.me/joinchat/h) are their own kind of input:
// they cannot be read through the public preview, so they get a channel
// reference the caller can dispatch on. Everything public keeps the rules
// start.mjs already applies to handles.
import { readFileSync } from 'node:fs';
import { normalizeChannel } from '../start.mjs';

// Same rule normalizeChannel's callers apply (start.mjs CHANNEL_RE); it is
// not exported there, so it is mirrored here.
const CHANNEL_RE = /^[a-z0-9_]{4,}$/i;
const INVITE_RE =
  /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/(?:\+|joinchat\/)([A-Za-z0-9_-]+)/i;

function absoluteUrl(input) {
  const s = String(input).trim();
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

// { url, hash } for every invite form, null for anything else.
function parseInviteLink(input) {
  const match = INVITE_RE.exec(String(input ?? '').trim());
  if (!match) return null;
  return { url: absoluteUrl(input), hash: match[1] };
}

// A channel reference for any list entry: invite, public handle, or null when
// the entry is neither (the caller reports «Не похоже на имя канала»).
function channelRefFromInput(input, notReadYet = new Map()) {
  const invite = parseInviteLink(input);
  if (invite) {
    const entry =
      notReadYet.get(invite.hash) ??
      notReadYet.get(invite.url) ??
      notReadYet.get(String(input ?? '').trim());
    return {
      kind: 'invite',
      hash: invite.hash,
      url: invite.url,
      group: entry?.kind === 'group',
    };
  }
  const handle = normalizeChannel(input);
  if (!CHANNEL_RE.test(handle)) return null;
  return { kind: 'public', handle };
}

// Results and checkpoints are keyed by the channel id, never by the invite
// hash: the hash is an access token and must not reach results/.
function inviteFolderKey(channelId) {
  return `invite_${channelId}`;
}

// The hand-maintained list of invites we cannot read yet. A missing file is
// an empty list (a checkout before the file existed must not crash).
function loadNotReadYet(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return { why: '', invites: [] };
    throw new Error(`Ошибка в ${file}: ${err.message}`);
  }
  let doc;
  try {
    doc = JSON.parse(String(text).replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new Error(`Ошибка в ${file}: не корректный JSON (${err.message})`);
  }
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.invites)) {
    throw new Error(`Ошибка в ${file}: поле invites должно быть массивом.`);
  }
  doc.invites.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object' || typeof entry.url !== 'string' || !entry.url.trim()) {
      throw new Error(`Ошибка в ${file}: invites[${i}].url должен быть ссылкой t.me.`);
    }
    if (entry.kind !== 'channel' && entry.kind !== 'group') {
      throw new Error(`Ошибка в ${file}: invites[${i}].kind должен быть "channel" или "group".`);
    }
  });
  return doc;
}

// Index for channelRefFromInput: by exact url as written and by invite hash,
// so www./telegram.me/trailing-slash spellings still find the same entry.
function notReadYetIndex(doc) {
  const index = new Map();
  for (const entry of doc?.invites ?? []) {
    index.set(entry.url, entry);
    const invite = parseInviteLink(entry.url);
    if (invite) {
      index.set(invite.hash, entry);
      index.set(invite.url, entry);
      index.set(`https://t.me/+${invite.hash}`, entry);
    }
  }
  return index;
}

export { parseInviteLink, channelRefFromInput, inviteFolderKey, loadNotReadYet, notReadYetIndex };
