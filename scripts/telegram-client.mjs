// The only module that touches the MTProto package (`teleproto`, the
// maintained GramJS fork). Everything Telegram-specific lives here, so the
// rest of the CLI keeps working on plain data and the library stays
// replaceable.
//
// Nothing in this file prints: secrets are redacted before any error escapes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { LogLevel } from 'teleproto/extensions/Logger';
import qrcode from 'qrcode-terminal';
import teleproto from 'teleproto';

const { TelegramClient, Api, Logger } = teleproto;
const { StringSession } = teleproto.sessions;
const { FloodWaitError } = teleproto.errors;

const NO_CREDENTIALS = 'нет TG_API_ID/TG_API_HASH — см. README, раздел про закрытые каналы';
const NO_SESSION = 'нет сессии — node start.mjs --login';
const CLIENT_OPTIONS = { connectionRetries: 3, autoReconnect: true };
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const inviteUrl = (hash) => `https://t.me/+${String(hash).replace(/^\+/, '')}`;

// %LOCALAPPDATA%\auto-job-search\telegram.session, or the XDG/home fallback.
// Always outside the repository; TG_SESSION_PATH wins for tests and CI.
function sessionPath(env = process.env) {
  if (env.TG_SESSION_PATH) return env.TG_SESSION_PATH;
  if (env.LOCALAPPDATA) return `${env.LOCALAPPDATA}\\auto-job-search\\telegram.session`;
  if (env.XDG_DATA_HOME) return join(env.XDG_DATA_HOME, 'auto-job-search', 'telegram.session');
  return join(homedir(), '.local', 'share', 'auto-job-search', 'telegram.session');
}

function hasSession(env = process.env) {
  return existsSync(sessionPath(env));
}

// Only the environment: no credential file is read, ever.
function credentials(env = process.env) {
  const apiId = Number(env.TG_API_ID);
  const apiHash = typeof env.TG_API_HASH === 'string' ? env.TG_API_HASH.trim() : '';
  if (!Number.isInteger(apiId) || apiId <= 0 || !apiHash) return null;
  return { apiId, apiHash };
}

// A readable message that can never carry a session string, an api_hash or
// an invite hash. `extra` holds the secrets of the current run.
function redact(err, extra = []) {
  let message = typeof err === 'string' ? err : err?.message ?? String(err);
  for (const secret of extra) {
    if (secret) message = message.split(String(secret)).join('***');
  }
  return message
    .replace(/(api_hash\s*[=:]\s*)\S+/gi, '$1***')
    .replace(/(\bauth_key(?:_unregistered)?\s+)\S+/gi, '$1***')
    .replace(/(t(?:elegram)?\.me\/(?:\+|joinchat\/))[A-Za-z0-9_-]+/gi, '$1***')
    .replace(/\b[A-Za-z0-9+/=_-]{64,}\b/g, '***')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}

function readSession(env) {
  return readFileSync(sessionPath(env), 'utf8').trim();
}

// Telegram error codes -> the reasons the README documents. Anything unknown
// still goes through redact(), so a raw message can never leak a secret.
function friendlyError(err) {
  const message = redact(err);
  if (/INVITE_HASH_EXPIRED|INVITE_HASH_INVALID/i.test(message)) {
    return 'ссылка-приглашение недействительна или истекла — возьмите новую у админа канала';
  }
  if (/AUTH_KEY_UNREGISTERED|AUTH_KEY_DUPLICATED|USER_DEACTIVATED/i.test(message)) {
    return 'сессия недействительна — выполните node start.mjs --login';
  }
  if (/USERS_TOO_MUCH/i.test(message)) {
    return 'в аккаунте слишком много чатов — лимит Telegram';
  }
  if (/CHANNELS_TOO_MUCH/i.test(message)) {
    return 'в аккаунте слишком много каналов — лимит Telegram';
  }
  if (/cannot be resent/i.test(message)) {
    return 'Telegram не предлагает другой способ отправки кода — повторите node start.mjs --login позже';
  }
  const flood = /FLOOD_WAIT[_:]?(\d+)/i.exec(message);
  if (flood) return `Telegram просит подождать ${flood[1]} с`;
  return message;
}

