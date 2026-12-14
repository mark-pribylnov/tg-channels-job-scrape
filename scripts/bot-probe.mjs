// The bot side of the services check: send /start through the one existing
// session and turn the answer into a plain result. All MTProto calls arrive as
// `api`, so tests pass a fake and never touch the user's account.
import { connect, createClientApi, floodWaitSeconds, friendlyError } from './telegram-client.mjs';

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MAX_RETRIES = 3;
const MAX_ATTEMPTS = 2;

function createBotProbe({
  api,
  sleep = defaultSleep,
  maxRetries = MAX_RETRIES,
  maxAttempts = MAX_ATTEMPTS,
  timeoutMs = 4000,
  pollMs = 500,
} = {}) {
  if (!api) throw new Error('нет клиента MTProto');

  // Only the failing send is retried, at most MAX_RETRIES times, with the
  // invite reader's FLOOD_WAIT rule: wait the seconds Telegram asked for.
  async function sendOnce(handle) {
    for (let retry = 0; ; retry++) {
      try {
        return await api.sendStart(handle, { sleep, timeoutMs, pollMs });
      } catch (error) {
        const seconds = floodWaitSeconds(error);
        if (seconds === null) throw error;
        if (retry >= maxRetries) throw new Error(`Telegram просит подождать ${seconds} с`);
        await sleep(seconds * 1000);
      }
    }
  }

  async function probe(handle) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const reply = await sendOnce(handle);
      if (reply) return { answered: true, method: 'session', ...reply };
    }
    return {
      answered: false,
      method: 'session',
      reason: `бот не ответил на /start после ${maxAttempts} попыток`,
    };
  }

  return { probe };
}

// The production wiring. A missing, expired or unauthorised session is not an
// exception for the caller: it becomes a documented reason on the result.
async function createSessionBotProbe({ env = process.env } = {}) {
  let api = null;
  let unavailable = null;
  try {
    const client = await connect({ env });
    api = createClientApi(client);
  } catch (error) {
    unavailable = friendlyError(error);
  }
  const bot = api ? createBotProbe({ api }) : null;
  return {
    probe: async (handle) => {
      if (!bot) return { answered: null, method: 'session', reason: unavailable ?? 'нет клиента MTProto' };
      try {
        return await bot.probe(handle);
      } catch (error) {
        return { answered: null, method: 'session', reason: friendlyError(error) };
      }
    },
    close: async () => {
      if (api) await api.disconnect();
    },
  };
}

export { createBotProbe, createSessionBotProbe };
