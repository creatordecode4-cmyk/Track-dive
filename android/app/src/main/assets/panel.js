// The panel that opens from the Android bubble. Panel.kt provides window.phone and calls window.fromPhone.
import { answer } from './ask.js';
import { isKnownSite, parse } from './parser.js';

const $ = (id) => document.getElementById(id);
const GREETING = 'Hey, aaj kya karna hai?';
// Keys are the error numbers of Android's SpeechRecognizer.
const MIC_ERRORS = {
  1: 'Internet dheema hai. Dobara bolo.',
  2: 'Internet nahi chal raha. Connection check karke dobara bolo.',
  3: 'Mic nahi chala. Koi doosri app mic use kar rahi ho to use band karo.',
  6: 'Kuch sunai nahi diya. "Bolo" dabakar dobara bolo.',
  7: 'Samajh nahi aaya. "Bolo" dabakar dobara bolo.',
  8: 'Mic abhi busy hai. Ek second ruk kar dobara dabao.',
  9: 'Mic ki permission nahi hai. TrackDive app kholo aur mic allow karo.',
  12: 'Is phone me yeh bhasha nahi chalti. Doosri bhasha chuno.',
  13: 'Is bhasha ka voice data phone me nahi hai. Doosri bhasha chuno.',
  none: 'Is phone me awaaz samajhne wali service nahi hai. Play Store se Google app install ya update karo.',
};
// These only open a page or an app. Drafts, calls, spelled-out addresses and everything the AI suggests wait for a tap.
const opensAtOnce = ({ type, url }) => ['youtube', 'google', 'maps', 'directions'].includes(type) || (type === 'website' && isKnownSite(url));

const chat = []; // only while the panel is open
let listening = false;
let asking = false;
let live = null; // the bubble with the words heard so far
let afterSpeech = null;

const language = () => document.querySelector('input[name="lang"]:checked').value;
const scrollDown = () => { $('chat').scrollTop = $('chat').scrollHeight; };

function add(message) {
  chat.push(message);
  const item = document.createElement('li');
  item.className = message.role;
  const part = (tag, props) => item.appendChild(Object.assign(document.createElement(tag), props));
  part('p', { textContent: message.text });
  if (message.note) part('p', { textContent: message.note, className: 'small' });
  if (message.url) part('button', { type: 'button', textContent: 'Kholo', className: 'button' }).addEventListener('click', () => window.phone.open(message.url));
  $('messages').append(item);
  scrollDown();
}

function setListening(on) {
  listening = on;
  $('mic').classList.toggle('listening', on);
  $('mic').setAttribute('aria-pressed', on);
  $('mic').textContent = on ? 'Sun raha hoon…' : 'Bolo';
  if (on) return;
  live?.remove();
  live = null;
}

function listen() {
  afterSpeech = null;
  if (listening || asking) return;
  $('status').textContent = '';
  setListening(true);
  window.phone.listen(language()); // also stops the voice, so the mic does not hear the app
}

async function handle(text) {
  const result = parse(text);
  if (result.type !== 'unknown' && !result.guess) {
    add({ role: 'user', text });
    add({ role: 'assistant', text: result.say, url: result.url });
    if (opensAtOnce(result)) window.phone.open(result.url);
    else window.phone.speak(result.say, language());
    return;
  }
  add({ role: 'user', text, ai: true });
  asking = true;
  $('mic').disabled = true;
  $('thinking').textContent = 'Jawab aa raha hai…';
  scrollDown();
  const reply = await answer(result, chat, new AbortController());
  asking = false;
  $('mic').disabled = false;
  $('thinking').textContent = '';
  add(reply);
  window.phone.speak(reply.text, language());
}

const events = {
  // The voice has finished, or there is no voice on this phone.
  spoken() { afterSpeech?.(); },
  partial(text) {
    if (!listening || !text) return;
    if (!live) {
      live = Object.assign(document.createElement('li'), { className: 'user live' });
      $('messages').append(live);
    }
    live.textContent = text;
    scrollDown();
  },
  heard(text) {
    if (!listening) return;
    setListening(false);
    if (text.trim()) handle(text.trim());
    else $('status').textContent = MIC_ERRORS[7];
  },
  micError(code) {
    if (!listening) return;
    setListening(false);
    $('status').textContent = MIC_ERRORS[code] ?? 'Mic me dikkat aayi. Dobara try karo.';
  },
  cannotOpen() { $('status').textContent = 'Yeh nahi khula. Shayad iski app phone me nahi hai.'; },
};
window.fromPhone = (event, value) => events[event](value);

$('mic').addEventListener('click', () => (listening ? window.phone.stopListening() : listen()));

const saved = localStorage.getItem('lang');
for (const radio of document.querySelectorAll('input[name="lang"]')) {
  if (radio.value === saved) radio.checked = true;
  radio.addEventListener('change', () => localStorage.setItem('lang', radio.value));
}

$('status').textContent = '';
add({ role: 'assistant', text: GREETING });
afterSpeech = listen;
window.phone.speak(GREETING, language());
setTimeout(() => afterSpeech?.(), 6000); // in case the phone never reports the end of the greeting
