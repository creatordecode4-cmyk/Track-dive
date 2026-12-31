import { answer } from './ask.js';
import { APP_NAME, MAX_TEXT } from './config.js';
import { closest, parse } from './parser.js';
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
  $('send').disabled = true;
  $('thinking').textContent = 'Jawab aa raha hai…';
  scrollDown();
  const { failed, ...reply } = await answer(result, asked, mine);
  request = null;
  $('send').disabled = false;
  $('thinking').textContent = '';
  if (chat === asked) add(failed ? { ...reply, text: `${reply.text} Jaise:`, suggestions: closest(text, EXAMPLES) } : reply); // otherwise the user has moved to another chat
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
