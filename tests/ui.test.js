// Runs the real page in headless Chromium at phone size. Needs Playwright.
// The microphone here is a fake: real speech recognition is NOT covered.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { APP_NAME } from '../config.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
let server, browser, base;

before(async () => {
  server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname.replace(/^\/Track-dive\//, '') || 'index.html';
    try {
      const body = await readFile(new URL(`../${path}`, import.meta.url));
      res.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}/Track-dive/`; // same sub-path as GitHub Pages
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

// speech: 'fake' installs a scripted recogniser, 'none' removes the API.
async function open(speech = 'fake', width = 360) {
  const context = await browser.newContext({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const seen = { errors: [], outside: [] };
  page.on('pageerror', (e) => seen.errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && seen.errors.push(m.text()));
  await context.route((url) => url.origin !== new URL(base).origin, (route) => {
    seen.outside.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/html', body: 'outside' });
  });
  await page.addInitScript((mode) => {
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

const type = async (page, text) => {
  await page.fill('#command', text);
  await page.tap('#form button');
};

test('typed command shows what was heard, what will happen, and waits for a tap', async () => {
  const { page, context, seen } = await open();
  assert.equal(await page.title(), APP_NAME);
  assert.equal(await page.textContent('h1'), APP_NAME);
  assert.ok(await page.isHidden('#result'));

  await type(page, 'youtube par lofi chalao');
  assert.equal(await page.textContent('#heard'), 'youtube par lofi chalao');
  assert.match(await page.textContent('#say'), /YouTube.*"lofi"/);
  await page.waitForTimeout(300);
  assert.deepEqual(seen.outside, [], 'nothing may open before the tap');
  assert.equal(context.pages().length, 1);

  const [popup] = await Promise.all([context.waitForEvent('page'), page.tap('#open')]);
  await popup.waitForLoadState();
  assert.equal(popup.url(), 'https://www.youtube.com/results?search_query=lofi');
  assert.equal(await popup.evaluate(() => window.opener), null);
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('unknown, incomplete and calculator results have no open button', async () => {
  const { page, context } = await open();
  await type(page, 'youtube par lofi chalao');
  for (const [text, heading, say] of [
    ['blah blah', /nahi khulega/, /samajh nahi aaya/],
    ['call mummy', /nahi khulega/, /poora number/],
    ['', /nahi khulega/, /samajh nahi aaya/],
    ['25 into 4', /Jawab/, /= 100$/],
  ]) {
    await type(page, text);
    assert.match(await page.textContent('#will'), heading);
    assert.match(await page.textContent('#say'), say);
    assert.ok(await page.isHidden('#open'), text);
    assert.equal(await page.getAttribute('#open', 'href'), null);
  }
  await context.close();
});

test('phone and WhatsApp commands only prepare a link', async () => {
  const { page, context, seen } = await open();
  await type(page, 'call 9876543210');
  assert.equal(await page.getAttribute('#open', 'href'), 'tel:+919876543210');
  await type(page, '9876543210 ko whatsapp karo ki kal milte hain');
  assert.equal(await page.getAttribute('#open', 'href'), 'https://wa.me/919876543210?text=kal%20milte%20hain');
  await type(page, 'Rahul ko email likho ki kal meeting hai');
  assert.equal(await page.getAttribute('#open', 'href'), 'mailto:?body=kal%20meeting%20hai');
  assert.equal(await page.getAttribute('#open', 'target'), '_self');
  assert.deepEqual(seen.outside, []);
  await context.close();
});

test('every example is understood', async () => {
  const { page, context } = await open();
  const buttons = await page.locator('#examples button').all();
  assert.ok(buttons.length >= 7);
  for (const button of buttons) {
    await button.tap();
    assert.equal(await page.textContent('#heard'), await button.textContent());
    assert.doesNotMatch(await page.textContent('#will'), /nahi khulega/);
  }
  await context.close();
});

test('an unknown command suggests the 3 closest examples, which can be tapped', async () => {
  const { page, context } = await open();
  await type(page, 'petrol pump kidhar');
  const suggestions = page.locator('#suggestions button');
  assert.equal(await suggestions.count(), 3);
  assert.equal(await suggestions.first().textContent(), 'petrol pump near me');
  await suggestions.first().tap();
  assert.equal(await page.textContent('#heard'), 'petrol pump near me');
  assert.equal(await suggestions.count(), 0);
  await context.close();
});

test('history keeps the last 10 commands on this phone and can be cleared', async () => {
  const { page, context, seen } = await open();
  assert.ok(await page.isHidden('#history-section'));
  for (let i = 1; i <= 12; i++) await type(page, `${i} + 1`);
  await type(page, '12 + 1');
  await type(page, '');
  await page.reload();
  const items = page.locator('#history button');
  assert.deepEqual(await items.allTextContents(), [12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map((i) => `${i} + 1`));
  await items.last().tap();
  assert.match(await page.textContent('#say'), /= 4$/);
  await page.tap('#clear-history');
  assert.ok(await page.isHidden('#history-section'));
  await page.reload();
  assert.ok(await page.isHidden('#history-section'));
  assert.deepEqual(seen.outside, []);
  await context.close();
});

test('broken or blocked storage does not stop the app', async () => {
  const { page, context, seen } = await open();
  await page.evaluate(() => localStorage.setItem('history', '{broken'));
  await page.reload();
  await type(page, '1 + 1');
  assert.match(await page.textContent('#say'), /= 2$/);
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
  await page.reload();
  await type(page, '1 + 1');
  assert.match(await page.textContent('#say'), /= 2$/);
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('typed HTML is shown as text, not run', async () => {
  const { page, context, seen } = await open();
  await type(page, 'search <img src=x onerror=alert(1)>');
  assert.equal(await page.locator('#result img').count(), 0);
  assert.match(await page.textContent('#heard'), /<img/);
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('mic: language, live text, result, and stop', async () => {
  const { page, context, seen } = await open();
  await page.tap('#mic');
  assert.equal(await page.evaluate(() => window.mic.lang), 'hi-IN');
  assert.match(await page.textContent('#mic'), /Sun raha/);
  await page.evaluate(() => window.mic.say('यूट्यूब पर'));
  assert.equal(await page.textContent('#status'), 'यूट्यूब पर');
  assert.ok(await page.isHidden('#result'));
  await page.evaluate(() => { window.mic.say('यूट्यूब पर', 'भजन चलाओ'); window.mic.finish(); });
  assert.equal(await page.textContent('#heard'), 'यूट्यूब पर भजन चलाओ');
  assert.match(await page.textContent('#mic'), /Bolo/);
  assert.deepEqual(seen.outside, []);

  await page.check('input[value="en-IN"]');
  await page.tap('#mic');
  assert.equal(await page.evaluate(() => window.mic.lang), 'en-IN');
  await page.tap('#mic');
  assert.match(await page.textContent('#status'), /sunai nahi diya/);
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
    assert.match(await page.textContent('#mic'), /Bolo/);
  }
  await page.evaluate(() => { window.micBusy = true; });
  await page.tap('#mic');
  assert.match(await page.textContent('#status'), /busy/);
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('without speech support, typing still works', async () => {
  const { page, context, seen } = await open('none');
  assert.ok(await page.isHidden('#voice'));
  assert.ok(await page.isVisible('#no-voice'));
  await type(page, 'open wikipedia.org');
  assert.equal(await page.getAttribute('#open', 'href'), 'https://wikipedia.org/');
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('fits small phones, has large touch targets, and states its limits', async () => {
  const { page, context } = await open('fake', 320);
  await type(page, `search ${'x'.repeat(300)}`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scrolling');
  const small = await page.evaluate(() => [...document.querySelectorAll('button, #open, #command, label:has(input[type=radio])')]
    .filter((e) => e.offsetHeight && e.offsetHeight < 44).map((e) => e.outerHTML));
  assert.deepEqual(small, []);
  const text = await page.innerText('main');
  assert.match(text, /button nahi daba sakti/);
  assert.match(text, /server par bhej sakta hai/);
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
