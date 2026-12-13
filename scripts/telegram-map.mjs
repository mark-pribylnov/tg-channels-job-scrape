// MTProto message -> the exact post shape parsePosts() yields from the public
// preview, so every renderer, hint extractor and checkpoint keeps working
// unchanged. No package import here: these are plain objects.
const MEDIA_ORDER = ['photo', 'video', 'document', 'voice', 'audio', 'sticker', 'poll', 'location'];
const LINK_RE = /(?:https?:\/\/|tg:\/\/)[^\s<>"']+/gi;

const trimTrailing = (url) => url.replace(/[.,;:!?)\]]+$/, '');

// A post needs the same fields the preview dump has. Service messages (user
// joined, pinned, title change) never reach a post: the preview never shows
// them, and they would inflate the count with empty entries.
function mediaKinds(message) {
  const media = message?.media;
  const kinds = new Set();
  if (!media) return [];
  switch (media.className) {
    case 'MessageMediaPhoto':
      kinds.add('photo');
      break;
    case 'MessageMediaPoll':
      kinds.add('poll');
      break;
    case 'MessageMediaGeo':
    case 'MessageMediaGeoLive':
      kinds.add('location');
      break;
    case 'MessageMediaDocument': {
      const attrs = media.document?.attributes ?? [];
      const audio = attrs.find((a) => a?.className === 'DocumentAttributeAudio');
      const video = attrs.find((a) => a?.className === 'DocumentAttributeVideo');
      const sticker = attrs.find((a) => a?.className === 'DocumentAttributeSticker');
      if (audio?.voice === true) kinds.add('voice');
      else if (audio) kinds.add('audio');
      else if (sticker) kinds.add('sticker');
      else if (video) kinds.add('video');
      else kinds.add('document');
      break;
    }
    default:
      // Web-page previews and unsupported media have no preview equivalent.
      break;
  }
  return MEDIA_ORDER.filter((kind) => kinds.has(kind));
}

// Entity links first, then bare URLs from the text; deduped, preview filter.
function collectLinks(message) {
  const links = [];
  const push = (value) => {
    const url = trimTrailing(String(value ?? '').trim());
    if (!/^(https?:|tg:)/i.test(url) || links.includes(url)) return;
    links.push(url);
  };
  for (const entity of message?.entities ?? []) push(entity?.url);
  for (const match of String(message?.message ?? '').matchAll(LINK_RE)) push(match[0]);
  return links;
}

// Same emoji (or custom-emoji document) in several groups -> one total,
// count as a string, the way the preview renders it.
function reactionSummary(message) {
  const totals = new Map();
  for (const item of message?.reactions?.results ?? []) {
    const reaction = item?.reaction;
    const label =
      reaction?.emoticon ??
      (reaction?.documentId != null ? String(reaction.documentId) : '');
    if (!label) continue;
    totals.set(label, (totals.get(label) ?? 0) + Number(item.count ?? 0));
  }
  return [...totals].map(([emoji, count]) => ({ emoji, count: String(count) }));
}

function mapMessages(messages, { channelId } = {}) {
  const posts = [];
  for (const message of messages ?? []) {
    if (!message || message.action) continue;
    if (message.className && message.className !== 'Message') continue;
    posts.push({
      id: message.id,
      iso: message.date ? new Date(message.date * 1000).toISOString() : '',
      text: message.message ?? '',
      views: message.views != null ? String(message.views) : '',
      reactions: reactionSummary(message),
      media: mediaKinds(message),
      links: collectLinks(message),
    });
  }
  return posts;
}

export { mapMessages, mediaKinds, collectLinks, reactionSummary };
