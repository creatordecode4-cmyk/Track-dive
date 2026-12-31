import { APP_NAME } from './config.js';
import { closest, parse } from './parser.js';
import { $, fillList, setupMic } from './ui.js';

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

// History stays in this browser. Storage may be blocked or damaged; the app works without it.
let history = [];
try {
  const saved = JSON.parse(localStorage.getItem('history'));
  if (Array.isArray(saved)) history = saved.filter((command) => typeof command === 'string');
} catch { /* start empty */ }

function setHistory(commands) {
  history = commands;
  fillList($('history'), history, show);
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
  fillList($('suggestions'), type === 'unknown' ? closest(text, EXAMPLES) : [], show);
  if (text) setHistory([text, ...history.filter((command) => command !== text)].slice(0, 10));
  $('result').hidden = false;
  $('result').scrollIntoView({ block: 'nearest' });
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  $('command').blur(); // closes the phone keyboard so the result is visible
  show($('command').value.trim());
});

fillList($('examples'), EXAMPLES, show);

setupMic(show);
