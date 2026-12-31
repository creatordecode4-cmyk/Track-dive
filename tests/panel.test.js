// Runs the page of the Android bubble in headless Chromium, at the address it has inside the app.
// The phone (mic, voice, opening apps) is a fake here. android/e2e.test.js covers the real app on an emulator.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { POST } from '../api/chat.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const HOME = 'https://trackdive.vercel.app/';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser?.close());

// Like Panel.kt: own files from the APK, api/chat from the server, nothing else.
async function open({ ai, silent = false, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 360, height: 400 }, isMobile: true, hasTouch: true, ...options });
  const page = await context.newPage();
  const seen = { errors: [], outside: [], asked: [] };
  page.on('pageerror', (e) => seen.errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && seen.errors.push(m.text()));
  await context.route('**', async (route) => {
    const request = route.request();
    const name = request.url().replace(HOME, '');
    if (name === 'api/chat') {
      seen.asked.push(request.postDataJSON().messages);
      if (ai) return ai(route);
      const answer = await POST(new Request(request.url(), { method: 'POST', headers: { ...await request.allHeaders(), host: new URL(HOME).host }, body: request.postData() }));
      return route.fulfill({ status: answer.status, contentType: 'application/json', body: await answer.text() });
    }
    const folder = ['parser.js', 'config.js', 'ask.js', 'chat.css'].includes(name) ? '../' : name.startsWith('panel.') ? '../android/app/src/main/assets/' : null;
    if (folder) return route.fulfill({ contentType: TYPES[name.split('.').pop()], body: await readFile(new URL(folder + name, import.meta.url)) });
    if (name !== 'favicon.ico') seen.outside.push(request.url());
    return route.fulfill({ status: 404, body: '' });
  });
  await page.addInitScript(() => {
    window.calls = [];
    window.phone = Object.fromEntries(['speak', 'listen', 'stopListening', 'open'].map((name) => [name, (...args) => window.calls.push([name, ...args])]));
  });
  if (silent) await page.clock.install();
  await page.goto(`${HOME}panel.html`);
  const phone = (event, value = '') => page.evaluate(([e, v]) => window.fromPhone(e, v), [event, value]);
  const calls = (name) => page.evaluate((n) => window.calls.filter((c) => c[0] === n).map((c) => c.slice(1)), name);
  // Says something and waits until the panel has reacted.
  const say = async (text) => {
    if (!await page.evaluate(() => document.querySelector('#mic').classList.contains('listening'))) await page.tap('#mic');
    const replies = page.locator('#messages .assistant');
    const before = await replies.count();
    await phone('heard', text);
    await page.waitForFunction((n) => document.querySelectorAll('#messages .assistant').length > n, before);
    return replies.last();
  };
  return { page, context, seen, phone, calls, say };
}
const json = (body, status = 200) => (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

test('greets first, listens after the greeting, and shows what was heard', async () => {
  const { page, context, seen, phone, calls } = await open();
  assert.equal(await page.textContent('#messages .assistant'), 'Hey, aaj kya karna hai?');
  assert.equal(await page.textContent('#status'), '');
  assert.deepEqual(await calls('speak'), [['Hey, aaj kya karna hai?', 'hi-IN']]);
  assert.deepEqual(await calls('listen'), [], 'the mic is off while the app speaks');
  await phone('spoken');
  assert.deepEqual(await calls('listen'), [['hi-IN']]);
  assert.match(await page.textContent('#mic'), /Sun raha hoon/);
  await phone('partial', 'gmail');
  assert.equal(await page.textContent('#messages .live'), 'gmail');
  await phone('heard', 'mera gmail kholo');
  assert.equal(await page.textContent('#messages .user'), 'mera gmail kholo');
  assert.equal(await page.locator('#messages .live').count(), 0);
  assert.equal(await page.textContent('#mic'), 'Bolo');
  assert.deepEqual(await calls('open'), [['https://mail.google.com/']]);
  await phone('spoken');
  assert.equal((await calls('listen')).length, 1, 'the mic does not come back on by itself');
  assert.deepEqual(seen, { errors: [], outside: [], asked: [] });
  await context.close();
});

test('listens even when the phone never reports the end of the greeting', async () => {
  const { page, context, calls } = await open({ silent: true });
  await page.clock.fastForward(5000);
  assert.deepEqual(await calls('listen'), []);
  await page.clock.fastForward(2000);
  assert.equal((await calls('listen')).length, 1);
  await context.close();
});

test('open and search commands open at once', async () => {
  const { context, seen, calls, say } = await open();
  const expected = {
    'whatsapp kholo': 'whatsapp://send',
    'यूट्यूब खोलो': 'https://www.youtube.com/',
    'maps kholo': 'https://www.google.com/maps/',
    'youtube par lofi chalao': 'https://www.youtube.com/results?search_query=lofi',
    'google par mausam search karo': 'https://www.google.com/search?q=mausam',
    'Jaipur ka rasta dikhao': 'https://www.google.com/maps/dir/?api=1&destination=Jaipur',
  };
  for (const [text, url] of Object.entries(expected)) {
    await say(text);
    assert.deepEqual((await calls('open')).at(-1), [url], text);
  }
  assert.deepEqual([seen.asked, seen.errors], [[], []]);
  await context.close();
});

test('drafts, calls and spelled-out addresses wait for a tap', async () => {
  const { context, seen, calls, say } = await open();
  const expected = {
    'Rahul ko WhatsApp karo ki main aa raha hoon': 'https://wa.me/?text=main%20aa%20raha%20hoon',
    'Rahul ko email likho ki kal meeting hai': 'mailto:?body=kal%20meeting%20hai',
    'call 139': 'tel:139',
    'open wikipedia.org': 'https://wikipedia.org/',
  };
  let opened = 0;
  for (const [text, url] of Object.entries(expected)) {
    const reply = await say(text);
    assert.equal((await calls('open')).length, opened, `${text}: nothing opens before the tap`);
    assert.equal((await calls('speak')).at(-1)[0], await reply.locator('p').first().textContent());
    await reply.locator('button').tap();
    assert.deepEqual((await calls('open')).at(-1), [url]);
    opened += 1;
  }
  assert.deepEqual(seen.asked, []);
  await context.close();
});

test('calculator results and incomplete commands are spoken and open nothing', async () => {
  const { context, calls, say } = await open();
  for (const [text, reply] of [['25 into 4', /= 100$/], ['call mummy', /poora number/]]) {
    assert.match(await (await say(text)).textContent(), reply);
    assert.match((await calls('speak')).at(-1)[0], reply);
  }
  assert.deepEqual(await calls('open'), []);
  await context.close();
});

test('everything else goes through the real server function, whose origin check accepts the app', async (t) => {
  process.env.GEMINI_API_KEY = 'test-key-not-real';
  t.after(() => { delete process.env.GEMINI_API_KEY; });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ candidates: [{ content: { parts: [{ text: '{"reply":"Chai stall kholo.","action":{"type":"youtube","query":"chai business"}}' }] } }] }));
  const { page, context, seen, calls, say } = await open();
  await say('9876543210 ko whatsapp karo ki secret');
  const reply = await say('koi business idea do');
  assert.match(await reply.textContent(), /^Chai stall kholo\.YouTube par search khulega/);
  assert.deepEqual((await calls('speak')).at(-1), ['Chai stall kholo.', 'hi-IN']);
  assert.deepEqual(await calls('open'), [], 'what the AI suggests waits for a tap');
  assert.deepEqual(seen.asked, [[{ role: 'user', text: 'koi business idea do' }]], 'the WhatsApp command stays on the phone');
  await reply.locator('button').tap();
  assert.deepEqual(await calls('open'), [['https://www.youtube.com/results?search_query=chai%20business']]);
  assert.ok(await page.isEnabled('#mic'));
  assert.deepEqual([seen.outside, seen.errors], [[], []]);
  await context.close();
});

