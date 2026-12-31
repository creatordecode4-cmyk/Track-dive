// Tests api/chat.js with a mocked Gemini. The real Gemini service is NOT covered.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../api/chat.js';
import { MAX_MESSAGES, MAX_TEXT } from '../config.js';
import { ACTION_TYPES, buildAction } from '../parser.js';

const KEY = 'test-key-not-real';
let sent, logged, ip = 0;
const user = (text) => ({ role: 'user', text });
const assistant = (text) => ({ role: 'assistant', text });
const gemini = (text, extra = {}) => Response.json({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }], ...extra });
const mock = (answer) => {
  globalThis.fetch = async (url, options) => { sent.push({ url, options, body: JSON.parse(options.body) }); return answer(options); };
};

beforeEach(() => {
  process.env.GEMINI_API_KEY = KEY;
  [sent, logged] = [[], []];
  console.error = (...parts) => logged.push(parts.join(' '));
  mock(() => gemini('{"reply":"Namaste!"}'));
});

async function ask(body = { messages: [user('hello')] }, headers = {}) {
  const response = await POST(new Request('https://app.example/api/chat', {
    method: 'POST',
    headers: { host: 'app.example', origin: 'https://app.example', 'x-forwarded-for': `10.0.0.${++ip}`, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
  return { status: response.status, body: await response.json() };
}

test('sends the documented request and returns the reply', async () => {
  const result = await ask({ messages: [user('hello'), assistant('Namaste'), user('idea do')] });
  assert.deepEqual(result, { status: 200, body: { reply: 'Namaste!', action: null } });
  const [{ url, options, body }] = sent;
  assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-[\w.-]+:generateContent$/);
  assert.equal(options.headers['x-goog-api-key'], KEY);
  assert.ok(options.signal, 'has a timeout');
  assert.deepEqual(body.contents, [
    { role: 'user', parts: [{ text: 'hello' }] }, { role: 'model', parts: [{ text: 'Namaste' }] }, { role: 'user', parts: [{ text: 'idea do' }] },
  ]);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(body.generationConfig.responseSchema.properties.action.properties.type.enum, ACTION_TYPES);
  assert.match(body.systemInstruction.parts[0].text, /cannot control other apps/);
});

test('passes on known actions and drops the rest', async () => {
  mock(() => gemini('{"reply":"ok","action":{"type":"youtube","query":"lofi"}}'));
  const { body } = await ask();
  assert.deepEqual(body.action, { type: 'youtube', query: 'lofi' });
  assert.ok(buildAction(body.action.type, body.action.query).url);
  for (const action of ['{"type":"call","query":"139"}', '{"type":"url","query":"https://evil.example"}', '{"type":"google"}', '{"type":"google","query":" "}', '"google"', '[]', 'null']) {
    mock(() => gemini(`{"reply":"ok","action":${action}}`));
    assert.deepEqual((await ask()).body, { reply: 'ok', action: null }, action);
  }
});

test('ignores thinking parts', async () => {
  mock(() => Response.json({ candidates: [{ content: { parts: [{ thought: true, text: 'hmm' }, { text: '{"reply":' }, { text: '"ok"}' }] } }] }));
  assert.equal((await ask()).body.reply, 'ok');
});

test('without a key it says so and does not call Gemini', async () => {
  for (const key of [undefined, '', '  ']) {
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
    assert.deepEqual(await ask(), { status: 503, body: { error: 'no_key' } });
  }
  assert.equal(sent.length, 0);
});

test('bad answers and errors from Gemini become clear codes', async () => {
  const network = () => { throw new TypeError('fetch failed'); };
  const timeout = () => { throw new DOMException('slow', 'TimeoutError'); };
  for (const [name, answer, status, error] of [
    ['not JSON', () => gemini('hello'), 502, 'ai_error'],
    ['cut off JSON', () => gemini('{"reply":"hel'), 502, 'ai_error'],
    ['no reply', () => gemini('{"action":null}'), 502, 'ai_error'],
    ['empty reply', () => gemini('{"reply":" "}'), 502, 'ai_error'],
    ['reply is not text', () => gemini('{"reply":{"a":1}}'), 502, 'ai_error'],
    ['null', () => gemini('null'), 502, 'ai_error'],
    ['no candidates', () => Response.json({}), 502, 'ai_error'],
    ['not JSON at all', () => new Response('<html>'), 502, 'ai_error'],
    ['blocked question', () => Response.json({ promptFeedback: { blockReason: 'SAFETY' } }), 422, 'blocked'],
    ['blocked answer', () => Response.json({ candidates: [{ finishReason: 'SAFETY' }] }), 422, 'blocked'],
    ['free limit used up', () => new Response('{}', { status: 429 }), 503, 'quota'],
    ['wrong key', () => new Response('{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}', { status: 400 }), 502, 'bad_key'],
    ['key not allowed', () => new Response('{}', { status: 403 }), 502, 'bad_key'],
    ['bad request', () => new Response('{}', { status: 400 }), 502, 'ai_error'],
    ['unknown model', () => new Response('{}', { status: 404 }), 502, 'ai_error'],
    ['server error', () => new Response('oops', { status: 500 }), 502, 'ai_error'],
    ['network', network, 502, 'ai_error'],
    ['timeout', timeout, 504, 'timeout'],
  ]) {
    mock(answer);
    assert.deepEqual(await ask(), { status, body: { error } }, name);
  }
});

test('the key and the messages never reach the answer or the logs', async () => {
  for (const answer of [() => new Response(`bad ${KEY}`, { status: 400 }), () => { throw new Error(`secret-text ${KEY}`); }, () => gemini('secret-text')]) {
    mock(answer);
    const { body } = await ask({ messages: [user('secret-text')] });
    assert.doesNotMatch(JSON.stringify(body) + logged.join(), new RegExp(`${KEY}|secret-text`));
  }
  assert.equal(logged.length, 3);
  assert.doesNotMatch(sent[0].url, new RegExp(KEY));
});

test('only our own site may ask', async () => {
  for (const origin of ['https://evil.example', 'https://app.example.evil.example', 'null', 'x']) {
    assert.deepEqual(await ask(undefined, { origin }), { status: 403, body: { error: 'forbidden' } }, origin);
  }
  const response = await POST(new Request('https://app.example/api/chat', { method: 'POST', headers: { host: 'app.example' }, body: '{}' }));
  assert.equal(response.status, 403, 'no origin');
  assert.equal(sent.length, 0);
});

test('limits length, history and shape', async () => {
  const many = (n) => Array.from({ length: n }, (_, i) => (i % 2 ? assistant('a') : user('u')));
  for (const body of [
    '', 'x', 'null', '[]', '{}', { messages: 'x' }, { messages: [] }, { messages: [null] }, { messages: [user('')] }, { messages: [user(' ')] },
    { messages: [user(5)] }, { messages: [{ role: 'system', text: 'x' }, user('x')] }, { messages: [user('x'), assistant('y')] },
    { messages: [user('x'.repeat(MAX_TEXT + 1))] }, { messages: many(MAX_MESSAGES + 1) }, ' '.repeat(1e6),
  ]) assert.deepEqual(await ask(body), { status: 400, body: { error: 'bad_request' } }, JSON.stringify(body).slice(0, 60));
  assert.equal(sent.length, 0);
  assert.equal((await ask({ messages: many(MAX_MESSAGES - 1) })).status, 200);
  assert.equal((await ask({ messages: [user('x'.repeat(MAX_TEXT))] })).status, 200);
  await ask({ messages: [assistant('cut'), user('hi')] });
  assert.equal(sent.at(-1).body.contents[0].role, 'user', 'starts with a user message');
});

test('10 questions a minute for each visitor', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  const visitor = { 'x-forwarded-for': '192.0.2.1' };
  for (let i = 0; i < 10; i++) assert.equal((await ask(undefined, visitor)).status, 200);
  assert.deepEqual(await ask(undefined, visitor), { status: 429, body: { error: 'too_many' } });
  assert.equal((await ask(undefined, { 'x-forwarded-for': '192.0.2.2' })).status, 200);
  t.mock.timers.tick(60000);
  assert.equal((await ask(undefined, visitor)).status, 200);
  assert.equal(sent.length, 12);
});