function floodWaitSeconds(err) {
  if (Number.isFinite(err?.seconds)) return err.seconds;
  const match = /FLOOD_WAIT[_:]?(\d+)/i.exec(String(err?.message ?? ''));
  return match ? Number(match[1]) : null;
}

// A flood wait must stay retryable: the page source needs .seconds, not a
// sentence. Everything else becomes a readable reason.
function toError(err) {
  const seconds = floodWaitSeconds(err);
  if (seconds !== null) {
    const retryable = new Error(`FLOOD_WAIT_${seconds}`);
    retryable.seconds = seconds;
    return retryable;
  }
  return new Error(friendlyError(err));
}

// No library chatter in the CLI's output: the docs promise a single line.
function clientParams() {
  return { ...CLIENT_OPTIONS, baseLogger: new Logger(LogLevel.ERROR) };
}

// Keystrokes for a hidden prompt: no echo, backspace works, Ctrl+C cancels.
function applyKeystrokes(buffer, chunk) {
  let value = buffer;
  for (const ch of String(chunk)) {
    if (ch === '\r' || ch === '\n') return { value, done: true, cancel: false };
    if (ch === '\u0003') return { value, done: false, cancel: true };
    if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
    else value += ch;
  }
  return { value, done: false, cancel: false };
}

// A hidden prompt must still prove that keys are landing: one star per
// character, erased on backspace. The value itself is never echoed.
function renderHiddenInput(previous, next) {
  if (next.length > previous.length) return '*'.repeat(next.length - previous.length);
  if (next.length < previous.length) return '\b \b'.repeat(previous.length - next.length);
  return '';
}

// A connected client for the saved session. Public channels never come here.
async function connect({ env = process.env } = {}) {
  const creds = credentials(env);
  if (!creds) throw new Error(NO_CREDENTIALS);
  if (!hasSession(env)) throw new Error(NO_SESSION);
  const client = new TelegramClient(
    new StringSession(readSession(env)),
    creds.apiId,
    creds.apiHash,
    clientParams(),
  );
  try {
    await client.connect();
  } catch (err) {
    throw toError(err);
  }
  return client;
}

// The default prompt: one line on stdout, one line in. Never echoed.
async function terminalPrompt(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

const DELIVERY_TYPE = {
  sms: 'SMS',
  call: 'звонок',
  flashCall: 'флеш-звонок',
  missedCall: 'пропущенный звонок',
  app: 'приложение Telegram',
  fragment: 'Fragment',
};

function codeQuestion(info) {
  const where = info?.type ? DELIVERY_TYPE[info.type] ?? info.type : 'Telegram';
  return `Код из Telegram (${where})${info?.resend ? ', или resend' : ''}: `;
}

// The code arrives in the Telegram app more often than by SMS; say which one
// it is and let the user ask for another delivery instead of guessing.
async function askCode(prompt, info) {
  let current = info;
  for (;;) {
    const answer = String(await prompt(codeQuestion(current))).trim();
    if (!/^resend$/i.test(answer)) return answer;
    if (!current?.resend) {
      throw new Error('код не пришёл — повторите node start.mjs --login позже');
    }
    try {
      current = await current.resend();
    } catch (err) {
      // Telegram refuses a second delivery (no nextType): the current code
      // may still arrive, so keep waiting instead of killing the login.
      current = { type: current.type };
      process.stdout.write(`\n${friendlyError(err)}\n`);
    }
  }
}

// A hidden prompt: the 2FA password and the login code are never echoed.
async function askHidden(question) {
  if (!process.stdin.isTTY) return terminalPrompt(question);
  process.stdout.write(`${question}(ввод скрыт: *) `);
  return new Promise((resolve, reject) => {
    const { stdin } = process;
    stdin.resume();
    stdin.setRawMode(true);
    let buffer = '';
    const finish = (err) => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write('\n');
      if (err) reject(err);
      else resolve(buffer.trim());
    };
    const onData = (chunk) => {
      const previous = buffer;
      const state = applyKeystrokes(buffer, chunk);
      buffer = state.value;
      process.stdout.write(renderHiddenInput(previous, buffer));
      if (state.cancel) finish(new Error('вход отменён'));
      else if (state.done) finish(null);
    };
    stdin.on('data', onData);
  });
}

