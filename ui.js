// Page parts shared by the chat screen and the video screen.
export const $ = (id) => document.getElementById(id);

// Fills a list with buttons. Tapping one passes its command to onPick.
export function fillList(list, commands, onPick) {
  list.replaceChildren(...commands.map((command) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = command;
    button.addEventListener('click', () => onPick(command));
    const item = document.createElement('li');
    item.append(button);
    return item;
  }));
}

const MIC_ERRORS = {
  'not-allowed': 'Mic ki permission nahi mili. Browser settings me is site ke liye mic allow karo, ya likhkar use karo.',
  'service-not-allowed': 'Is browser ne speech service band rakhi hai. Likhkar use karo.',
  'audio-capture': 'Mic nahi mila ya koi doosri app use kar rahi hai.',
  'network': 'Internet ki dikkat se awaaz samajh nahi aayi. Dobara try karo ya likho.',
  'no-speech': 'Kuch sunai nahi diya. Dobara bolo.',
  'language-not-supported': 'Yeh bhasha is browser me nahi chalti. Doosri bhasha chuno ya likho.',
  'aborted': '',
};

// Connects the mic button. onText gets the final text, onLive the text while speaking, onState true while listening.
export function setupMic(onText, {
  onLive = (text) => { $('status').textContent = text; },
  onState = (on) => { $('mic').textContent = on ? '⏹ Sun raha hoon, rokne ke liye dabao' : '🎤 Bolo'; },
} = {}) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  $('voice').hidden = !Recognition;
  $('no-voice').hidden = Boolean(Recognition);
  if (!Recognition) return;

  const recognition = new Recognition();
  recognition.interimResults = true;
  let listening = false;
  let heard = '';
  let failed = false;

  const setListening = (on) => {
    listening = on;
    $('mic').classList.toggle('listening', on);
    onState(on);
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
    onLive(heard);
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
      onText(heard);
    } else if (!failed) {
      $('status').textContent = MIC_ERRORS['no-speech'];
    }
  });
}
