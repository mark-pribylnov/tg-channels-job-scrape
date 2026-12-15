// The MTProto page source: the same { title, posts, nextBefore, end } shape
// the public preview source produces, so scrapeChannel's loop, checkpoint and
// window handling stay untouched. All package calls arrive as `api`, so the
// tests never touch the network. Invites and public groups differ only in how
// the chat is resolved; paging, flood control and mapping are shared.
import { mapMessages } from './telegram-map.mjs';

const FLOOD_WAIT_RE = /FLOOD_WAIT_(\d+)/i;
const MAX_RETRIES = 3;
const PAGE_LIMIT = 100;

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function floodWaitSeconds(err) {
  if (Number.isFinite(err?.seconds)) return err.seconds;
  const match = FLOOD_WAIT_RE.exec(String(err?.message ?? ''));
  return match ? Number(match[1]) : null;
}

function createHistorySource({ api, resolve, sleep = defaultSleep } = {}) {
  if (!api) throw new Error('нет клиента MTProto');
  let channel = null;
  const seen = new Set();

  async function resolvedPeer() {
    if (channel) return channel;
    channel = await resolve();
    return channel;
  }

  // Only the failing call is retried, at most MAX_RETRIES times.
  async function fetchPage(offsetId) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await api.fetchHistory({
          id: channel.id,
          accessHash: channel.accessHash,
          offsetId,
          limit: PAGE_LIMIT,
        });
      } catch (err) {
        const seconds = floodWaitSeconds(err);
        if (seconds === null) throw err;
        if (attempt >= MAX_RETRIES) throw new Error(`Telegram просит подождать ${seconds} с`);
        await sleep(seconds * 1000);
      }
    }
  }

  async function page(before) {
    const resolved = await resolvedPeer();
    const result = await fetchPage(before ?? 0);
    const mapped = mapMessages(result.messages, { channelId: resolved.id });
    // A page may repeat the boundary message (offsetId is exclusive, but a
    // resumed or cached cursor can overlap); it must never become a duplicate
    // post or a fresh cursor.
    const posts = mapped.filter((post) => !seen.has(post.id));
    for (const post of posts) seen.add(post.id);
    return {
      title: resolved.title,
      posts,
      nextBefore: posts.length ? Math.min(...posts.map((post) => post.id)) : null,
      end: posts.length === 0,
      hiddenPrehistory: resolved.hiddenPrehistory === true,
    };
  }

  return { page };
}

// Resolve once per run: group check first, then membership, then the channel
// itself (cache first inside the wrapper).
function createInviteSource({ api, hash, channelId = null, join = false, cache = null, sleep = defaultSleep } = {}) {
  return createHistorySource({
    api,
    sleep,
    resolve: async () => {
      const info = await api.inspectInvite(hash);
      if (info.type === 'group') throw new Error('это группа — не вступаю');
      if (info.type !== 'already') {
        if (!join) throw new Error('не участник — добавьте --join или вступите вручную');
        const result = await api.joinInvite(hash);
        if (result?.status === 'request') {
          throw new Error('заявка отправлена, нужно одобрение админа');
        }
      }
      return api.resolveChannel({ hash, channelId, cache });
    },
  });
}

// A public username is already resolved by the caller-backed `api`; this
// source never joins and never hides an unreadable chat behind an empty dump.
function createPublicGroupSource({ api, handle, sleep = defaultSleep } = {}) {
  return createHistorySource({
    api,
    sleep,
    resolve: () => api.resolvePublicGroup(handle),
  });
}

export { createInviteSource, createPublicGroupSource };
