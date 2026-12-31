// Edits small generated videos in headless Chromium and checks the files with ffprobe.
// Needs Playwright and ffmpeg. Real phones, their codecs and their memory are NOT covered.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.js';

const { chromium } = createRequire(import.meta.url)('playwright');
let server, browser, base, dir;
const file = (name) => join(dir, name);
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1e8 });

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'trackdive-'));
  // 12 seconds: 4 red, 4 green, 4 blue, with a 440 Hz tone. One key frame per colour at most.
  const colours = ['red', 'lime', 'blue'].flatMap((c) => ['-f', 'lavfi', '-i', `color=${c}:s=320x180:r=30:d=4`]);
  ffmpeg(...colours, '-f', 'lavfi', '-i', 'sine=440:r=48000:d=12', '-filter_complex', '[0][1][2]concat=n=3[v]', '-map', '[v]', '-map', '3',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '300', '-sc_threshold', '0', '-c:a', 'aac', file('in.mp4'));
  ffmpeg('-i', file('in.mp4'), '-an', '-c', 'copy', file('silent.mp4'));
  ffmpeg('-display_rotation', '90', '-i', file('in.mp4'), '-c', 'copy', file('rotated.mp4'));
  ffmpeg('-t', '4', '-i', file('in.mp4'), '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-c:a', 'libopus', file('in.webm'));
  ffmpeg('-t', '1', '-i', file('in.mp4'), '-c:v', 'mpeg4', file('old-codec.mp4'));
  ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=40', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', file('long.mp4'));
  ffmpeg('-f', 'lavfi', '-i', 'sine=d=1', file('sound-only.mp4'));
  writeFileSync(file('note.mp4'), 'this is not a video');
  ({ server, base } = await serve());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

async function open(init) {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  const page = await context.newPage();
  const seen = { errors: [], outside: [] };
  page.on('pageerror', (e) => seen.errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && seen.errors.push(m.text()));
  page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('blob:')) seen.outside.push(r.url()); });
  page.on('request', (r) => { if (r.method() !== 'GET') seen.outside.push(`${r.method()} ${r.url()}`); });
  if (init) await page.addInitScript(init);
  await page.goto(`${base}video.html`);
  return { page, context, seen };
}

async function pick(page, name) {
  await page.setInputFiles('#file', file(name));
  await page.waitForFunction(() => !document.querySelector('#editor').hidden || document.querySelector('#message').textContent);
}

const type = async (page, text) => {
  await page.fill('#command', text);
  await page.tap('#form button');
};

async function edit(page, text) {
  await type(page, text);
  await page.tap('#apply');
  await page.waitForFunction(() => document.querySelector('#working').hidden, null, { timeout: 60000 });
  assert.equal(await page.textContent('#message'), '', text);
}

let saved = 0;
async function download(page) {
  const [item] = await Promise.all([page.waitForEvent('download'), page.tap('#download')]);
  assert.match(item.suggestedFilename(), /-edit\.mp4$/);
  const path = file(`out-${saved++}.mp4`);
  await item.saveAs(path);
  return path;
}

