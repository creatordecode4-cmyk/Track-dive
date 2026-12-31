// Runs the real page in headless Chromium at phone size. Needs Playwright.
// The microphone, the voice and the AI answers here are fakes: the real ones are NOT covered.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createPrivateKey } from 'node:crypto';
import { createRequire } from 'node:module';
import { APP_NAME, MAX_MESSAGES, MAX_TEXT } from '../config.js';
import { serve } from './serve.js';

const { chromium } = createRequire(import.meta.url)('playwright');
let server, browser, base;

before(async () => {
  ({ server, base } = await serve());
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

// speech: 'fake' installs a scripted recogniser, 'none' removes the API. ai: answers instead of api/chat.
async function open({ speech = 'fake', width = 360, ai, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true, ...options });
  const page = await context.newPage();
  const seen = { errors: [], outside: [], asked: [] };
  page.on('pageerror', (e) => seen.errors.push(String(e)));
  // The browser itself logs every failed answer of the server; those are expected here.
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && seen.errors.push(m.text()));
  await context.route((url) => url.origin !== new URL(base).origin, (route) => {
    seen.outside.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/html', body: 'outside' });
  });
  page.on('request', (r) => { if (r.url().endsWith('/api/chat')) seen.asked.push(r.postDataJSON().messages); });
  if (ai) await context.route('**/api/chat', ai);
  await page.addInitScript((mode) => {
    window.said = [];
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    Object.defineProperty(window, 'speechSynthesis', { value: { speak: (u) => window.said.push([u.lang, u.text]), cancel: () => window.said.push('stop') } });
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    if (mode === 'none') return;
    window.webkitSpeechRecognition = class extends EventTarget {
      constructor() { super(); window.mic = this; }
      start() { if (window.micBusy) throw new DOMException('busy', 'InvalidStateError'); this.started = true; }
      stop() { this.finish(); }
      say(...parts) {
        const event = new Event('result');
        event.results = parts.map((transcript) => [{ transcript }]);
        this.dispatchEvent(event);
      }
      fail(error) { this.dispatchEvent(Object.assign(new Event('error'), { error })); this.finish(); }
      finish() { this.dispatchEvent(new Event('end')); }
    };
  }, speech);
  await page.goto(base);
  return { page, context, seen };
}