// The one-time interactive login. Prints nothing itself: the caller prints
// the path. Returns the path the session was stored at.
async function login({ env = process.env, prompt = terminalPrompt } = {}) {
  const creds = credentials(env);
  if (!creds) throw new Error(NO_CREDENTIALS);
  const target = sessionPath(env);
  const client = new TelegramClient(new StringSession(''), creds.apiId, creds.apiHash, clientParams());
  const hidden = prompt === terminalPrompt ? askHidden : prompt;
  try {
    await client.connect();
    await client.start({
      phoneNumber: async () => prompt('Номер телефона (международный формат, например +375…): '),
      phoneCode: async (isCodeViaApp, info) =>
        askCode(hidden, info ?? (isCodeViaApp ? { type: 'app' } : undefined)),
      password: async (hint) => hidden(`Пароль 2FA${hint ? ` (${hint})` : ''}: `),
      onError: (err) => {
        throw err;
      },
    });
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, client.session.save(), { mode: 0o600 });
  } catch (err) {
    throw toError(err);
  } finally {
    await client.disconnect().catch(() => {});
  }
  return { sessionPath: target };
}

// A Telegram login token as the deep link that a QR code encodes for the
// "Link Device" scanner: `tg://login?token=<base64url>`. Accepts a Buffer
// (what teleproto hands us) or a plain string.
function loginTokenUrl(token) {
  return `tg://login?token=${Buffer.from(token).toString('base64url')}`;
}

// The default QR renderer: draw the deep link to stdout with qrcode-terminal.
// Nothing here leaks a secret — the login token is the thing the user scans.
function renderQrTerminal(url) {
  qrcode.generate(url, { small: true }, (qr) => process.stdout.write(`${qr}\n`));
}

// QR login: no phone code is ever delivered, so it works when Telegram sends
// the code in-app to a device the user cannot find, or refuses SMS/`resend`.
// The user scans the QR with an already signed-in Telegram app
// (Settings → Devices → Link Device). Returns the session path.
async function loginQr({ env = process.env, renderQr = renderQrTerminal } = {}) {
  const creds = credentials(env);
  if (!creds) throw new Error(NO_CREDENTIALS);
  const target = sessionPath(env);
  const client = new TelegramClient(new StringSession(''), creds.apiId, creds.apiHash, clientParams());
  try {
    await client.connect();
    await client.signInUserWithQrCode(creds, {
      qrCode: async ({ token }) => renderQr(loginTokenUrl(token)),
      password: async (hint) => askHidden(`Пароль 2FA${hint ? ` (${hint})` : ''}: `),
      onError: (err) => {
        throw err;
      },
    });
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, client.session.save(), { mode: 0o600 });
  } catch (err) {
    throw toError(err);
  } finally {
    await client.disconnect().catch(() => {});
  }
  return { sessionPath: target };
}

function isReadableChannel(chat) {
  if (!chat || chat.className !== 'Channel') return false;
  return chat.megagroup !== true;
}

