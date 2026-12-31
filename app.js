import { APP_NAME, MAX_MESSAGES, MAX_TEXT } from './config.js';
import { buildAction, closest, parse } from './parser.js';
import { $, fillList, setupMic } from './ui.js';

const CHIPS = ['Gmail kholo', 'WhatsApp kholo', 'Jaipur ka rasta', 'Koi business idea do'];
const SHORTCUTS = { Gmail: 'gmail kholo', WhatsApp: 'whatsapp kholo', YouTube: 'youtube kholo', Maps: 'maps kholo', Search: 'google kholo' };
const EXAMPLES = [
  'Gmail kholo',
  'YouTube par Kishore Kumar ke gaane chalao',
  'गूगल पर आज का मौसम सर्च करो',
  'Delhi se Agra ka rasta dikhao',
  'petrol pump near me',
  'Rahul ko WhatsApp karo ki main aa raha hoon',
  'Rahul ko email likho ki kal meeting hai',
  'call 139',
  '500 ka 20 percent kitna hoga',
];
const ERRORS = {
  no_key: 'AI abhi set up nahi hai, isliye baatcheet nahi ho sakti. Commands chalte hain.',
  bad_key: 'AI ki key kaam nahi kar rahi. App ke owner ko Vercel me key check karni hogi.',
  quota: 'AI ki free limit abhi khatam ho gayi hai. Thodi der baad try karo.',
  too_many: 'Bahut jaldi-jaldi messages aa gaye. Ek minute ruk kar try karo.',
  timeout: 'AI ne time par jawab nahi diya. Dobara try karo.',
  blocked: 'Is baat ka jawab AI nahi de sakti. Alag tarah se poocho.',
  offline: 'Internet nahi chal raha. Connection check karke dobara try karo.',
  ai_error: 'AI se jawab nahi mila. Thodi der baad try karo.',
};
const MAX_CHATS = 20;

document.title = APP_NAME;
$('app-name').textContent = APP_NAME;

/* ---------- saved chats, only in this browser ---------- */

// Storage may be blocked, full or damaged. The app works without it.
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* keep it for this visit only */ }
}
const isMessage = (m) => typeof m?.text === 'string' && ['user', 'assistant'].includes(m.role)
  && (m.url === undefined || /^(?:https|tel|mailto|whatsapp):/.test(m.url));

const saved = read('chats');
let chats = Array.isArray(saved) ? saved.filter((c) => Array.isArray(c) && c.length && c.every(isMessage)) : [];
let chat = chats[0] ?? []; // newest first; an empty chat is not saved
try {
  localStorage.removeItem('history'); // the command list of the previous version
} catch { /* blocked storage */ }

/* ---------- the conversation ---------- */

const scrollDown = () => { $('chat').scrollTop = $('chat').scrollHeight; };

function bubble({ role, text, note, url, suggestions = [] }) {
  const item = document.createElement('li');
  item.className = role;
  const add = (tag, props) => item.appendChild(Object.assign(document.createElement(tag), props));
  add('p', { textContent: text });
  if (note) add('p', { textContent: note, className: 'small' });
  if (url) add('a', { textContent: 'Kholo', className: 'button', href: url, target: url.startsWith('https:') ? '_blank' : '_self', rel: 'noopener noreferrer' });
  if (suggestions.length) fillList(add('ul', { className: 'chips' }), suggestions, send);
  return item;
}

function add(message) {
  chat.push(message);
  chats = [chat, ...chats.filter((other) => other !== chat)].slice(0, MAX_CHATS);
  save('chats', chats);
  $('empty').hidden = true;
  $('messages').append(bubble(message));
  scrollDown();
  if (message.role === 'assistant') speak(message.text);
}

function openChat(next) {
  request?.abort();
  window.speechSynthesis?.cancel();
  chat = next;
  $('messages').replaceChildren(...chat.map(bubble));
  $('empty').hidden = Boolean(chat.length);
  $('past').hidden = !chats.length;
  $('past-list').replaceChildren(...chats.map((old) => {
    const item = document.createElement('li');
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: old[0].text });
    button.addEventListener('click', () => openChat(old));
    item.append(button);
    return item;
  }));
  scrollDown();
}

let dropSpeech = false; // true when the text was sent before the mic had finished
let request = null; // the running question, so a new chat can stop it