const json = (body, status = 200) => (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
// Sends a message and waits for the reply. Returns the last assistant bubble.
async function say(page, text) {
  const replies = page.locator('#messages .assistant');
  const before = await replies.count();
  await page.fill('#command', text);
  await page.tap('#send');
  await page.waitForFunction((n) => document.querySelectorAll('#messages .assistant').length > n, before);
  return replies.last();
}
const href = (bubble) => bubble.locator('a').getAttribute('href');

test('first screen: name, greeting, 4 suggestions, note and input', async () => {
  const { page, context, seen } = await open();
  assert.equal(await page.title(), APP_NAME);
  assert.equal(await page.textContent('h1'), APP_NAME);
  assert.ok(await page.isVisible('#new-chat'));
  assert.ok(await page.isVisible('#greeting'));
  assert.deepEqual(await page.locator('#chips button').allTextContents(), ['Gmail kholo', 'WhatsApp kholo', 'Jaipur ka rasta', 'Koi business idea do']);
  assert.ok(await page.isHidden('#past'));
  assert.match(await page.innerText('#note'), /apne products sudhaar.*Password, bank ya ID/);
  assert.match(await page.innerText('main'), /server par bhej sakta hai/);
  for (const id of ['more', 'command', 'mic', 'send']) assert.ok(await page.isVisible(`#${id}`), id);
  assert.deepEqual(seen, { errors: [], outside: [], asked: [] });
  await context.close();
});

test('a command is answered at once without AI, and waits for a tap', async () => {
  const { page, context, seen } = await open();
  const reply = await say(page, 'youtube par lofi chalao');
  assert.equal(await page.textContent('#messages .user'), 'youtube par lofi chalao');
  assert.match(await reply.textContent(), /YouTube.*"lofi"/);
  assert.equal(await page.inputValue('#command'), '');
  assert.ok(await page.isHidden('#empty'));
  await page.waitForTimeout(300);
  assert.deepEqual(seen.outside, [], 'nothing may open before the tap');
  assert.equal(context.pages().length, 1);

  const [popup] = await Promise.all([context.waitForEvent('page'), reply.locator('a').tap()]);
  await popup.waitForLoadState();
  assert.equal(popup.url(), 'https://www.youtube.com/results?search_query=lofi');
  assert.equal(await popup.evaluate(() => window.opener), null);
  assert.deepEqual(seen.asked, []);
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('my messages are on the right, replies on the left, newest in view', async () => {
  const { page, context } = await open();
  for (let i = 1; i <= 12; i++) await say(page, `${i} + 1`);
  const [mine, reply, chat] = await Promise.all(['#messages .user:nth-last-child(2)', '#messages .assistant:last-child', '#chat'].map((s) => page.locator(s).boundingBox()));
  assert.ok(mine.x + mine.width > chat.x + chat.width - 20 && mine.x > 180);
  assert.ok(reply.x < 20);
  assert.ok(reply.y >= chat.y && reply.y + reply.height <= chat.y + chat.height, 'the newest reply is visible');
  await context.close();
});

test('incomplete commands and calculator results have no open button', async () => {
  const { page, context, seen } = await open();
  for (const [text, expected] of [['call mummy', /poora number/], ['25 into 4', /= 100$/]]) {
    const reply = await say(page, text);
    assert.match(await reply.textContent(), expected);
    assert.equal(await reply.locator('a').count(), 0, text);
  }
  await page.fill('#command', '   ');
  await page.tap('#send');
  assert.equal(await page.locator('#messages li').count(), 4, 'an empty message is not sent');
  assert.deepEqual(seen.asked, []);
  await context.close();
});

test('phone, WhatsApp and email commands only prepare a link', async () => {
  const { page, context, seen } = await open();
  assert.equal(await href(await say(page, 'call 9876543210')), 'tel:+919876543210');
  assert.equal(await href(await say(page, '9876543210 ko whatsapp karo ki kal milte hain')), 'https://wa.me/919876543210?text=kal%20milte%20hain');
  const mail = await say(page, 'Rahul ko email likho ki kal meeting hai');
  assert.equal(await href(mail), 'mailto:?body=kal%20meeting%20hai');
  assert.equal(await mail.locator('a').getAttribute('target'), '_self');
  assert.deepEqual([seen.outside, seen.asked], [[], []]);
  await context.close();
});

test('AI chat: sends only the AI conversation, shows the reply and an action button', async () => {
  const answers = [{ reply: 'Chai ka stall kholo.', action: null }, { reply: 'Yeh dekho, button dabao.', action: { type: 'youtube', query: 'chai business' } }];
  const { page, context, seen } = await open({ ai: (route) => json(answers.shift())(route) });
  await say(page, '9876543210 ko whatsapp karo ki secret');
  let reply = await say(page, 'Koi business idea do');
  assert.equal(await reply.textContent(), 'Chai ka stall kholo.');
  reply = await say(page, 'aur batao');
  assert.match(await reply.textContent(), /button dabao\..*YouTube par search khulega: "chai business"/);
  assert.equal(await href(reply), 'https://www.youtube.com/results?search_query=chai%20business');
  assert.deepEqual(seen.asked.at(-1), [
    { role: 'user', text: 'Koi business idea do' }, { role: 'assistant', text: 'Chai ka stall kholo.' }, { role: 'user', text: 'aur batao' },
  ], 'the WhatsApp command stays on the phone');
  assert.deepEqual([seen.outside, seen.errors], [[], []]);
  await context.close();
});

test('AI answers are plain text, and only known actions get a link', async () => {
  const action = { type: 'open', query: 'https://evil.example' };
  const { page, context, seen } = await open({ ai: (route) => json({ reply: '<img src=x onerror=alert(1)> [x](https://evil.example)', action })(route) });
  for (const next of [{ type: 'url', query: 'https://evil.example' }, { type: 'open', query: 'javascript:alert(1)' }, 'https://evil.example', null]) {
    const reply = await say(page, 'hello');
    assert.match(await reply.textContent(), /^<img src=x/);
    assert.equal(await reply.locator('a, img').count(), 0);
    if (next && typeof next === 'object') Object.assign(action, next);
  }
  const typed = await say(page, 'search <img src=x onerror=alert(1)>');
  assert.equal(await page.locator('#messages img').count(), 0);
  assert.match(await typed.textContent(), /<img/);
  assert.deepEqual([seen.outside, seen.errors], [[], []]);
  await context.close();
});

test('AI history is limited to what the server accepts', async () => {
  const { page, context, seen } = await open({ ai: json({ reply: 'ok '.repeat(600), action: null }) });
  assert.equal(await page.getAttribute('#command', 'maxlength'), String(MAX_TEXT));
  for (let i = 0; i < 7; i++) await say(page, `hello ${i}`);
  const last = seen.asked.at(-1);
  assert.equal(last.length, MAX_MESSAGES);
  assert.equal(last.at(-1).text, 'hello 6');
  assert.ok(last.every((m) => m.text.length <= MAX_TEXT));
  await context.close();
});

test('the real server function without a key: says so, and commands still work', async () => {
  delete process.env.GEMINI_API_KEY;
  const { page, context, seen } = await open();
  const reply = await say(page, 'petrol pump kidhar');
  assert.match(await reply.textContent(), /AI abhi set up nahi hai.*Commands chalte hain/);
  const suggestions = reply.locator('button');
  assert.equal(await suggestions.count(), 3);
  assert.equal(await suggestions.first().textContent(), 'petrol pump near me');
  await suggestions.first().tap();
  assert.match(await page.locator('#messages .assistant').last().textContent(), /Google Maps/);
  const question = await say(page, 'startup kya hota hai');
  assert.match(await question.textContent(), /AI abhi set up nahi hai/);
  assert.equal(await href(question), 'https://www.google.com/search?q=startup%20kya%20hota%20hai', 'Google is the fallback for questions');
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('the page and the real server function understand each other', async (t) => {
  process.env.GEMINI_API_KEY = 'test-key-not-real';
  t.after(() => { delete process.env.GEMINI_API_KEY; });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ candidates: [{ content: { parts: [{ text: '{"reply":"Namaste!","action":{"type":"open","query":"gmail"}}' }] } }] }));
  const { page, context } = await open();
  const reply = await say(page, 'hello');
  assert.match(await reply.textContent(), /^Namaste!/);
  assert.equal(await href(reply), 'https://mail.google.com/');
  await context.close();
});

test('AI errors are explained in plain words and the next message works', async () => {
  let answer;
  const { page, context, seen } = await open({ ai: (route) => answer(route) });
  for (const [next, expected] of [
    [json({ error: 'quota' }, 503), /free limit/], [json({ error: 'too_many' }, 429), /Ek minute/], [json({ error: 'timeout' }, 504), /time par/],
    [json({ error: 'blocked' }, 422), /Alag tarah/], [json({ error: 'bad_key' }, 502), /key check/], [json({ error: 'ai_error' }, 502), /jawab nahi mila/],
    [json({ error: 'something new' }, 500), /jawab nahi mila/], [(route) => route.fulfill({ status: 404, body: '<html>' }), /jawab nahi mila/],
    [(route) => route.fulfill({ status: 200, body: 'not json' }), /jawab nahi mila/], [json({ reply: 5 }), /jawab nahi mila/], [json(null), /jawab nahi mila/],
    [(route) => route.abort(), /Internet nahi/],
  ]) {
    answer = next;
    assert.match(await (await say(page, 'hello')).textContent(), expected);
    assert.ok(await page.isEnabled('#send'));
    assert.equal(await page.textContent('#thinking'), '');
  }
  answer = json({ reply: 'Namaste!', action: null });
  assert.equal(await (await say(page, 'hello')).textContent(), 'Namaste!');
  assert.ok(seen.asked.at(-1).every((m) => m.role === 'user'), 'error messages are not sent to the AI');
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('while waiting: one question at a time, and a new chat stops it', async () => {
  let release;
  const { page, context, seen } = await open({ ai: async (route) => { await new Promise((done) => { release = done; }); await json({ reply: 'late', action: null })(route).catch(() => {}); } });
  await page.fill('#command', 'hello');
  await page.tap('#send');
  assert.match(await page.textContent('#thinking'), /Jawab aa raha/);
  assert.ok(await page.isDisabled('#send'));
  await page.fill('#command', 'second');
  await page.press('#command', 'Enter');
  assert.equal(await page.inputValue('#command'), 'second', 'typed text is kept');
  await page.tap('#new-chat');
  await page.waitForFunction(() => !document.querySelector('#send').disabled);
  release();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#messages li').count(), 0, 'the late answer is not shown in the new chat');
  assert.equal(seen.asked.length, 1);
  await context.close();
});

test('a question stops after 25 seconds', async () => {
  const { page, context } = await open({ ai: () => {} });
  await page.clock.install();
  await page.reload();
  await page.fill('#command', 'hello');
  await page.tap('#send');
  await page.clock.fastForward(26000);
  await page.waitForSelector('#messages .assistant');
  assert.match(await page.textContent('#messages .assistant'), /time par jawab nahi/);
  await context.close();
});

test('chats are saved on this phone, can be reopened, and deleted', async () => {
  const { page, context, seen } = await open();
  await page.evaluate(() => localStorage.setItem('history', '["old"]'));
  await say(page, '1 + 1');
  await page.reload();
  assert.equal(await page.evaluate(() => localStorage.getItem('history')), null, 'the old list is removed');
  assert.equal(await page.textContent('#messages .user'), '1 + 1');
  await page.tap('#new-chat');
  assert.equal(await page.locator('#messages li').count(), 0);
  await say(page, 'gmail kholo');
  await page.tap('#new-chat');
  assert.deepEqual(await page.locator('#past-list button').allTextContents(), ['gmail kholo', '1 + 1']);
  await page.locator('#past-list button').last().tap();
  assert.equal(await page.textContent('#messages .user'), '1 + 1');
  await say(page, '2 + 2');
  await page.tap('#new-chat');
  assert.deepEqual(await page.locator('#past-list button').allTextContents(), ['1 + 1', 'gmail kholo']);

  page.once('dialog', (d) => d.dismiss());
  await page.tap('#delete-chats');
  assert.equal(await page.locator('#past-list button').count(), 2);
  page.once('dialog', (d) => d.accept());
  await page.tap('#delete-chats');
  assert.ok(await page.isHidden('#past'));
  await page.reload();
  assert.ok(await page.isHidden('#past'));
  assert.equal(await page.evaluate(() => localStorage.getItem('chats')), '[]');
  assert.deepEqual([seen.outside, seen.asked, seen.errors], [[], [], []]);
  await context.close();
});

test('broken, tampered or blocked storage does not stop the app', async () => {
  const { page, context, seen } = await open();
  for (const value of ['{broken', '5', '[5,[],[{"role":"user"}],[{"role":"assistant","text":"x","url":"javascript:alert(1)"}]]']) {
    await page.evaluate((v) => localStorage.setItem('chats', v), value);
    await page.reload();
    assert.ok(await page.isHidden('#past'), value);
    assert.match(await (await say(page, '1 + 1')).textContent(), /= 2$/);
  }
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
  await page.reload();
  assert.match(await (await say(page, '1 + 1')).textContent(), /= 2$/);
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('the + sheet has 5 shortcuts and closes', async () => {
  const { page, context, seen } = await open();
  await page.tap('#more');
  assert.ok(await page.isVisible('#sheet'));
  const links = page.locator('#shortcuts a');
  assert.deepEqual(await links.allTextContents(), ['Gmail', 'WhatsApp', 'YouTube', 'Maps', 'Search']);
  assert.deepEqual(await links.evaluateAll((all) => all.map((a) => a.getAttribute('href'))), [
    'https://mail.google.com/', 'whatsapp://send', 'https://www.youtube.com/', 'https://www.google.com/maps/', 'https://www.google.com/',
  ]);
  await page.tap('#sheet button');
  assert.ok(await page.isHidden('#sheet'));
  await page.tap('#more');
  await page.touchscreen.tap(180, 40);
  assert.ok(await page.isHidden('#sheet'), 'a tap outside closes it');
  await page.tap('#more');
  const [popup] = await Promise.all([context.waitForEvent('page'), links.first().tap()]);
  await popup.waitForLoadState();
  assert.equal(popup.url(), 'https://mail.google.com/');
  assert.ok(await page.isHidden('#sheet'));
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('mic: language, live text in the box, stop, then send', async () => {
  const { page, context, seen } = await open();
  await page.tap('#mic');
  assert.equal(await page.evaluate(() => window.mic.lang), 'hi-IN');
  assert.equal(await page.getAttribute('#mic', 'aria-label'), 'Sunna band karo');
  await page.evaluate(() => window.mic.say('यूट्यूब पर'));
  assert.equal(await page.inputValue('#command'), 'यूट्यूब पर');
  await page.evaluate(() => window.mic.say('यूट्यूब पर', 'भजन चलाओ'));
  await page.tap('#mic');
  assert.equal(await page.getAttribute('#mic', 'aria-label'), 'Bolo');
  assert.equal(await page.inputValue('#command'), 'यूट्यूब पर भजन चलाओ');
  assert.equal(await page.locator('#messages li').count(), 0, 'nothing is sent before the tap');
  await page.tap('#send');
  assert.equal(await page.textContent('#messages .user'), 'यूट्यूब पर भजन चलाओ');

  await page.tap('label:has(input[value="en-IN"])');
  await page.tap('#mic');
  assert.equal(await page.evaluate(() => window.mic.lang), 'en-IN');
  await page.evaluate(() => window.mic.say('1 + 1'));
  await page.tap('#send');
  assert.equal(await page.inputValue('#command'), '', 'sending while listening does not leave the text behind');
  await page.tap('#mic');
  await page.evaluate(() => window.mic.say('2 + 2'));
  assert.equal(await page.inputValue('#command'), '2 + 2', 'the mic works again');
  await page.tap('#mic');
  await page.tap('#mic');
  await page.tap('#mic');
  assert.match(await page.textContent('#status'), /sunai nahi diya/);
  assert.deepEqual([seen.outside, seen.errors], [[], []]);
  await context.close();
});

test('mic errors are explained and the mic can be used again', async () => {
  const { page, context, seen } = await open();
  for (const [code, message] of [
    ['not-allowed', /permission/], ['network', /Internet/], ['no-speech', /sunai/],
    ['audio-capture', /Mic nahi mila/], ['service-not-allowed', /band/], ['language-not-supported', /bhasha/], ['something-new', /dikkat/],
  ]) {
    await page.tap('#mic');
    await page.evaluate((c) => window.mic.fail(c), code);
    assert.match(await page.textContent('#status'), message, code);
    assert.equal(await page.getAttribute('#mic', 'aria-label'), 'Bolo');
  }
  await page.evaluate(() => { window.micBusy = true; });
  await page.tap('#mic');
  assert.match(await page.textContent('#status'), /busy/);
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('"bolkar jawab" reads replies aloud only when it is on', async () => {
  const { page, context } = await open({ ai: json({ reply: 'Namaste!', action: { type: 'open', query: 'gmail' } }) });
  const said = () => page.evaluate(() => window.said.filter((s) => s !== 'stop'));
  await say(page, 'hello');
  assert.deepEqual(await said(), []);
  await page.tap('#speak-option');
  await say(page, 'hello');
  assert.deepEqual((await said()).at(-1), ['hi-IN', 'Namaste!']);
  await page.tap('#mic');
  assert.equal(await page.evaluate(() => window.said.at(-1)), 'stop', 'the mic must not hear the app');
  await page.tap('#mic');
  await page.reload();
  assert.ok(await page.isChecked('#speak'), 'the choice is remembered');
  assert.deepEqual(await said(), [], 'saved messages are not read aloud');
  await page.tap('#speak-option');
  await say(page, 'hello');
  assert.deepEqual(await said(), []);
  await context.close();
});

test('without speech support, typing still works', async () => {
  const { page, context, seen } = await open({ speech: 'none' });
  assert.ok(await page.isHidden('#mic'));
  assert.ok(await page.isVisible('#no-voice'));
  assert.equal(await href(await say(page, 'open wikipedia.org')), 'https://wikipedia.org/');
  assert.deepEqual(seen.errors, []);
  await context.close();
});

// Where the input box and the newest message are, compared to the visible area.
const inView = (page, height, top = 0) => page.evaluate(([h, t]) => {
  const box = (s) => document.querySelector(s).getBoundingClientRect();
  const [form, last, header] = [box('#form'), box('#messages li:last-child'), box('header')];
  return { form: form.top >= t && form.bottom <= t + h, last: last.bottom <= form.top && last.bottom > header.bottom, header: header.top >= t };
}, [height, top]);

test('the input box stays visible when the phone keyboard opens', async () => {
  const { page, context } = await open();
  for (let i = 1; i <= 8; i++) await say(page, `${i} + 1`);
  assert.deepEqual(await inView(page, 740), { form: true, last: true, header: true });
  // Android Chrome: the page itself gets smaller.
  await page.setViewportSize({ width: 360, height: 400 });
  await page.waitForTimeout(200);
  assert.deepEqual(await inView(page, 400), { form: true, last: true, header: true });
  await page.setViewportSize({ width: 360, height: 740 });
  // iPhone: only the visual viewport gets smaller, and it may be moved down.
  await page.evaluate(() => {
    Object.defineProperties(window.visualViewport, { height: { value: 400, configurable: true }, offsetTop: { value: 60, configurable: true } });
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  assert.deepEqual(await inView(page, 400, 60), { form: true, last: true, header: true });
  await context.close();
});

test('fits small phones and has large touch targets', async () => {
  const { page, context } = await open({ width: 320 });
  const small = () => page.evaluate(() => [...document.querySelectorAll('button, a, textarea, label')]
    .filter((e) => e.offsetHeight && (e.offsetHeight < 44 || e.offsetWidth < 44)).map((e) => e.outerHTML));
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#chat').scrollWidth <= innerWidth);
  assert.deepEqual(await small(), []);
  assert.ok(await fits());
  await say(page, `search ${'x'.repeat(300)}`);
  assert.deepEqual(await small(), []);
  assert.ok(await fits(), 'no sideways scrolling');
  await page.tap('#new-chat');
  assert.deepEqual(await small(), []);
  assert.ok(await fits(), 'also with a long title in the list');
  await page.tap('#more');
  assert.deepEqual(await small(), []);
  await page.tap('#sheet button');
  await page.fill('#command', 'line\n'.repeat(40));
  assert.ok((await page.locator('#form').boundingBox()).height < 140, 'a long message does not fill the screen');
  assert.ok(await page.isVisible('#send'));
  await context.close();
});

test('light and dark mode are readable', async () => {
  for (const colorScheme of ['light', 'dark']) {
    const { page, context } = await open({ colorScheme, ai: json({ reply: 'Namaste!', action: { type: 'open', query: 'gmail' } }) });
    await say(page, 'hello');
    const poor = await page.evaluate(() => {
      const rgb = (c) => c.match(/[\d.]+/g).map(Number);
      const light = (c) => rgb(c).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const behind = (e) => { while (e && rgb(getComputedStyle(e).backgroundColor)[3] === 0) e = e.parentElement; return getComputedStyle(e).backgroundColor; };
      return ['h1', '#new-chat', '#messages .user p', '#messages .assistant p', '#messages .small', '#messages a', '#note', '#speak-option', '#command', '#more', '#send'].filter((s) => {
        const e = document.querySelector(s);
        const [a, b] = [light(getComputedStyle(e).color), light(behind(e))].sort((x, y) => y - x);
        return (a + 0.05) / (b + 0.05) < 4.5;
      });
    });
    assert.deepEqual(poor, [], colorScheme);
    const page0 = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.equal(page0, colorScheme === 'dark' ? 'rgb(17, 19, 26)' : 'rgb(246, 247, 251)');
    await context.close();
  }
});

test('the video library is not loaded on the chat screen', async () => {
  const { page, context } = await open();
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name));
  assert.ok(loaded.length > 3);
  assert.deepEqual(loaded.filter((name) => /vendor|video/.test(name)), []);
  await context.close();
});

test('Chromium reports the app as installable', async () => {
  const { page, context } = await open();
  const cdp = await context.newCDPSession(page);
  const { errors } = await cdp.send('Page.getAppManifest');
  assert.deepEqual(errors, []);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  // Test contexts are always incognito, where installing is switched off.
  assert.deepEqual(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito'), []);
  await context.close();
});

test('the signing key page copies a usable key and cannot send it anywhere', async () => {
  const { page, context, seen } = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  await page.goto(`${base}signing-key.html`);
  await page.tap('#make');
  await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Key copy'));
  const pem = await page.evaluate(() => navigator.clipboard.readText());
  const key = createPrivateKey(pem);
  assert.deepEqual([key.asymmetricKeyType, key.asymmetricKeyDetails.modulusLength], ['rsa', 3072]);
  await page.tap('#make');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), pem, 'a second tap copies the same key');
  assert.ok(!(await page.content()).includes('PRIVATE'));
  assert.equal(await page.evaluate(() => fetch('/x', { method: 'POST' }).then(() => 'sent', () => 'blocked')), 'blocked');
  assert.deepEqual(seen.outside, []);
  await context.close();
});
