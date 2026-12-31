// Vercel Function for POST /api/chat. The only place that knows the Gemini key.
// Never log messages or the key here.
import { APP_NAME, MAX_MESSAGES, MAX_TEXT } from '../config.js';
import { ACTION_TYPES } from '../parser.js';

const MODEL = 'gemini-3.5-flash-lite';
const TIMEOUT_MS = 20000;
const PER_MINUTE = 10;

const rules = () => `You are ${APP_NAME}, a friendly chat assistant for people in India who only have a phone.
Today is ${new Date().toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' })}.
- Reply in the language and script of the user's last message: Hindi, English or Hinglish. Keep it short, usually 1 to 4 sentences, in plain text without markdown.
- You can only talk and suggest one link, which the app shows as a button. The user taps it. Ask for the tap in the user's own language (Hinglish: "neeche button dabao"), never say that something is opened, sent, called or done.
- You cannot control other apps, send messages, make calls, set alarms, or read email, contacts, files or screens. Say so honestly when asked.
- You have no internet access. Do not guess live facts such as weather, news, prices or results. Suggest a google action instead. Say when you are not sure.
- For medical, legal or money questions, give general information and suggest a qualified person.
- Never ask for passwords, OTPs, bank or ID details.
Add "action" only when a link really helps. Never write a web address. Action types and what "query" means:
youtube, google: search words. maps: a place to find. directions: the destination.
whatsapp, email: the full message text to draft. open: one app name, such as gmail, whatsapp, youtube, maps, instagram or flipkart.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    reply: { type: 'STRING' },
    action: {
      type: 'OBJECT',
      nullable: true,
      properties: { type: { type: 'STRING', enum: ACTION_TYPES }, query: { type: 'STRING' } },
      required: ['type', 'query'],
    },
  },
  required: ['reply'],
};

const fail = (status, error) => Response.json({ error }, { status });

// shortcut: counted in the memory of one server copy, so a restart or a second copy starts again at zero.
// Add a Vercel Firewall rate limit rule for a real limit (see README).
const visits = new Map();
function tooMany(ip) {
  const minute = Math.floor(Date.now() / 60000);
  if (visits.size > 5000) visits.clear();
  const seen = visits.get(ip);
  const count = seen?.minute === minute ? seen.count + 1 : 1;
  visits.set(ip, { minute, count });
  return count > PER_MINUTE;
}

const isMessage = (m) => ['user', 'assistant'].includes(m?.role) && typeof m.text === 'string' && m.text.trim() && m.text.length <= MAX_TEXT;

// Returns the messages, or null when the request is not exactly what our own page sends.
async function readMessages(request) {
  try {
    const body = await request.text();
    if (body.length > MAX_MESSAGES * MAX_TEXT * 2) return null;
    const { messages } = JSON.parse(body);
    const ok = Array.isArray(messages) && messages.length <= MAX_MESSAGES && messages.every(isMessage) && messages.at(-1)?.role === 'user';
    return ok ? messages.slice(messages.findIndex((m) => m.role === 'user')) : null;
  } catch {
    return null;
  }
}

function sameSite(request) {
  const origin = request.headers.get('origin');
  return URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
}

export async function POST(request) {
  if (!sameSite(request)) return fail(403, 'forbidden');
  if (tooMany(request.headers.get('x-forwarded-for') ?? 'unknown')) return fail(429, 'too_many');
  const messages = await readMessages(request);
  if (!messages) return fail(400, 'bad_request');
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return fail(503, 'no_key');

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: rules() }] },
        contents: messages.map(({ role, text }) => ({ role: role === 'user' ? 'user' : 'model', parts: [{ text: text.toWellFormed() }] })),
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, maxOutputTokens: 2000 },
      }),
    });
    if (!response.ok) {
      console.error('Gemini answered with status', response.status);
      if (response.status === 429) return fail(503, 'quota');
      const badKey = [401, 403].includes(response.status) || (response.status === 400 && (await response.text()).includes('API_KEY_INVALID'));
      return fail(502, badKey ? 'bad_key' : 'ai_error');
    }

    const { candidates, promptFeedback } = await response.json();
    if (promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(candidates?.[0]?.finishReason)) return fail(422, 'blocked');
    const answer = JSON.parse(candidates[0].content.parts.filter((part) => !part.thought).map((part) => part.text ?? '').join(''));
    if (typeof answer?.reply !== 'string' || !answer.reply.trim()) throw new TypeError('no reply');
    const { type, query } = answer.action ?? {};
    const action = ACTION_TYPES.includes(type) && typeof query === 'string' && query.trim() ? { type, query } : null;
    return Response.json({ reply: answer.reply.trim(), action });
  } catch (error) {
    // Only the kind of error: its message could contain what the user wrote.
    console.error('Gemini request failed:', error.name);
    return error.name === 'TimeoutError' ? fail(504, 'timeout') : fail(502, 'ai_error');
  }
}
