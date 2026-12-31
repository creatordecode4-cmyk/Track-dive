// Asks our own server. Shared by the chat page and the Android bubble.
import { MAX_MESSAGES, MAX_TEXT } from './config.js';
import { buildAction } from './parser.js';

const ERRORS = {
  no_key: 'AI abhi set up nahi hai, isliye baatcheet nahi ho sakti. Commands chalte hain.',
  bad_key: 'AI ki key kaam nahi kar rahi. App ke owner ko Vercel me key check karni hogi.',
  quota: 'AI ki free limit abhi khatam ho gayi hai. Thodi der baad try karo.',
  too_many: 'Bahut jaldi-jaldi messages aa gaye. Ek minute ruk kar try karo.',
  timeout: 'AI ne time par jawab nahi diya. Dobara try karo.',
  blocked: 'Is baat ka jawab AI nahi de sakti. Alag tarah se poocho.',
  offline: 'Internet nahi chal raha. Connection check karke dobara try karo.',
  ai_error: 'AI se jawab nahi mila. Thodi der baad try karo.',
};

// Throws an Error whose message is a key of ERRORS.
async function askAI(chat, signal) {
  // Commands handled on the phone are never sent: they may hold names, numbers or private messages.
  const messages = chat.filter((m) => m.ai).slice(-MAX_MESSAGES).map(({ role, text }) => ({ role, text: text.slice(0, MAX_TEXT) }));
  let response;
  try {
    response = await fetch('api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages }), signal });
  } catch (error) {
    throw new Error(error.name === 'AbortError' ? 'timeout' : 'offline');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || typeof body?.reply !== 'string') throw new Error(body?.error ?? 'ai_error');
  return body;
}

// The next assistant message. Problems become a message in plain words, never an exception.
// result is what parse() returned for the question. "failed: true" means there is not even a link to offer.
export async function answer(result, chat, controller) {
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const { reply, action } = await askAI(chat, controller.signal);
    const built = buildAction(action?.type, action?.query);
    return { role: 'assistant', text: reply, note: built?.say, url: built?.url, ai: true };
  } catch (error) {
    const why = ERRORS[error.message] ?? ERRORS.ai_error;
    return result.guess ? { role: 'assistant', text: `${why}\n${result.say}`, url: result.url } : { role: 'assistant', text: why, failed: true };
  } finally {
    clearTimeout(timer);
  }
}
