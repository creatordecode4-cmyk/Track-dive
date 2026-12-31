// Drives the real app on a running emulator through adb. Only the speech recognition is replaced, by fakevoice.
// The emulator is taken offline first, so nothing here reaches a real server.
// Usage: APP=signed.apk FAKE_VOICE=fakevoice.apk node --test android/e2e.test.js
import test, { afterEach, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

const APP = 'app.vercel.trackdive';
const SHOTS = process.env.SHOTS ?? 'shots';
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', timeout: 90000, maxBuffer: 1e8 });
const sh = (command) => adb('shell', command);

let shots = 0;
function shot(name) {
  shots += 1;
  mkdirSync(SHOTS, { recursive: true });
  writeFileSync(`${SHOTS}/${String(shots).padStart(2, '0')}-${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }));
}

// Everything on the screen, in all windows: {text, enabled, checked, box, x, y}.
function screen() {
  sh('rm -f /sdcard/ui.xml; uiautomator dump --windows /sdcard/ui.xml');
  return [...sh('cat /sdcard/ui.xml').matchAll(/<node [^>]*>/g)].map(([node]) => {
    const get = (name) => node.match(new RegExp(` ${name}="([^"]*)"`))?.[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&') ?? '';
    const [left, top, right, bottom] = get('bounds').match(/-?\d+/g)?.map(Number) ?? [0, 0, 0, 0];
    return { text: get('text') || get('content-desc'), enabled: get('enabled') === 'true', checked: get('checked') === 'true', left, top, x: (left + right) / 2, y: (top + bottom) / 2 };
  });
}
const matches = (wanted) => (node) => (typeof wanted === 'string' ? node.text === wanted : wanted.test(node.text));

async function until(what, check, seconds = 30) {
  const end = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < end) {
    try {
      const value = check();
      if (value) return value;
    } catch (error) {
      last = error; // the screen may be changing
    }
    await wait(500);
  }
  shot('failed');
  console.log(log().split('\n').filter((l) => /FakeVoice|RecognitionService|SpeechRecogni/.test(l)).slice(-15).join('\n'));
  console.log(sh(`dumpsys appops --package ${APP} --op RECORD_AUDIO`).slice(0, 3000));
  let texts = [];
  try { texts = screen().map((n) => n.text).filter(Boolean); } catch { /* the message below is enough */ }
  throw new Error(`Never happened: ${what}. On screen: ${JSON.stringify(texts)} ${last ?? ''}`);
}
const see = (wanted, seconds) => until(`see ${wanted}`, () => screen().find(matches(wanted)), seconds);
const gone = (wanted) => until(`${wanted} is gone`, () => !screen().some(matches(wanted)));
async function tap(wanted) {
  const node = await see(wanted);
  sh(`input tap ${node.x} ${node.y}`);
}

const BUBBLE = /^TrackDive, bolne/;
const CLOSE = /^✕ Band karo$/i; // Android shows button texts in capitals
const hears = (text) => sh(text ? `settings put global fake_voice '${text}'` : 'settings delete global fake_voice');
const log = () => adb('logcat', '-d');
const count = (text) => log().split(text).length - 1;
const started = (url) => until(`${url} is opened`, () => log().split('\n').some((l) => l.includes('START u0') && url.test(l)));

before(async () => {
  sh('cmd connectivity airplane-mode enable');
  await until('the emulator is offline', () => /Active default network: none/.test(sh('dumpsys connectivity')));
  adb('install', '-r', process.env.APP);
  adb('install', '-r', process.env.FAKE_VOICE);
  sh(`pm grant ${APP}.fakevoice android.permission.RECORD_AUDIO`);
  sh(`settings put secure voice_recognition_service ${APP}.fakevoice/.FakeVoice`);
  hears('');
});
// Opens the panel and waits until the speech service has started. After that the mic can be stopped.
async function openPanel() {
  await tap(BUBBLE);
  await until('the mic is on', () => count('FakeVoice: listening') === 1);
}

afterEach(() => {
  sh('input keyevent WAKEUP; wm dismiss-keyguard');
  const close = screen().find(matches(CLOSE)); // left open by a failed test
  if (close) sh(`input tap ${close.x} ${close.y}`);
  adb('logcat', '-c');
});

