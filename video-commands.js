// Video edit commands. No DOM and no video work here: text in, plain objects out.
import { FILLER, NUMBER_WORDS, POLITE, line, normalise, word } from './parser.js';

const VERB = 'karo|kar do|kardo|banao|bana do|badlo|badal do|करो|कर दो|बनाओ|बना दो|बदलो|बदल दो';
const CUT = 'kaa?to|kaa?t do|kaa?t|hatao|hata do|nikalo|nikal do|(?:cut|remove|delete|trim|कट|डिलीट) (?:karo|kar do|करो|कर दो)|cut|काटो|काट दो|हटाओ|हटा दो|निकालो|निकाल दो';
const SEC = 'seconds?|secs?|s|सेकंड|सेकेंड|सेकण्ड|सेकेण्ड';
const MIN = 'minutes?|mins?|मिनट';
const FIRST = '(?:pehl[aei]|pahl[aei]|shuru|starting|first|पहल[ाेी]|शुरू)(?: (?:ke|se|के|से))?|shuruaati|शुरुआती';
const LAST = '(?:aa?kh?i?ri?|end|last|आख़?ि?री?|अंतिम|लास्ट)(?: (?:ke|se|के|से))?';
const TIME = `\\d+(?::\\d+)+|\\d+ ?(?:${MIN}) \\d+ ?(?:${SEC})|\\d+(?:\\.\\d+)? ?(?:${MIN}|${SEC})`;
// Numbers above 10 that people often say. Speech engines mostly write digits.
const MORE_NUMBERS = { 15: 'pandrah|fifteen|पंद्रह|पन्द्रह', 20: 'bees|twenty|बीस', 30: 'tees|thirty|तीस' };
const SPEED = 'speed|स्पीड|raftaa?r|रफ़?्तार';
const TIMES = 'x|एक्स|guna|गुना|times';

// "1:20", "1 minute 20 second" or "5 second" to seconds. NaN when it is not a real time.
function seconds(time) {
  if (time.includes(':')) {
    const parts = time.split(':').map(Number);
    return parts.slice(1).some((part) => part > 59) ? NaN : parts.reduce((total, part) => total * 60 + part, 0);
  }
  return [...time.matchAll(new RegExp(`([\\d.]+) ?(${MIN})?`, 'giu'))]
    .reduce((total, [, number, minutes]) => total + number * (minutes ? 60 : 1), 0);
}

// Returns an edit, or null when the command is not understood.
export function parseEdit(input) {
  const spoken = normalise(input);
  const written = spoken.match(line(`(?:(?:${FILLER}) )?(?:video (?:ke |par |ke par )?)?(?:upar|oopar|ऊपर) (?:text |टेक्स्ट )?(?:likho|likh do|लिखो|लिख दो):? (?<value>.+)`))
    ?? spoken.match(line('(?:video (?:ke )?)?(?:upar|oopar|ऊपर) (?<value>.+) (?:likho|likh do|लिखो|लिख दो)'));
  if (written) return { type: 'text', value: written.groups.value };

  let t = spoken.replace(/[।?!.\s]+$/u, '')
    .replace(new RegExp(`^(?:(?:${FILLER}|is|isko|ise|इसको|इसे|video|वीडियो|ke|ki|ko|के|की|को) )+`.normalize('NFC'), 'iu'), '')
    .replace(new RegExp(` (?:${POLITE})$`.normalize('NFC'), 'iu'), '');
  // Number words only before a unit, because "do" is also part of "hata do".
  for (const [n, src] of Object.entries({ ...NUMBER_WORDS, ...MORE_NUMBERS })) {
    t = t.replace(word(`(?:${src})(?= (?:${SEC}|${MIN}|${TIMES})(?: |$)| (?:se|से) .+ (?:tak|तक)(?: |$))`, 'giu'), n);
  }

  if (line(`undo(?: (?:${VERB}))?|अन ?डू(?: (?:${VERB}))?|(?:wapas|वापस) (?:${VERB})|(?:pichh?la|last|aakhri|पिछला|आख़?िरी) (?:edit|change|badlaa?v|बदलाव) (?:${CUT})`).test(t)) return { type: 'undo' };
  if (line(`(?:aa?waa?[zj]|sound|audio|आवाज़?|साउंड) (?:${CUT}|(?:band|off|mute|बंद|म्यूट) (?:${VERB}))|(?:remove|cut) (?:the )?(?:audio|sound)|(?:mute|म्यूट)(?: (?:${VERB}))?`).test(t)) return { type: 'mute' };
  if (line(`(?:reels?|रील|shorts?|9 ?: ?16|vertical|वर्टिकल)(?: (?:ki|ka|का|की))?(?: (?:size|साइज़?))?(?: (?:me|mein|में))?(?: (?:${VERB}))?`).test(t)) return { type: 'reel' };

  const rate = t.match(line(`(?:${SPEED}) (?<n>\\d+(?:\\.\\d+)?)(?: ?(?:${TIMES}))?(?: (?:${VERB}))?|(?<m>\\d+(?:\\.\\d+)?) ?(?:${TIMES})(?: (?:${SPEED}))?(?: (?:${VERB}))?`));
  if (rate) return { type: 'speed', value: Number(rate.groups.n ?? rate.groups.m) };
  if (line(`(?:${SPEED}) (?:double|dugni|डबल|दुगनी)(?: (?:${VERB}))?|(?:double|dugni|डबल|दुगनी) (?:${SPEED})(?: (?:${VERB}))?`).test(t)) return { type: 'speed', value: 2 };
  if (line(`(?:${SPEED}) (?:aadhi|half|आधी)(?: (?:${VERB}))?|(?:aadhi|half|आधी) (?:${SPEED})(?: (?:${VERB}))?|(?:slow motion|स्लो मोशन)(?: (?:${VERB}))?`).test(t)) return { type: 'speed', value: 0.5 };

  for (const [type, WHERE] of [['cutStart', FIRST], ['cutEnd', LAST]]) {
    const cut = t.match(line(`(?:${WHERE}) (?<time>${TIME})(?: (?:ko|को))? (?:${CUT})`)) ?? t.match(line(`(?:cut|remove|trim|delete) (?:the )?(?:${WHERE}) (?<time>${TIME})`));
    if (cut) return Number.isNaN(seconds(cut.groups.time)) ? null : { type, seconds: seconds(cut.groups.time) };
  }

  // "5 se 20 second": the first number takes the unit of the second.
  t = t.replace(new RegExp(`(^|keep |from |sirf |सिर्फ |only )(\\d+(?:\\.\\d+)?) (se|से|to)(?: (?:lekar|लेकर))? (\\d+(?:\\.\\d+)?) ?(${MIN}|${SEC})`.normalize('NFC'), 'iu'), '$1$2 $5 $3 $4 $5');
  const part = t.match(line(`(?:(?:sirf|only|सिर्फ) )?(?<from>${TIME}) (?:se|से|to)(?: (?:lekar|लेकर))? (?<to>${TIME})(?: (?:tak|तक))?(?: (?:ka|का|wala|वाला))?(?: (?:part|hissa|video|हिस्सा|वीडियो))? (?:rakho|rakh do|keep karo|रखो|रख दो)`))
    ?? t.match(line(`keep (?:from )?(?<from>${TIME}) to (?<to>${TIME})`));
  if (!part) return null;
  const [from, to] = [seconds(part.groups.from), seconds(part.groups.to)];
  return Number.isNaN(from + to) ? null : { type: 'keep', from, to };
}

