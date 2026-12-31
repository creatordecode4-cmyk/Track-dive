import { APP_NAME } from './config.js';
import { closest, parse } from './parser.js';

const $ = (id) => document.getElementById(id);
const EXAMPLES = [
  'YouTube par Kishore Kumar ke gaane chalao',
  'गूगल पर आज का मौसम सर्च करो',
  'Delhi se Agra ka rasta dikhao',
  'petrol pump near me',
  'Rahul ko WhatsApp karo ki main aa raha hoon',
  'call 139',
  '500 ka 20 percent kitna hoga',
  'open wikipedia.org',
  'mera gmail kholo',
  'Rahul ko email likho ki kal meeting hai',
];

// Fills a list with buttons that run a command when tapped.
function fillList(list, commands) {
  list.replaceChildren(...commands.map((command) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = command;
    button.addEventListener('click', () => show(command));
    const item = document.createElement('li');
    item.append(button);
    return item;
  }));
}

// History stays in this browser. Storage may be blocked or damaged; the app works without it.
let history = [];
try {
  const saved = JSON.parse(localStorage.getItem('history'));
  if (Array.isArray(saved)) history = saved.filter((command) => typeof command === 'string');
} catch { /* start empty */ }

function setHistory(commands) {
  history = commands;
  fillList($('history'), history);
  $('history-section').hidden = !history.length;
  try {
    localStorage.setItem('history', JSON.stringify(history));
  } catch { /* keep it for this visit only */ }
}
setHistory(history);
$('clear-history').addEventListener('click', () => setHistory([]));

document.title = APP_NAME;
$('app-name').textContent = APP_NAME;

// Shows what will happen. Nothing opens until the user taps the link.
function show(text) {
  const { type, say, url } = parse(text);
  const failed = type === 'unknown' || type === 'incomplete';
  $('command').value = text;
  $('heard').textContent = text || '(kuch nahi)';
  $('will').textContent = type === 'calc' ? 'Jawab' : failed ? 'Abhi kuch nahi khulega' : 'Yeh hoga';
  $('say').textContent = say;
  $('open').hidden = !url;
  if (url) {
    $('open').href = url;
    $('open').target = url.startsWith('https:') ? '_blank' : '_self';
  } else {
    $('open').removeAttribute('href');
  }
  fillList($('suggestions'), type === 'unknown' ? closest(text, EXAMPLES) : []);
  if (text) setHistory([text, ...history.filter((command) => command !== text)].slice(0, 10));
  $('result').hidden = false;
  $('result').scrollIntoView({ block: 'nearest' });
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  $('command').blur(); // closes the phone keyboard so the result is visible
  show($('command').value.trim());
});

fillList($('examples'), EXAMPLES);

const MIC_ERRORS = {
  'not-allowed': 'Mic ki permission nahi mili. Browser settings me is site ke liye mic allow karo, ya likhkar use karo.',
  'service-not-allowed': 'Is browser ne speech service band rakhi hai. Likhkar use karo.',
  'audio-capture': 'Mic nahi mila ya koi doosri app use kar rahi hai.',
  'network': 'Internet ki dikkat se awaaz samajh nahi aayi. Dobara try karo ya likho.',
  'no-speech': 'Kuch sunai nahi diya. Dobara bolo.',
  'language-not-supported': 'Yeh bhasha is browser me nahi chalti. Doosri bhasha chuno ya likho.',
  'aborted': '',
};

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
$('voice').hidden = !Recognition;
$('no-voice').hidden = Boolean(Recognition);

if (Recognition) {
  const recognition = new Recognition();
  recognition.interimResults = true;
  let listening = false;
  let heard = '';
  let failed = false;

  const setListening = (on) => {
    listening = on;
    $('mic').classList.toggle('listening', on);
    $('mic').textContent = on ? '⏹ Sun raha hoon, rokne ke liye dabao' : '🎤 Bolo';
  };

  $('mic').addEventListener('click', () => {
    if (listening) {
      recognition.stop();
      return;
    }
    heard = '';
    failed = false;
    $('status').textContent = '';
    recognition.lang = document.querySelector('input[name="lang"]:checked').value;
    try {
      recognition.start();
      setListening(true);
    } catch {
      $('status').textContent = 'Mic abhi busy hai. Ek second ruk kar dobara dabao.';
    }
  });

  recognition.addEventListener('result', (event) => {
    heard = Array.from(event.results, (result) => result[0].transcript).join(' ').trim();
    $('status').textContent = heard;
  });
  recognition.addEventListener('error', (event) => {
    failed = true;
    $('status').textContent = MIC_ERRORS[event.error] ?? 'Mic me dikkat aayi. Dobara try karo ya likho.';
  });
  // "end" always fires last, also after an error or when nothing was recognised.
  recognition.addEventListener('end', () => {
    setListening(false);
    if (heard && !failed) {
      $('status').textContent = '';
      show(heard);
    } else if (!failed) {
      $('status').textContent = MIC_ERRORS['no-speech'];
    }
  });
}