// What is behind this invite, without joining: a readable channel, a group
// (never joined), or a channel this account is already in.
async function inspectInvite(client, hash) {
  let invite;
  try {
    invite = await client.checkChatInvite(inviteUrl(hash));
  } catch (err) {
    throw toError(err);
  }
  if (invite.className === 'ChatInviteAlready') {
    const chat = invite.chat;
    return {
      type: isReadableChannel(chat) ? 'already' : 'group',
      title: chat?.title ?? '',
      subscribers: chat?.participantsCount ?? null,
    };
  }
  if (invite.className === 'ChatInvitePeek') {
    // A peek carries the real chat object, so its kind comes from that — a
    // peeked broadcast channel is readable, a peeked megagroup is not.
    const chat = invite.chat;
    return {
      type: isReadableChannel(chat) ? 'channel' : 'group',
      title: chat?.title ?? '',
      subscribers: chat?.participantsCount ?? null,
    };
  }
  const broadcast = invite.broadcast === true || (invite.channel === true && invite.megagroup !== true);
  return {
    type: broadcast ? 'channel' : 'group',
    title: invite.title ?? '',
    subscribers: invite.participantsCount ?? null,
  };
}

// Join once. 'request' means the admin has to approve; the next run reads it.
async function joinInvite(client, hash) {
  try {
    await client.importChatInvite(inviteUrl(hash));
    return { status: 'joined' };
  } catch (err) {
    // An approval-gated channel answers `INVITE_REQUEST_SENT`; teleproto can
    // surface only the human wording instead of the code, so accept both.
    const code = String(err?.errorMessage ?? '');
    const raw = redact(err);
    if (/INVITE_REQUEST_SENT/i.test(code) || /requested to join/i.test(raw)) {
      return { status: 'request' };
    }
    throw toError(err);
  }
}

// Cached first (the invite may be revoked while the account stays in), then
// the invite itself. The cache is keyed by invite hash and lives next to the
// session, outside the repository.
async function resolveChannel(client, { hash, channelId, cache } = {}) {
  const key = channelId != null ? String(channelId) : hash ? String(hash) : '';
  const cached = key ? cache?.[key] : undefined;
  if (cached?.id != null) {
    return {
      id: cached.id,
      accessHash: cached.accessHash,
      title: cached.title ?? '',
      hiddenPrehistory: cached.hiddenPrehistory === true,
    };
  }
  if (!hash) throw new Error('канал не найден: ссылка-приглашение недействительна, кэша нет');

  let invite;
  try {
    invite = await client.checkChatInvite(inviteUrl(hash));
  } catch (err) {
    throw toError(err);
  }
  const chat = invite.chat;
  if (!chat || chat.className !== 'Channel') {
    throw new Error('это группа — не вступаю');
  }
  let hiddenPrehistory = false;
  try {
    const full = await client.invoke(
      new Api.channels.GetFullChannel({
        channel: new Api.InputChannel({ channelId: chat.id, accessHash: chat.accessHash }),
      }),
    );
    hiddenPrehistory = full.fullChat?.hiddenPrehistory === true;
  } catch {
    hiddenPrehistory = false;
  }
  const resolved = {
    id: chat.id,
    accessHash: chat.accessHash,
    title: chat.title ?? '',
    hiddenPrehistory,
  };
  if (cache && hash) {
    cache[String(hash)] = { ...resolved, resolvedAt: new Date().toISOString() };
    cache[String(resolved.id)] = { ...resolved, resolvedAt: new Date().toISOString() };
  }
  return resolved;
}

// A public username can point at a broadcast channel, a megagroup, a user or
// a bot. Only a public megagroup is readable here: this path never joins and
// never guesses whether a private chat might be behind the name.
async function resolvePublicGroup(client, handle) {
  let result;
  try {
    result = await client.invoke(
      new Api.contacts.ResolveUsername({ username: String(handle).replace(/^@/, '') }),
    );
  } catch (err) {
    const message = `${err?.errorMessage ?? ''} ${err?.message ?? ''}`;
    if (/USERNAME_NOT_OCCUPIED|USERNAME_INVALID/i.test(message)) {
      throw new Error(`@${handle} — публичная группа с таким именем не найдена.`);
    }
    throw toError(err);
  }

  const peerId = result?.peer?.className === 'PeerChannel' ? result.peer.channelId : null;
  const chats = Array.isArray(result?.chats) ? result.chats : [];
  const chat =
    chats.find((item) => item?.className === 'Channel' && (peerId == null || item.id === peerId)) ??
    chats.find((item) => item?.className === 'Channel');

  if (chat?.className === 'Channel' && chat.megagroup === true) {
    return { id: chat.id, accessHash: chat.accessHash, title: chat.title ?? '' };
  }
  if (chat?.className === 'Channel') {
    throw new Error(`@${handle} — это публичный канал, а не группа; веб-превью у него нет — такой канал пока не читается.`);
  }
  throw new Error(`@${handle} — публичная группа с таким именем не найдена.`);
}