test('setup screen: nothing is granted at first and the bubble cannot be started', async () => {
  sh(`am start -W -n ${APP}/.MainActivity`);
  await see(/^1\. Doosri apps/);
  shot('setup');
  assert.ok(screen().some(matches('Allow karo')));
  sh('input swipe 300 1500 300 300 200');
  const bubble = await see(/^Bubble chalu karo \(pehle/);
  assert.equal(bubble.enabled, false);
});

test('after the three permissions the switch starts the bubble with its notification', async () => {
  sh(`appops set ${APP} SYSTEM_ALERT_WINDOW allow; pm grant ${APP} android.permission.RECORD_AUDIO; pm grant ${APP} android.permission.POST_NOTIFICATIONS`);
  sh(`am start -W -S -n ${APP}/.MainActivity`);
  await see('✓ Mil gayi');
  assert.ok(!screen().some(matches('Allow karo')));
  sh('input swipe 300 1500 300 300 200');
  shot('granted');
  await tap('Bubble chalu karo');
  await see(BUBBLE);
  assert.equal(screen().find(matches('Bubble chalu karo')).checked, true);
  assert.match(sh(`dumpsys activity services ${APP}`), /isForeground=true/);
  assert.match(sh('dumpsys notification --noredact'), /TrackDive bubble chalu hai/);
});

test('the bubble stays over other apps and can be dragged without opening', async () => {
  sh('input keyevent HOME');
  await wait(1500);
  const from = await see(BUBBLE);
  sh(`input swipe ${from.x} ${from.y} ${from.x + 300} ${from.y + 400} 400`);
  await wait(500);
  const to = await see(BUBBLE);
  assert.ok(Math.abs(to.x - from.x - 300) < 60 && Math.abs(to.y - from.y - 400) < 60, `${from.x},${from.y} to ${to.x},${to.y}`);
  assert.ok(!screen().some(matches(CLOSE)));
  assert.equal(count('FakeVoice: listening'), 0, 'the mic is off');
  shot('bubble');
});

test('tap: greeting, then the mic', async () => {
  await openPanel();
  shot('listening');
  await see('Hey, aaj kya karna hai?');
  await see('Sun raha hoon…');
  await tap(CLOSE);
  await gone(CLOSE);
});

test('the close button stops the mic', async () => {
  const inUse = () => /Running start at/.test(sh(`dumpsys appops --package ${APP} --op RECORD_AUDIO`)); // Android's own record
  await openPanel();
  await until('Android says the mic is in use', inUse);
  await tap(CLOSE);
  await until('the mic is off', () => count('FakeVoice: cancelled') >= 1);
  await until('Android says the mic is free', () => !inUse());
  await see(BUBBLE);
});

test('turning the screen off closes the panel and the mic', async () => {
  await openPanel();
  sh('input keyevent SLEEP');
  await until('the mic is off', () => count('FakeVoice: cancelled') >= 1);
  sh('input keyevent WAKEUP; wm dismiss-keyguard; input keyevent HOME');
  await see(BUBBLE);
  assert.ok(!screen().some(matches(CLOSE)));
});

test('"open" and search commands open over another app without a tap', async () => {
  for (const [text, url] of [['youtube kholo', /youtube/], ['Jaipur ka rasta dikhao', /google\.com|apps\.maps/]]) {
    hears(text);
    await tap(BUBBLE);
    await started(url);
    await gone(CLOSE);
    await until('another app is in front', () => !/launcher|trackdive/i.test(sh('dumpsys activity activities | grep -m1 -i topResumedActivity')));
    shot('opened');
    sh('input keyevent HOME');
  }
});

test('a WhatsApp draft waits for a tap', async () => {
  hears('Rahul ko WhatsApp karo ki hello');
  await tap(BUBBLE);
  await see('Rahul ko WhatsApp karo ki hello');
  await see('Kholo');
  await wait(2000);
  assert.equal(count('wa.me'), 0, 'nothing opens before the tap');
  shot('draft');
  await tap('Kholo');
  await started(/wa\.me/);
  sh('input keyevent HOME');
});

test('a question goes to the assistant, and being offline is explained', async () => {
  hears('koi business idea do');
  await tap(BUBBLE);
  await see(/^Internet nahi chal raha/, 40);
  shot('offline');
  await tap(CLOSE);
  await gone(CLOSE);
});

test('the speech service that comes with the phone accepts the app', async () => {
  const mine = sh('settings get secure voice_recognition_service').trim();
  const google = sh('cmd package query-services --brief -a android.speech.RecognitionService').split('\n').map((l) => l.trim()).filter((l) => l.includes('/') && !l.includes('fakevoice'));
  console.log('speech services on this phone:', google);
  if (!google.length) return;
  sh(`settings put secure voice_recognition_service ${google[0]}`);
  await tap(BUBBLE);
  await until('the mic is requested', () => /RecognitionService/.test(log()));
  await wait(5000);
  console.log(log().split('\n').filter((l) => /RecognitionService|SpeechRecognizer/.test(l)).slice(-12).join('\n'));
  console.log('panel:', screen().map((n) => n.text).filter(Boolean).slice(0, 14));
  assert.equal(count('without permission android.permission.RECORD_AUDIO'), 0);
  await tap(CLOSE);
  await gone(CLOSE);
  sh(`settings put secure voice_recognition_service ${mine}`);
});

test('"Band karo" in the notification removes the bubble and the service', async () => {
  sh('cmd statusbar expand-notifications');
  await see('TrackDive bubble chalu hai');
  shot('notification');
  await tap('Band karo');
  sh('cmd statusbar collapse');
  await gone(BUBBLE);
  assert.doesNotMatch(sh(`dumpsys activity services ${APP}`), /BubbleService/);
  assert.equal(count('FATAL EXCEPTION'), 0);
});