// Asks our own server. Throws an Error whose message is a key of ERRORS.
async function askAI(signal) {
  // Commands handled on the phone are never sent: they may hold names, numbers or private messages.
  const messages = chat.filter((m) => m.ai).slice(-MAX_MESSAGES).map(({ role, text }) => ({ role, text: text.slice(0, MAX_TEXT) }));
  let response;
  try {
    response = await fetch('api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages }), signal });
  } catch (error) {
    throw new Error(error.name === 'AbortError' ? 'timeout' : 'offline');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || typeof body?.reply !== 'string') throw new Error(body?.error ?? 'ai_error');
  return body;
}

async function send(input) {
  const text = input.trim();
  if (!text || request) return;
  window.speechSynthesis?.cancel();
  if ($('mic').classList.contains('listening')) {
    dropSpeech = true;
    $('mic').click();
  }
  $('command').value = '';
  $('status').textContent = '';
  const result = parse(text);
  if (result.type !== 'unknown' && !result.guess) {
    add({ role: 'user', text });
    add({ role: 'assistant', text: result.say, url: result.url });
    return;
  }

  add({ role: 'user', text, ai: true });
  const mine = new AbortController();
  request = mine;
  const asked = chat;
  const timer = setTimeout(() => mine.abort(), 25000);
  $('send').disabled = true;
  $('thinking').textContent = 'Jawab aa raha hai…';
  scrollDown();
  let answer;
  try {
    const { reply, action } = await askAI(mine.signal);
    const built = buildAction(action?.type, action?.query);
    answer = { role: 'assistant', text: reply, note: built?.say, url: built?.url, ai: true };
  } catch (error) {
    const why = ERRORS[error.message] ?? ERRORS.ai_error;
    answer = result.guess
      ? { role: 'assistant', text: `${why}\n${result.say}`, url: result.url }
      : { role: 'assistant', text: `${why} Jaise:`, suggestions: closest(text, EXAMPLES) };
  }
  clearTimeout(timer);
  request = null;
  $('send').disabled = false;
  $('thinking').textContent = '';
  if (chat === asked) add(answer); // otherwise the user has moved to another chat
}

$('new-chat').addEventListener('click', () => {
  openChat([]);
  $('command').focus();
});
$('delete-chats').addEventListener('click', () => {
  if (!confirm('Saari chats is phone se mit jayengi. Mitana hai?')) return;
  chats = [];
  save('chats', chats);
  openChat([]);
});

/* ---------- input box ---------- */

$('command').maxLength = MAX_TEXT;
$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  send($('command').value);
});
$('command').addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  send($('command').value);
});

// iPhones do not shrink the page when the keyboard opens, so follow the visible area.
function fitScreen() {
  const { height, offsetTop, scale } = window.visualViewport;
  if (scale > 1.01) return; // the user is zooming in
  document.documentElement.style.setProperty('--height', `${height}px`);
  document.documentElement.style.setProperty('--top', `${offsetTop}px`);
  scrollDown();
}
if (window.visualViewport) {
  visualViewport.addEventListener('resize', fitScreen);
  visualViewport.addEventListener('scroll', fitScreen);
}

$('shortcuts').replaceChildren(...Object.entries(SHORTCUTS).map(([name, command]) => {
  const { url } = parse(command);
  const item = document.createElement('li');
  item.append(Object.assign(document.createElement('a'), { textContent: name, href: url, target: url.startsWith('https:') ? '_blank' : '_self', rel: 'noopener noreferrer' }));
  return item;
}));
$('more').addEventListener('click', () => $('sheet').showModal());
$('sheet').addEventListener('click', () => $('sheet').close()); // a shortcut, the button or outside the sheet

/* ---------- voice ---------- */

const language = () => document.querySelector('input[name="lang"]:checked').value;

function speak(text) {
  if (!$('speak').checked || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text), { lang: language() }));
}
$('speak-option').hidden = !window.speechSynthesis;
$('speak').checked = read('speak') === true;
$('speak').addEventListener('change', () => {
  save('speak', $('speak').checked);
  window.speechSynthesis?.cancel();
  speak('Bolkar jawab chalu hai.'); // iPhones only allow speech that first starts with a tap
});

const setBox = (text) => { if (!dropSpeech) $('command').value = text.slice(0, MAX_TEXT); };
setupMic(setBox, {
  onLive: setBox,
  onState: (on) => {
    if (on) {
      dropSpeech = false;
      window.speechSynthesis?.cancel(); // the mic must not hear the app
    }
    $('mic').setAttribute('aria-label', on ? 'Sunna band karo' : 'Bolo');
  },
});

fillList($('chips'), CHIPS, send);
openChat(chat);