function probe(path, ...extra) {
  const { streams, format } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', '-count_frames', ...extra, path]));
  return { video: streams.find((s) => s.codec_type === 'video'), audio: streams.find((s) => s.codec_type === 'audio'), duration: Number(format.duration) };
}
const near = (actual, expected, tolerance = 0.15) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not close to ${expected}`);

// Average colour of an area of the picture at a time.
function colour(path, time, crop = 'iw:ih:0:0') {
  const [r, g, b] = ffmpeg('-ss', String(time), '-i', path, '-frames:v', '1', '-vf', `crop=${crop},scale=1:1:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-');
  return r > 150 && g < 100 && b < 100 ? 'red' : g > 150 && r < 100 && b < 100 ? 'green' : b > 150 && r < 100 && g < 100 ? 'blue' : `${r},${g},${b}`;
}
// Counts clearly white and clearly black pixels, which only the outlined text has.
function textPixels(path, crop) {
  const pixels = ffmpeg('-ss', '1', '-i', path, '-frames:v', '1', '-vf', `crop=${crop}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-');
  let [white, black] = [0, 0];
  for (let i = 0; i < pixels.length; i += 3) {
    if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 170) white++;
    if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) < 70) black++;
  }
  return { white, black };
}
const TOP = 'iw:ih/4:0:0';
function hasTextAtTop(path) {
  const { white, black } = textPixels(path, TOP);
  assert.ok(white > 20 && black > 20, `text at the top: ${white} white and ${black} black pixels`);
  assert.deepEqual(textPixels(path, 'iw:ih/2:0:ih/2'), { white: 0, black: 0 }, 'no text in the lower half');
}
// Loudness and pitch (from zero crossings) of the sound.
function sound(path) {
  const pcm = ffmpeg('-i', path, '-vn', '-ac', '1', '-ar', '48000', '-f', 's16le', '-');
  const samples = new Int16Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length - (pcm.length % 2)));
  const middle = samples.slice(samples.length / 4, (samples.length * 3) / 4);
  let crossings = 0;
  for (let i = 1; i < middle.length; i++) if (middle[i - 1] < 0 && middle[i] >= 0) crossings++;
  return { seconds: samples.length / 48000, pitch: crossings / (middle.length / 48000), loud: Math.max(...middle.slice(0, 48000)) };
}

test('cut: waits for the tap, removes the start for real, keeps picture and sound', async () => {
  const { page, context, seen } = await open();
  const before = readFileSync(file('in.mp4'));
  await pick(page, 'in.mp4');
  assert.match(await page.textContent('#info'), /Original video: 0:12/);
  await type(page, 'pehle 5 second kaato');
  assert.match(await page.textContent('#say'), /Pehle 5 second hatenge.*0:07/);
  await page.waitForTimeout(500);
  assert.match(await page.textContent('#info'), /Original/, 'nothing may happen before the tap');
  assert.ok(await page.isHidden('#save'));

  await page.tap('#apply');
  await page.waitForSelector('#save', { state: 'visible' });
  assert.match(await page.textContent('#info'), /Naya video: 0:07/);
  await page.waitForFunction(() => document.querySelector('#preview').readyState >= 1);
  near(await page.evaluate(() => document.querySelector('#preview').duration), 7);
  const out = await download(page);
  const { video, audio, duration } = probe(out);
  near(duration, 7);
  assert.deepEqual([video.width, video.height], [320, 180]);
  near(Number(audio.duration), 7);
  near(sound(out).pitch, 440, 10);
  assert.ok(sound(out).loud > 1000);
  assert.deepEqual([colour(out, 0), colour(out, 2.5), colour(out, 3.5)], ['green', 'green', 'blue']);
  // Also when a player ignores the edit list, the removed part must not be in the file.
  const raw = probe(out, '-ignore_editlist', '1');
  near(Number(raw.video.nb_read_frames), 210, 2);

  assert.deepEqual(readFileSync(file('in.mp4')), before);
  assert.deepEqual(seen, { errors: [], outside: [] }, 'no policy errors and nothing leaves the phone');
  await context.close();
});

test('edits add up, and undo goes back one step at a time', async () => {
  const { page, context, seen } = await open();
  await pick(page, 'in.mp4');
  await type(page, 'undo');
  assert.ok(await page.isHidden('#apply'), 'nothing to undo yet');
  await edit(page, 'aakhri 2 second hatao');
  await edit(page, '0:01 se 0:05 tak rakho');
  const out = await download(page);
  near(probe(out).duration, 4);
  assert.deepEqual([colour(out, 1), colour(out, 3.8)], ['red', 'green']);
  await edit(page, 'undo');
  assert.match(await page.textContent('#info'), /Naya video: 0:10/);
  near(probe(await download(page)).duration, 10);
  await edit(page, 'undo');
  assert.match(await page.textContent('#info'), /Original video: 0:12/);
  assert.ok(await page.isHidden('#save'));
  assert.deepEqual(seen, { errors: [], outside: [] });
  await context.close();
});

test('mute removes the sound track', async () => {
  const { page, context, seen } = await open();
  await pick(page, 'in.mp4');
  await edit(page, 'awaaz hatao');
  const { video, audio, duration } = probe(await download(page));
  assert.equal(audio, undefined);
  assert.equal(video.width, 320);
  near(duration, 12);
  assert.deepEqual(seen, { errors: [], outside: [] });
  await context.close();
});

test('speed changes the length of picture and sound', async () => {
  const { page, context, seen } = await open();
  await pick(page, 'in.mp4');
  await edit(page, 'speed 2x karo');
  let out = await download(page);
  let { video, duration } = probe(out);
  near(duration, 6);
  near(Number(video.nb_read_frames), 180, 3);
  near(sound(out).seconds, 6);
  near(sound(out).pitch, 880, 20);
  assert.deepEqual([colour(out, 1), colour(out, 3), colour(out, 5)], ['red', 'green', 'blue']);

  await edit(page, 'pehle 2 second kaato');
  out = await download(page);
  near(probe(out).duration, 4);
  near(sound(out).seconds, 4);
  assert.deepEqual([colour(out, 0), colour(out, 3)], ['green', 'blue']);

  await edit(page, 'speed aadhi karo');
  out = await download(page);
  near(probe(out).duration, 16);
  near(sound(out).seconds, 16);
  near(sound(out).pitch, 220, 10);
  assert.deepEqual(seen, { errors: [], outside: [] });
  await context.close();
});

test('reel size is exactly 9:16, and text is written at the top', async () => {
  const { page, context, seen } = await open();
  await pick(page, 'in.mp4');
  await edit(page, 'reel size banao');
  let out = await download(page);
  let { video } = probe(out);
  assert.equal(video.width * 16, video.height * 9);
  assert.equal(video.width % 2 + video.height % 2, 0);
  assert.equal(colour(out, 1), 'red');
  assert.deepEqual(textPixels(out, TOP), { white: 0, black: 0 });

  await edit(page, 'upar likho नमस्ते Namaste dosto');
  out = await download(page);
  ({ video } = probe(out));
  assert.equal(video.width * 16, video.height * 9);
  hasTextAtTop(out);
  assert.equal(colour(out, 1, 'iw:ih/2:0:ih/2'), 'red', 'the rest is unchanged');
  near(sound(out).pitch, 440, 10);
  assert.deepEqual(seen, { errors: [], outside: [] });
  await context.close();
});

test('phone videos with a rotation flag stay upright', async () => {
  const { page, context, seen } = await open();
  await pick(page, 'rotated.mp4');
  await edit(page, 'upar likho Hello');
  const out = await download(page);
  const { video } = probe(out);
  assert.deepEqual([video.width, video.height], [180, 320]);
  assert.equal(video.side_data_list, undefined);
  hasTextAtTop(out);
  assert.equal(colour(out, 1, 'iw:ih/2:0:ih/2'), 'red');
  assert.deepEqual(seen, { errors: [], outside: [] });
  await context.close();
});

test('WebM and silent videos work', async () => {
  const { page, context, seen } = await open();
  await pick(page, 'in.webm');
  await edit(page, 'pehle 1 second kaato');
  const out = await download(page);
  near(probe(out).duration, 3);
  assert.ok(probe(out).audio);
  await pick(page, 'silent.mp4');
  await type(page, 'awaaz hatao');
  assert.match(await page.textContent('#say'), /pehle se awaaz nahi/);
  await edit(page, 'speed 2x karo');
  near(probe(await download(page)).duration, 6);
  assert.deepEqual(seen, { errors: [], outside: [] });
  await context.close();
});

test('cancel stops the work and keeps the video as it was', async () => {
  const { page, context, seen } = await open();
  await pick(page, 'long.mp4');
  await type(page, 'upar likho Hello');
  await page.tap('#apply');
  await page.waitForFunction(() => document.querySelector('#progress').value > 0);
  assert.match(await page.textContent('#percent'), /^\d+%$/);
  assert.ok(await page.isHidden('#form'), 'no second edit while working');
  await page.tap('#cancel');
  await page.waitForSelector('#working', { state: 'hidden' });
  assert.match(await page.textContent('#message'), /Rok diya/);
  assert.match(await page.textContent('#info'), /Original video: 0:40/);
  await edit(page, 'aakhri 30 second hatao');
  near(probe(await download(page)).duration, 10);
  assert.deepEqual(seen.errors, []);
  await context.close();
});

test('bad files get a clear message, and a good file works afterwards', async () => {
  const { page, context, seen } = await open();
  for (const [name, message] of [['note.mp4', /video nahi lagti/], ['old-codec.mp4', /format nahi khol sakta/], ['sound-only.mp4', /video nahi mila/]]) {
    await pick(page, name);
    assert.match(await page.textContent('#message'), message, name);
    assert.ok(await page.isHidden('#editor'), name);
  }
  await page.tap('#examples button');
  assert.match(await page.textContent('#message'), /Pehle video chuno/);
  await pick(page, 'in.mp4');
  await page.waitForSelector('#editor', { state: 'visible' });
  assert.equal(await page.textContent('#message'), '');
  assert.deepEqual(seen.errors, []);
  await context.close();
});

const pickHuge = (page, megabytes) => page.evaluate((mb) => {
  const files = new DataTransfer();
  files.items.add(new File([new Uint8Array(mb * 1e6)], 'huge.mp4'));
  const input = document.querySelector('#file');
  input.files = files.files;
  input.dispatchEvent(new Event('change'));
}, megabytes);

test('too big, low memory and unsupported browsers get a clear message', async () => {
  const memory = (gb) => `Object.defineProperty(navigator, 'deviceMemory', { value: ${gb} });`;
  let { page, context } = await open({ content: memory(8) });
  await pickHuge(page, 301);
  await page.waitForFunction(() => document.querySelector('#message').textContent);
  assert.match(await page.textContent('#message'), /301 MB.*300 MB tak/);
  await context.close();

  ({ page, context } = await open({ content: memory(2) }));
  await pickHuge(page, 101);
  await page.waitForFunction(() => document.querySelector('#message').textContent);
  assert.match(await page.textContent('#message'), /memory kam hai.*100 MB tak/);
  // Memory runs out while the video is being made.
  await pick(page, 'in.mp4');
  await page.evaluate(() => { window.OffscreenCanvas = class { constructor() { throw new RangeError('Array buffer allocation failed'); } }; });
  await type(page, 'upar likho Hello');
  await page.tap('#apply');
  await page.waitForFunction(() => document.querySelector('#message').textContent);
  assert.match(await page.textContent('#message'), /memory kam pad gayi/);
  assert.match(await page.textContent('#info'), /Original/);
  await context.close();

  ({ page, context } = await open(() => { delete window.VideoEncoder; }));
  await pick(page, 'in.mp4');
  assert.match(await page.textContent('#message'), /browser me video edit nahi chalta/);
  await context.close();

  // Older iPhones can encode video but not sound.
  ({ page, context } = await open(() => { delete window.AudioEncoder; }));
  await pick(page, 'in.mp4');
  await edit(page, 'pehle 5 second kaato');
  assert.ok(probe(await download(page)).audio);
  await type(page, 'speed 2x karo');
  await page.tap('#apply');
  await page.waitForFunction(() => document.querySelector('#message').textContent);
  assert.match(await page.textContent('#message'), /awaaz hatao/);
  await context.close();
});

test('wrong commands change nothing, voice works, and the new file can be shared', async () => {
  const { page, context, seen } = await open(() => {
    delete window.SpeechRecognition;
    window.webkitSpeechRecognition = class extends EventTarget {
      constructor() { super(); window.mic = this; }
      start() {}
      stop() {}
    };
    navigator.canShare = ({ files }) => files[0].type === 'video/mp4';
    navigator.share = async ({ files }) => { window.shared = files[0].name; };
  });
  await pick(page, 'in.mp4');
  for (const text of ['', 'blah blah', 'pehle 99 second kaato', '<img src=x onerror=alert(1)>']) {
    await type(page, text);
    assert.match(await page.textContent('#will'), /kuch nahi hoga/);
    assert.ok(await page.isHidden('#apply'), text);
  }
  assert.equal(await page.locator('#result img').count(), 0);
  await page.tap('#mic');
  await page.evaluate(() => {
    window.mic.dispatchEvent(Object.assign(new Event('result'), { results: [[{ transcript: 'आवाज़ हटाओ' }]] }));
    window.mic.dispatchEvent(new Event('end'));
  });
  assert.match(await page.textContent('#say'), /Awaaz hat jayegi/);
  await page.tap('#apply');
  await page.waitForSelector('#share', { state: 'visible' });
  await page.tap('#share');
  assert.equal(await page.evaluate(() => window.shared), 'in-edit.mp4');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scrolling');
  assert.deepEqual(seen, { errors: [], outside: [] });
  await context.close();
});