/* ---------- what the edits add up to ---------- */

// "start" and "end" are seconds in the original file. Every result is made from the original.
export const newState = (duration, hasAudio) => ({ start: 0, end: duration, speed: 1, mute: !hasAudio, reel: false, text: '' });

export const length = (state) => (state.end - state.start) / state.speed;

export function clock(time) {
  const total = Math.round(time);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// Returns { state, say } or { error }. Times in the edit are those of the video as it is now.
export function applyEdit(state, edit) {
  const now = length(state);
  const done = (change, say) => {
    const next = { ...state, ...change };
    return { state: next, say: `${say} Naya video: ${clock(length(next))}.` };
  };
  switch (edit.type) {
    case 'cutStart':
    case 'cutEnd': {
      if (!(edit.seconds > 0)) return { error: 'Kitne second kaatne hain? Jaise "pehle 10 second kaato".' };
      if (edit.seconds >= now) return { error: `Video sirf ${clock(now)} ka hai, itna nahi kaat sakte.` };
      const cut = edit.seconds * state.speed;
      return edit.type === 'cutStart'
        ? done({ start: state.start + cut }, `Pehle ${edit.seconds} second hatenge.`)
        : done({ end: state.end - cut }, `Aakhri ${edit.seconds} second hatenge.`);
    }
    case 'keep': {
      const to = Math.min(edit.to, now);
      if (edit.from >= to) return { error: `Yeh time sahi nahi hai. Video ${clock(now)} ka hai.` };
      return done(
        { start: state.start + edit.from * state.speed, end: state.start + to * state.speed },
        `Sirf ${clock(edit.from)} se ${clock(to)} tak ka hissa rahega.`,
      );
    }
    case 'mute':
      return state.mute ? { error: 'Is video me pehle se awaaz nahi hai.' } : done({ mute: true }, 'Awaaz hat jayegi.');
    case 'reel':
      return state.reel ? { error: 'Video pehle se reel size me hai.' } : done({ reel: true }, 'Video reel size (9:16) me beech se crop hoga.');
    case 'speed':
      if (!(edit.value >= 0.25 && edit.value <= 4)) return { error: 'Speed 0.25x se 4x tak ho sakti hai.' };
      return done({ speed: edit.value }, `Speed original ki ${edit.value}x hogi. Awaaz ${edit.value > 1 ? 'patli' : edit.value < 1 ? 'bhaari' : 'normal'} hogi.`);
    case 'text':
      if (edit.value.length > 100) return { error: 'Text 100 letters se chhota rakho.' };
      return done({ text: edit.value }, `Video me upar likha hoga: "${edit.value}".`);
    default:
      throw new TypeError(`Unknown edit: ${edit.type}`);
  }
}