test('AI problems are explained, and nothing the AI writes becomes a link or HTML', async () => {
  let ai = json({ error: 'no_key' }, 503);
  const { context, seen, calls, say } = await open({ ai: (route) => ai(route) });
  assert.match(await (await say('hello')).textContent(), /AI abhi set up nahi hai/);
  const question = await say('startup kya hota hai');
  assert.match(await question.textContent(), /AI abhi set up nahi hai.*Google/s);
  assert.equal(await question.locator('button').count(), 1, 'Google is the fallback for questions');
  ai = (route) => route.abort();
  assert.match(await (await say('hello')).textContent(), /Internet nahi/);
  ai = json({ reply: '<img src=x onerror=alert(1)>', action: { type: 'open', query: 'https://evil.example' } });
  const reply = await say('hello');
  assert.match(await reply.textContent(), /^<img/);
  assert.equal(await reply.locator('img, button').count(), 0);
  assert.deepEqual([await calls('open'), seen.outside, seen.errors], [[], [], []]);
  await context.close();
});

test('mic problems are explained, late results are ignored, and the mic works again', async () => {
  const { page, context, seen, phone, calls } = await open();
  await phone('spoken');
  for (const [code, message] of [['2', /Internet/], ['7', /Samajh nahi/], ['9', /permission/], ['12', /bhasha/], ['none', /Google app/], ['99', /dikkat/]]) {
    await phone('micError', code);
    assert.match(await page.textContent('#status'), message, code);
    assert.equal(await page.textContent('#mic'), 'Bolo');
    await page.tap('#mic');
    assert.equal(await page.textContent('#status'), '');
  }
  await page.tap('#mic');
  assert.equal((await calls('stopListening')).length, 1);
  await phone('heard', '');
  assert.match(await page.textContent('#status'), /Samajh nahi/);
  await phone('partial', 'late');
  await phone('heard', 'gmail kholo');
  assert.equal(await page.locator('#messages .user').count(), 0);
  await phone('cannotOpen');
  assert.match(await page.textContent('#status'), /nahi khula/);
  assert.deepEqual([await calls('open'), seen.errors], [[], []]);
  await context.close();
});

test('the language is used and remembered', async () => {
  const { page, context, calls } = await open();
  await page.tap('label:has([value="en-IN"])');
  await page.tap('#mic');
  assert.deepEqual(await calls('listen'), [['en-IN']]);
  await page.reload();
  assert.deepEqual(await calls('speak'), [['Hey, aaj kya karna hai?', 'en-IN']]);
  await context.close();
});

test('fits a small phone in light and dark mode, with large touch targets', async () => {
  for (const colorScheme of ['light', 'dark']) {
    const { page, context, say } = await open({ colorScheme, viewport: { width: 320, height: 300 } });
    const last = await say('Rahul ko WhatsApp karo ki main aa raha hoon');
    const small = await page.evaluate(() => [...document.querySelectorAll('button, label')].filter((e) => e.offsetHeight < 44 || e.offsetWidth < 44).map((e) => e.outerHTML));
    assert.deepEqual(small, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const [reply, mic] = await Promise.all([last.locator('button').boundingBox(), page.locator('#mic').boundingBox()]);
    assert.ok(reply.y >= 0 && reply.y + reply.height <= mic.y && mic.y + mic.height <= 300, 'newest button and mic are visible');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/panel-${colorScheme}.png` });
    await context.close();
  }
});
