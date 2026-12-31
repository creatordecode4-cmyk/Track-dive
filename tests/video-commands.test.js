import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit, newState, parseEdit } from '../video-commands.js';

const cutStart = (seconds) => ({ type: 'cutStart', seconds });
const cutEnd = (seconds) => ({ type: 'cutEnd', seconds });
const keep = (from, to) => ({ type: 'keep', from, to });
const speed = (value) => ({ type: 'speed', value });
const text = (value) => ({ type: 'text', value });
const mute = { type: 'mute' };
const reel = { type: 'reel' };
const undo = { type: 'undo' };

const commands = [
  ['pehle 10 second kaato', cutStart(10)],
  ['please pehle das second kaat do', cutStart(10)],
  ['video ke pehle 5 second hatao', cutStart(5)],
  ['shuru ke 3 sec hata do', cutStart(3)],
  ['cut the first 10 seconds', cutStart(10)],
  ['पहले 10 सेकंड काटो', cutStart(10)],
  ['पहले दस सेकेंड हटा दो', cutStart(10)],
  ['शुरू के १० सेकंड हटाओ', cutStart(10)],
  ['pehla 1 minute kaato', cutStart(60)],
  ['pehle 1 minute 20 second kaato', cutStart(80)],
  ['aakhri 5 second hatao', cutEnd(5)],
  ['last 2.5 seconds cut karo', cutEnd(2.5)],
  ['remove the last 5 seconds', cutEnd(5)],
  ['आखिरी 5 सेकंड हटाओ', cutEnd(5)],
  ['आख़िरी पांच सेकंड काट दो', cutEnd(5)],
  ['0:05 se 0:20 tak rakho', keep(5, 20)],
  ['5 second se 20 second tak rakho', keep(5, 20)],
  ['5 se 20 second tak rakho', keep(5, 20)],
  ['1 se 2 minute tak rakho', keep(60, 120)],
  ['1:05 se 1:20 tak ka part rakho', keep(65, 80)],
  ['keep 0:05 to 0:20', keep(5, 20)],
  ['0:05 से 0:20 तक रखो', keep(5, 20)],
  ['5 सेकंड से 20 सेकंड तक रखो', keep(5, 20)],
  ['awaaz hatao', mute],
  ['video ki awaz band karo', mute],
  ['mute karo', mute],
  ['remove audio', mute],
  ['आवाज़ हटाओ', mute],
  ['आवाज बंद करो', mute],
  ['reel size banao', reel],
  ['isko reel size me badlo', reel],
  ['9:16 karo', reel],
  ['रील साइज बनाओ', reel],
  ['speed 2x karo', speed(2)],
  ['video ki speed 1.5 karo', speed(1.5)],
  ['2x speed', speed(2)],
  ['speed do guna karo', speed(2)],
  ['double speed karo', speed(2)],
  ['speed aadhi karo', speed(0.5)],
  ['slow motion karo', speed(0.5)],
  ['स्पीड 2x करो', speed(2)],
  ['स्पीड दो गुना करो', speed(2)],
  ['upar likho Namaste dosto', text('Namaste dosto')],
  ['video ke upar likho mera pehla 10 second ka video please', text('mera pehla 10 second ka video please')],
  ['upar Namaste dosto likho', text('Namaste dosto')],
  ['ऊपर लिखो नमस्ते दोस्तों', text('नमस्ते दोस्तों')],
  ['undo', undo],
  ['undo karo', undo],
  ['wapas karo', undo],
  ['अनडू करो', undo],
  ['पिछला बदलाव हटाओ', undo],
  // Other ways people say the same thing.
  ['shuru se 10 second kaato', cutStart(10)],
  ['pehle ke 10 second kaato', cutStart(10)],
  ['pehle 10 second ko hata do', cutStart(10)],
  ['starting ke 5 second kaato', cutStart(5)],
  ['पहले पंद्रह सेकंड काटो', cutStart(15)],
  ['pehle bees second kaato', cutStart(20)],
  ['aakhri ke 5 second hatao', cutEnd(5)],
  ['end ke 5 second hatao', cutEnd(5)],
  ['aakhir ke 5 second kaat do', cutEnd(5)],
  ['last ke 10 second kaato', cutEnd(10)],
  ['आखिर के 5 सेकंड हटाओ', cutEnd(5)],
  ['आखरी पांच सेकंड हटाओ', cutEnd(5)],
  ['sirf 0:05 se 0:20 tak rakho', keep(5, 20)],
  ['0:05 se lekar 0:20 tak rakho', keep(5, 20)],
  ['5 second se 20 second tak ka video rakho', keep(5, 20)],
  ['paanch se bees second tak rakho', keep(5, 20)],
  ['सिर्फ पांच से बीस सेकंड तक रखो', keep(5, 20)],
  ['awaj hatao', mute],
  ['upar text likho Namaste dosto', text('Namaste dosto')],
  ['upar likho: Namaste', text('Namaste')],
  // Wrong or unsupported input must never become some other edit.
  ['', null],
  ['blah blah', null],
  ['pehle second kaato', null],
  ['pehle 10 second rakho', null],
  ['0:05 se 0:20 tak kaato', null],
  ['0:75 se 1:80 tak rakho', null],
  ['speed karo', null],
  ['10 second kaato', null],
  ['upar likho', null],
  ['awaaz badhao', null],
  ['youtube kholo', null],
  ['पहले दस किलो काटो', null],
];

for (const [command, expected] of commands) {
  test(`video: "${command}"`, () => assert.deepEqual(parseEdit(command), expected));
}

const apply = (state, ...edits) => edits.reduce((s, edit) => {
  const result = applyEdit(s, edit);
  assert.ok(result.state, result.error);
  assert.ok(result.say);
  return result.state;
}, state);
const range = ({ start, end }) => [start, end];

test('cuts use the video as it is now, also after a speed change', () => {
  const start = newState(60, true);
  assert.deepEqual(range(apply(start, cutStart(10), cutEnd(5))), [10, 55]);
  assert.deepEqual(range(apply(start, cutStart(10), keep(5, 20))), [15, 30]);
  assert.deepEqual(range(apply(start, speed(2), cutStart(10))), [20, 60]);
  assert.deepEqual(range(apply(start, speed(2), keep(5, 10))), [10, 20]);
  assert.deepEqual(range(apply(start, cutStart(10), keep(5, 999))), [15, 60]);
  assert.deepEqual(range(start), [0, 60], 'the old state is not changed');
});

test('the sentence says the new length', () => {
  assert.match(applyEdit(newState(60, true), cutStart(10)).say, /10 second.*0:50/);
  assert.match(applyEdit(newState(60, true), speed(2)).say, /2x.*0:30/);
  assert.match(applyEdit(newState(60, true), keep(5, 999)).say, /0:05.*1:00.*0:55/);
});

test('impossible edits are refused with a reason', () => {
  const state = newState(10, true);
  for (const edit of [cutStart(10), cutEnd(15), cutStart(0), keep(5, 5), keep(8, 3), keep(12, 20), speed(0), speed(10), text('x'.repeat(101))]) {
    const result = applyEdit(state, edit);
    assert.ok(result.error, JSON.stringify(edit));
    assert.equal(result.state, undefined);
  }
  assert.ok(applyEdit(apply(state, mute), mute).error);
  assert.ok(applyEdit(newState(10, false), mute).error, 'a silent video cannot be muted');
  assert.ok(applyEdit(apply(state, reel), reel).error);
});