// One page of history, walking back by message id.
async function fetchHistory(client, { id, accessHash, offsetId = 0, limit = 100 }) {
  let result;
  try {
    result = await client.invoke(
      new Api.messages.GetHistory({
        peer: new Api.InputPeerChannel({ channelId: id, accessHash }),
        offsetId: offsetId ?? 0,
        addOffset: 0,
        limit,
        maxId: 0,
        minId: 0,
        hash: 0,
      }),
    );
  } catch (err) {
    throw toError(err);
  }
  const messages = (result.messages ?? []).filter((m) => m.className === 'Message');
  return { messages, count: result.count ?? messages.length };
}

// Send /start from the user's own session and read the bot's first new reply.
// Only messages dated at or after our own message count: an older message in
// the history is not a reply to this check. Errors keep FLOOD_WAIT seconds so
// the probe can wait them out like the invite reader does.
async function sendStart(client, handle, { sleep = defaultSleep, timeoutMs = 4000, pollMs = 500 } = {}) {
  const peer = `@${handle}`;
  try {
    const sent = await client.sendMessage(peer, { message: '/start' });
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const messages = await client.getMessages(peer, { limit: 10 });
      const reply = (messages ?? []).find((message) => message.out !== true
        && typeof message.message === 'string'
        && message.message.trim()
        && message.date >= (sent?.date ?? 0));
      if (reply) {
        return {
          reply: reply.message.trim().slice(0, 200),
          replyAt: new Date(reply.date * 1000).toISOString().slice(0, 10),
        };
      }
      if (Date.now() >= deadline) return null;
      await sleep(pollMs);
    }
  } catch (err) {
    throw toError(err);
  }
}

// The raw client only has the low-level calls. The invite code (and its tests)
// work against one small `api` object, so bind the wrappers to the client
// exactly once here. Passing a bare `connect()` result where this object is
// expected is what produced "api.inspectInvite is not a function".
function createClientApi(client) {
  return {
    inspectInvite: (hash) => inspectInvite(client, hash),
    joinInvite: (hash) => joinInvite(client, hash),
    resolveChannel: (options) => resolveChannel(client, options),
    resolvePublicGroup: (handle) => resolvePublicGroup(client, handle),
    fetchHistory: (options) => fetchHistory(client, options),
    sendStart: (handle, options) => sendStart(client, handle, options),
    // start.mjs closes the client on every path; keep that working through
    // the wrapper so the MTProto socket never keeps Node alive.
    disconnect: () => client.disconnect(),
  };
}

function cachePath(env = process.env) {
  return join(dirname(sessionPath(env)), 'invites.json');
}

function readCache(path) {
  try {
    const doc = JSON.parse(readFileSync(path, 'utf8'));
    return doc && typeof doc === 'object' ? doc : {};
  } catch {
    return {};
  }
}

function writeCache(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

export {
  NO_CREDENTIALS,
  NO_SESSION,
  FloodWaitError,
  applyKeystrokes,
  askCode,
  askHidden,
  renderHiddenInput,
  cachePath,
  clientParams,
  connect,
  createClientApi,
  credentials,
  fetchHistory,
  floodWaitSeconds,
  friendlyError,
  hasSession,
  inspectInvite,
  inviteUrl,
  joinInvite,
  login,
  loginQr,
  loginTokenUrl,
  readCache,
  redact,
  resolveChannel,
  resolvePublicGroup,
  sendStart,
  sessionPath,
  toError,
  writeCache,
};
