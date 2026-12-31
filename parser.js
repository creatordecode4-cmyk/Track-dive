// Rule-based command parser. No network, no DOM: text in, plain object out.
// Hindi patterns are written for NFC text, where nukta letters are two characters.

// Matches whole words in both scripts (\b only understands Latin letters).
export const word = (src, flags = 'iu') =>
  new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${src})(?![\\p{L}\\p{M}\\p{N}])`.normalize('NFC'), flags);
export const line = (src) => new RegExp(`^(?:${src})$`.normalize('NFC'), 'iu');

const AT = 'par|pe|mein|me|पर|पे|में';
const DO = 'karo|kar do|kardo|kariye|kijiye|karna|करो|कर दो|करिए|कीजिए|करें|करना';
const OPEN = `(?:open|ओपन) (?:${DO})|khol do|kholo|kholiye|khol|खोल दो|खोलो|खोलिए|खोल|kholna hai|खोलना है`;
const SHOW = 'dikhao|dikha do|dikhaiye|batao|bata do|दिखाओ|दिखा दो|दिखाइए|बताओ|बता दो';
const PLAY = `(?:play|प्ले) (?:${DO})|chalao|chala do|bajao|baja do|sunao|suna do|lagao|laga do|चलाओ|चला दो|बजाओ|बजा दो|सुनाओ|सुना दो|लगाओ|लगा दो`;
const FIND = `(?:search|find|सर्च) (?:${DO})|dh?oo?ndh?o|dh?undh?o|dhoondh? do|khojo|khoj do|ढ[ूु][ंँ]ढ़?ो|ढ[ूु][ंँ]ढ़? दो|खोजो|खोज दो`;
const SEND = `bhejo|bhej do|bhejiye|likho|likh do|भेजो|भेज दो|भेजिए|लिखो|लिख दो|${DO}`;
const SAY = `${SEND}|bolo|bol do|kaho|keh do|बोलो|बोल दो|कहो|कह दो`;
const MESSAGE = 'message|msg|मैसेज|मेसेज|संदेश';
export const POLITE = 'please|plz|प्लीज़?|कृपया';
// Ignored in "open" commands and before a command, never inside a message or search text.
export const FILLER = `${POLITE}|zara|jara|ज़?रा|mujhe|मुझे|mer[aei]|my|मेर[ाेी]`;

const LEAD = new RegExp(`^(?:${POLITE}|and|aur|और|search for|search|look up|find|show me|show|play|watch|open|for|${OPEN}|${DO})\\s+`.normalize('NFC'), 'iu');
const TRAIL = new RegExp(`\\s+(?:${POLITE}|${OPEN}|${SHOW}|${PLAY}|${FIND}|${DO})$`.normalize('NFC'), 'iu');

const SERVICES = {
  whatsapp: "what'?s ?app|(?:व्हा|व्हॉ|वॉ|वा)ट्स ?(?:एप्प|एप|ऐप|अप|ऍप)",
  youtube: 'you ?tube|य[ूु] ?ट्यूब',
  maps: `(?:google|गूगल) (?:maps?|मैप्?स?)|(?:on|in) (?:the )?maps?|(?:maps?|मैप्?स?|नक्शे)(?= (?:${AT}|${OPEN}) )|(?:maps?|मैप्?स?)(?= (?:${OPEN})$)|(?<=^open )maps?$`,
  google: 'google|गूगल',
};

// [names, address]. The first name is the plain Latin one, used for "फ्लिपकार्ट.com".
const SITES = [
  [`whatsapp|${SERVICES.whatsapp}`, 'whatsapp://send'], // the app itself; WhatsApp has no plain https link for this
  [`youtube|${SERVICES.youtube}`, 'www.youtube.com'],
  ['maps|(?:google |गूगल )?(?:maps?|मैप्?स?)', 'www.google.com/maps'],
  [SERVICES.google, 'www.google.com'],
  ['gmail|जीमेल', 'mail.google.com'],
  ['facebook|फ़?ेसबुक', 'www.facebook.com'],
  ['instagram|insta|इंस्टाग्राम', 'www.instagram.com'],
  ['amazon|अमेज़?न|अमेज़?ॉन', 'www.amazon.in'],
  ['flipkart|फ्लिपकार्ट', 'www.flipkart.com'],
  ['irctc|आईआरसीटीसी', 'www.irctc.co.in'],
  ['wikipedia|विकिपीडिया', 'www.wikipedia.org'],
  ['twitter|ट्विटर', 'x.com'],
  ['telegram|टेलीग्राम|टेलिग्राम', 'web.telegram.org'],
  ['drive|google drive|(?:गूगल )?ड्राइव', 'drive.google.com'],
  ['photos|google photos?|(?:गूगल )?फ़?ोटो(?:ज़?|स)?', 'photos.google.com'],
  ['calendar|google calendar|(?:गूगल )?कै?ले[ंन]्?डर', 'calendar.google.com'],
  ['translate|google translate|(?:गूगल )?ट्रांसलेट', 'translate.google.com'],
  ['spotify|स्पॉटिफ़?ाई|स्पॉटीफ़?ाई', 'open.spotify.com'],
];

const q = encodeURIComponent;
const incomplete = (say) => ({ type: 'incomplete', say });
const unknown = () => ({ type: 'unknown', say: 'Yeh command samajh nahi aaya. Neeche diye example try karo.' });

const youtube = (query) => ({
  type: 'youtube', query, say: `YouTube par search khulega: "${query}"`,
  url: `https://www.youtube.com/results?search_query=${q(query)}`,
});
const google = (query) => ({
  type: 'google', query, say: `Google par search khulega: "${query}"`,
  url: `https://www.google.com/search?q=${q(query)}`,
});
const maps = (query) => ({
  type: 'maps', query, say: `Google Maps par yeh jagah khulegi: "${query}"`,
  url: `https://www.google.com/maps/search/?api=1&query=${q(query)}`,
});
const directions = (to, from) => ({
  type: 'directions', to, from,
  say: `Google Maps par rasta khulega: ${from ? `"${from}" se` : 'tumhari location se'} "${to}" tak`,
  url: `https://www.google.com/maps/dir/?api=1${from ? `&origin=${q(from)}` : ''}&destination=${q(to)}`,
});
const whatsapp = (message, number, name) => {
  const who = number ? `+${number} ke liye` : name ? `(WhatsApp me "${name}" ko tum khud chuno)` : '(kisko bhejna hai, WhatsApp me chuno)';
  return {
    type: 'whatsapp', message, number, name, url: `https://wa.me/${number ?? ''}?text=${q(message)}`,
    say: `WhatsApp draft khulega ${who}: "${message}". Send tum khud dabaoge.`,
  };
};
const email = (message, to, name) => ({
  type: 'email', message, to, name, url: `mailto:${to ?? ''}?body=${q(message)}`,
  say: `Email draft khulega ${to ? `${to} ke liye` : name ? `("${name}" ka address tum khud daloge)` : '(address tum khud daloge)'}: "${message}". Send tum khud dabaoge.`,
});
const website = (url) => ({ type: 'website', url, say: `Yeh website khulegi: ${url}` });

function strip(text) {
  let before;
  let t = text.trim();
  do {
    before = t;
    t = t.replace(/[\s।?!.,]+$/u, '').replace(LEAD, '').replace(TRAIL, '').trim();
  } while (t !== before);
  // A command word on its own ("kholo") is not a query.
  return ` ${t} `.replace(TRAIL, '').trim() && !line(`open|play|search|show|find|${OPEN}|${PLAY}|${SHOW}|${FIND}|${DO}`).test(t) ? t : '';
}

/* ---------- calculator ---------- */

export const NUMBER_WORDS = [
  'zero|shunya|शून्य', 'one|ek|एक', 'two|do|दो', 'three|teen|तीन', 'four|chaa?r|चार', 'five|paa?nch|पांच|पाँच',
  'six|chh?ah?|छह|छः|छे', 'seven|saat|सात', 'eight|aath|आठ', 'nine|nau|नौ', 'ten|das|दस',
]; // shortcut: only 0-10 as words, extend if speech engines return bigger numbers as words.

const N = '(\\d+(?:\\.\\d+)?)';
const SENTENCES = [
  [`${N} ?% (?:of|ka|का) ${N}`, '$1*$2/100'],
  [`${N} (?:ka|ke|का|के) ${N} ?%`, '$1*$2/100'],
  [`${N} (?:mein|me|में) ${N} (?:jodo|jod do|add karo|जोड़ो|जोड़ दो)`, '$1+$2'],
  [`${N} (?:aur|and|और) ${N}(?: (?:jodo|jod do|add karo|जोड़ो|जोड़ दो))?`, '$1+$2'],
  [`${N} (?:mein se|me se|se|में से|से) ${N} (?:ghatao|ghata do|घटाओ|घटा दो)`, '$1-$2'],
  [`${N} ko ${N} se (?:bhaa?g do|divide karo)|${N} को ${N} से (?:भाग दो|डिवाइड करो)`, '$1$3/$2$4'],
  [`${N} (?:ko|को) ${N} (?:se|से) (?:guna karo|multiply karo|गुणा करो|गुना करो)`, '$1*$2'],
];
const OPERATORS = [
  ['plus|प्लस', '+'],
  ['minus|माइनस', '-'],
  ['into|times|guna|multiplied by|multiply by|गुणा|गुना|इंटू|x', '*'],
  ['divided by|divide by|by|bhaa?g|भाग|बटा', '/'],
];
const CALC_FILLER = "what is|what's|calculate|kitna|kitne|hota|hote|hoga|hai|hain|batao|equals?|कितना|कितने|होता|होते|होगा|है|हैं|बताओ";

function evaluate(source) {
  const tokens = source.match(/\d+(?:\.\d+)?|\.\d+|[-+*/()]/g);
  let i = 0;
  const atom = () => {
    const token = tokens[i++];
    if (token === '-') return -atom();
    if (token === '(') {
      const value = sum();
      return tokens[i++] === ')' ? value : NaN;
    }
    return token === undefined ? NaN : Number(token); // Number(')') is NaN
  };
  const product = () => {
    let value = atom();
    while (tokens[i] === '*' || tokens[i] === '/') value = tokens[i++] === '*' ? value * atom() : value / atom();
    return value;
  };
  const sum = () => {
    let value = product();
    while (tokens[i] === '+' || tokens[i] === '-') value = tokens[i++] === '+' ? value + product() : value - product();
    return value;
  };
  const value = sum();
  return i === tokens.length ? value : NaN;
}

function parseCalc(text) {
  let t = text.replace(/(\d),(?=\d)/g, '$1').replace(/[=?।]/g, ' ').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  t = t.replace(word('percent|per cent|प्रतिशत|परसेंट|फ़?ीसदी', 'giu'), '%').replace(/(\d)\s*x\s*(?=\d)/gi, '$1*');
  t = t.replace(word(CALC_FILLER, 'giu'), ' ').replace(/\s+/g, ' ').trim();
  for (const [src, replacement] of SENTENCES) {
    if (line(src).test(t)) t = t.replace(line(src), replacement);
  }
  NUMBER_WORDS.forEach((src, n) => { t = t.replace(word(src, 'giu'), n); });
  for (const [src, symbol] of OPERATORS) t = t.replace(word(src, 'giu'), symbol);
  if (!/^[-+*/().\d\s]+$/.test(t) || !/\d.*[-+*/].*\d/.test(t)) return null;

  const value = evaluate(t);
  if (Number.isNaN(value)) return null;
  if (!Number.isFinite(value)) return incomplete('Zero se bhaag nahi ho sakta (ya number bahut bada hai).');
  const result = Number(value.toPrecision(12)); // hides binary noise such as 0.30000000000000004
  const shown = result.toLocaleString('en-IN', { maximumFractionDigits: 10 });
  return { type: 'calc', result, say: `${t.replace(/\*/g, '×').replace(/\//g, '÷')} = ${shown}` };
}

/* ---------- websites ---------- */

function parseWebsite(text) {
  const t = strip(text.replace(word(`${FILLER}|na|ना`, 'giu'), ' '))
    .replace(word('ki website|ki site|website|की वेबसाइट|वेबसाइट|app', 'giu'), ' ').trim()
    .replace(/\s+(?:dot|डॉट)\s+/giu, '.').replace(/\.कॉम$/u, '.com').replace(/\.इन$/u, '.in');
  const known = SITES.find(([names]) => line(names).test(t));
  if (known?.[1].includes('://')) return { ...website(known[1]), say: 'WhatsApp app khulegi. Phone me WhatsApp install hona chahiye.' };
  if (known) return website(`https://${known[1]}/`);
  const latin = SITES.reduce((s, [names]) => s.replace(line(`(?:${names})(\\.\\S+)`), `${names.split('|')[0]}$1`), t);
  // Letters, digits, dots and hyphens only: no "user@host", ports or other schemes.
  const match = latin.match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(\/\S*)?$/i);
  return match && URL.canParse(`https://${match[1]}`) ? website(new URL(`https://${match[1]}${match[2] ?? ''}`).href) : null;
}

// True for the home page of a site or app from the list above, not for an address the user spelled out.
export const isKnownSite = (url) => SITES.some(([, address]) => url === (address.includes('://') ? address : `https://${address}/`));

/* ---------- phone numbers, calls, WhatsApp ---------- */

const PHONE = /\+?\d[\d\s().-]*\d/;

// Returns an international number, or the digits unchanged when it is not an Indian mobile.
function normalisePhone(raw) {
  const digits = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) return `+${digits}`;
  if (/^0?[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(-10)}`;
  return /^91[6-9]\d{9}$/.test(digits) ? `+${digits}` : digits;
}

function parseCall(text) {
  const t = text.replace(word(POLITE, 'giu'), ' ').replace(/[।?!.\s]+$/u, '').trim();
  const verbs = `${DO}|lagao|laga do|milao|mila do|लगाओ|लगा दो|मिलाओ|मिला दो`;
  const match = t.match(line(`(?:call|dial|phone|ring|कॉल|डायल)(?: to)? (?!(?:${verbs})$)(?<a>.+)`))
    ?? t.match(line(`(?:(?<a>.+?) )??(?:(?:par|pe|ko|पर|पे|को) )?(?:call|phone|fon|dial|कॉल|फ़?ोन|डायल) (?:${verbs})`))
    ?? t.match(line('(?<a>\\+?\\d[\\d\\s-]+) (?:call|phone|कॉल|फ़?ोन)'));
  if (!match) return null;
  const target = match.groups.a ?? '';
  const number = !/[*#]/.test(target) && normalisePhone(target.match(PHONE)?.[0] ?? '');
  if (number && /^\+?\d{3,15}$/.test(number)) {
    return { type: 'call', number, url: `tel:${number}`, say: `Dialer khulega, number: ${number}. Call tum khud lagaoge.` };
  }
  if (!/\d/.test(target) && target.split(' ').length > 3) return null; // "call of duty game review"
  return incomplete('Call ke liye poora number bolo, jaise "call 9876543210". App tumhare contacts nahi padh sakti.');
}

function parseWhatsApp(text) {
  if (word(`(?:${SERVICES.whatsapp})(?: (?:${AT}))? (?:(?:video|voice|वीडियो) )?(?:call|कॉल)`).test(text)) {
    return incomplete('WhatsApp call yahan se nahi lag sakti, sirf message ka draft khul sakta hai.');
  }
  const recipient = `(?:\\+?\\d[\\d\\s().-]{8,}\\d|\\S+) (?:ko|को) `;
  const split = text.match(new RegExp(
    `^(?<head>.*?)(?:\\s+(?:saying|that says)\\s+|\\s*:\\s+|\\s+(?:${SAY})\\s+(?:ki|कि|की|that)\\s+|\\s+(?:${SEND})\\s+(?!${recipient}|\\+?\\d[\\d\\s-]{8,}|(?:${POLITE})$))(?<tail>.+)$`.normalize('NFC'), 'iu'));
  const service = `(?:(?:on|via|par|pe) )?(?:${SERVICES.whatsapp})(?: (?:${AT}))?`;
  let head = ` ${split ? split.groups.head : text} `
    .replace(word(service), ' ')
    .replace(word(`(?:a |an |ek |एक )?(?:${MESSAGE})(?= (?:to|ko|${SEND}))|(?<=send )(?:a )?(?:${MESSAGE})|(?<=^ )(?:${MESSAGE})|(?:${MESSAGE})(?=\\s*$)`), ' ')
    .replace(/\s+/g, ' ').trim();

  let number;
  const phone = head.match(PHONE)?.[0];
  if (phone && (split || phone.replace(/\D/g, '').length >= 10)) {
    number = normalisePhone(phone);
    if (!/^\+\d{8,15}$/.test(number)) {
      return incomplete('WhatsApp ke liye poora number chahiye: 10 digit, ya + ke saath country code.');
    }
    head = head.replace(phone, ' ').replace(/\s+/g, ' ').trim();
  }

  const sends = word('send|भेजें').test(head);
  head = head.replace(new RegExp(`^(?:(?:${POLITE}|send|open|${OPEN}|${SEND})(?:\\s+|$))+`.normalize('NFC'), 'iu'), '')
    .replace(new RegExp(`(?:^|\\s+)(?:${POLITE}|${OPEN}|${SEND})$`.normalize('NFC'), 'iu'), '').trim();

  let name;
  let message = split?.groups.tail.trim();
  const edge = (s) => s.replace(/^(?:to|ko|par|pe|को|पर)(?:\s+|$)/iu, '').replace(/(?:^|\s+)(?:to|ko|par|pe|को|पर)$/iu, '').trim();
  if (split) {
    name = number ? undefined : edge(head.replace(new RegExp(`^(?:${FILLER}) (?!(?:ko|को)$)`.normalize('NFC'), 'iu'), '')) || undefined;
    message = message.replace(word(`(?:on|par|pe|पर) (?:${SERVICES.whatsapp})\\s*$`), '').trim();
  } else {
    const hindi = !number && head.match(/^(\S+(?: \S+)?) (?:ko|को)(?: (.*))?$/iu);
    const english = !number && sends && head.match(/^(.*?)(?:^|\s)to (\S+(?: \S+)?)$/i);
    if (hindi) [, name, message = ''] = hindi;
    else if (english) [, message, name] = english;
    else message = edge(head);
  }
  if (!message) {
    return incomplete('Message bhi bolo, jaise "Rahul ko WhatsApp karo ki main aa raha hoon".');
  }
  return whatsapp(message, number?.slice(1), name); // wa.me wants the number without "+"
}

/* ---------- email ---------- */

function parseEmail(text) {
  const MAIL = '(?:e-?mail|mail|ई-?मेल|मेल)';
  const match = text.match(line(`(?:(?<who>\\S+(?: \\S+){0,2}) (?:ko|को) )?${MAIL} (?:${SAY})(?:(?: (?:ki|कि|की))? (?<message>.+))?`))
    ?? text.match(line(`(?:send )?(?:an? )?${MAIL} (?:to )?(?<who>\\S+(?: \\S+){0,2}?) (?:saying|that says) (?<message>.+)`));
  if (!match) return null;
  const { who, message } = match.groups;
  if (!message) return incomplete('Email me kya likhna hai? Jaise "Rahul ko email likho ki kal meeting hai".');
  // Only plain address characters, so nothing can add extra mailto fields.
  const to = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(who ?? '') ? who : undefined;
  return email(message, to, to ? undefined : who);
}

/* ---------- maps ---------- */

function parsePlace(text) {
  const WAY = '(?:directions?|route|way|raa?sta|रास्ता|रूट)';
  const t = text.replace(/^(?:main|mai|hum|mujhe|मैं|हम|मुझे) /iu, '').replace(/^(?:yahan|यहां|यहाँ) (?:se|से) /iu, '');
  if (line(WAY).test(t)) return incomplete('Kahan jaana hai? Jaise "Jaipur ka rasta dikhao".');
  const route = t.match(line(`(?:get |give )?(?:me )?(?:the )?${WAY} from (?<from>.+?) to (?<to>.+)`))
    ?? t.match(line(`(?:get |give )?(?:me )?(?:the )?(?:${WAY} to|navigate to|take me to|how (?:to|do i|can i) (?:reach|get to|go to)) (?<to>.+)`))
    ?? t.match(line(`(?:(?<from>.+?) (?:se|से) )?(?<to>.+?) (?:(?:jaane|जाने) )?(?:ka|का) ${WAY}(?: (?:kya )?hai| है)?`))
    ?? t.match(line(`(?:(?<from>.+?) (?:se|से) )?(?<to>.+?)(?: tak| तक)? (?:kaise|कैसे) (?:jaa?ye|jaa?u|jaa?un|jaa?na hai|jaa?en|pahunche|जाएं|जाएँ|जाये|जाऊं|जाऊँ|जाना है|पहुंचे|पहुँचे)`))
    ?? t.match(line('(?:(?<from>.+?) (?:se|से) )?(?<to>.+?) (?:jaa?na|जाना) (?:hai|है)'));
  if (route) return directions(route.groups.to, route.groups.from);

  const where = t.match(line('(.+) (?:kahaa?n?|कहां|कहाँ) (?:hai|par hai|है|पर है)')) ?? t.match(line('where is (?:the )?(.+)'))
    ?? t.match(line('(.+) (?:ka|का) (?:map|naksha|मैप|नक्शा)'));
  if (where) return parsePlace(where[1]) ?? maps(where[1]);

  if (word('near me|nearest|nearby').test(t)) return maps(t);
  const near = t.match(line('(?:mere |मेरे )?(?:aas ?paas|आस ?पास)(?: (?:ka|ke|ki|mein|me|का|के|की|में))? (.+)'))
    ?? t.match(line('(?:mere |sabse |मेरे |सबसे )?(?:paas|nazdeek|पास|नज़?दीक) (?:ka|ke|ki|mein|me|का|के|की|में) (.+)'))
    ?? t.match(line('(?:na[zj]d(?:ee|i)ki|नज़?दीकी) (.+)'));
  return near ? maps(`${near[1]} near me`) : null;
}

/* ---------- entry point ---------- */

// The service mentioned first wins, so a WhatsApp message may talk about YouTube.
function findService(text) {
  const last = text.match(line(`(?:search|play|find|show|watch|look up) .+ (?:on|in) (?<maps>(?:google |the )?maps?)|(?:search|play|find|show|watch|look up) .+ (?:on|in) (?<name>you ?tube|google)`));
  if (last) return last.groups.maps ? 'maps' : last.groups.name.toLowerCase().replace(' ', '');
  let best = null;
  for (const [name, src] of Object.entries(SERVICES)) {
    // Not inside an address (google.com@evil.com), and not "google ka CEO".
    const index = text.search(word(`(?<![./@])(?:${src})(?![./@]\\S| (?:ka|ki|ke|का|की|के) )`));
    if (index >= 0 && (!best || index < best.index)) best = { name, index };
  }
  return best?.name;
}

// The same letters and digits for every keyboard and speech engine.
export const normalise = (input) => input.toWellFormed().normalize('NFC')
  .replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966)
  .replace(/्[\u200c\u200d]/g, '्')
  .replace(/\s+/g, ' ').trim();

const QUESTION = word('^(?:what|who|when|why|how|which|tell me)|kya|kaun|kab|kyon|kyun|kais[aei]|kitn[aei]|batao|bata do|क्या|कौन|कब|क्यों|कैस[ाेी]|कितन[ाेी]|बताओ|बता दो');
// A result with "guess: true" is a question for the assistant. The link is only a fallback.
const guess = (result) => (result.url ? { ...result, guess: true } : unknown());

export function parse(input) {
  let text = normalise(input).replace(new RegExp(`^(?:${POLITE})\\s+`.normalize('NFC'), 'iu'), '');
  if (!text) return unknown();

  const early = parseCalc(text) ?? parseWebsite(text) ?? parseEmail(text);
  if (early) return early;

  const service = findService(text);
  if (service) text = text.replace(new RegExp(`^(?:(?:${FILLER}) )+(?=${SERVICES[service]})`.normalize('NFC'), 'iu'), '');
  const sendsMessage = word(`(?:send|ko|को) (?:a |ek |एक )?(?:${MESSAGE})|^(?:${MESSAGE})(?= .+ (?:saying|that says) )|(?:${MESSAGE}) (?:bhejo|bhej do|भेजो|भेज दो)`).test(text);
  if (service === 'whatsapp' || (!service && sendsMessage)) {
    const asked = QUESTION.test(text) && !word(`${SAY}|ko|को|to|saying|send|call|कॉल`).test(text) && !text.includes(':');
    return asked ? unknown() : parseWhatsApp(text); // "whatsapp business kya hai" is not a message
  }

  if (service) {
    const src = SERVICES[service];
    const query = strip(service === 'maps' || !line('.+ (?:on|in) (?:you ?tube|google)').test(text)
      ? text.replace(word(`(?:on |in )?(?:${src})(?: (?:${AT}))?`), ' ').replace(/\s+/g, ' ')
      : text.replace(/ (?:on|in) (?:you ?tube|google)$/i, ''));
    if (!query) return parseWebsite(service);
    if (service === 'maps') return parsePlace(query) ?? maps(query);
    const result = service === 'youtube' ? youtube(query) : google(query);
    const told = word(`(?:${src})(?: (?:${AT}))|(?:on|in) (?:${src})|${OPEN}|${PLAY}|${FIND}|open|play|search|find`).test(text);
    return QUESTION.test(text) && !told ? guess(result) : result;
  }

  const call = parseCall(text);
  if (call) return call;

  const query = strip(text);
  if (!query) return unknown();
  const place = parsePlace(query);
  if (place) return place;
  if (word(`^play|(?:${PLAY})[।.!]?$`).test(text)) {
    return word('jokes?|chutkul[ae]|sha?ya?ri|kahani|story|जोक|चुटकुल[ाे]|शायरी|कहानी').test(text) ? guess(youtube(query)) : youtube(query);
  }
  const DISPLAY = 'dikhao|dikha do|dikhaiye|दिखाओ|दिखा दो|दिखाइए';
  if (word(`^(?:search|look up|find|show)|(?:${FIND}|${DISPLAY})(?: (?:${POLITE}))?[।.!]?$`).test(text)) return google(query);
  if (QUESTION.test(text) || word(`(?:${SHOW})(?: (?:${POLITE}))?[।.!]?$`).test(text)) return guess(google(query));
  return unknown();
}

/* ---------- actions suggested by the AI ---------- */

const ACTIONS = {
  youtube,
  google,
  maps,
  directions: (to) => directions(to),
  whatsapp: (message) => whatsapp(message),
  email: (message) => email(message),
  // Only sites from the list above, never an address written by the AI.
  open: (name) => (SITES.some(([names]) => line(names).test(name)) ? parseWebsite(name) : null),
};
export const ACTION_TYPES = Object.keys(ACTIONS);

// Builds the link here, so nothing the AI writes is ever used as a link. Returns null for anything unknown.
export function buildAction(type, query) {
  if (!Object.hasOwn(ACTIONS, type) || typeof query !== 'string') return null;
  const clean = normalise(query).slice(0, 300).toWellFormed();
  return clean ? ACTIONS[type](clean) : null;
}

// The 3 examples that share the most letter pairs with the text.
export function closest(text, examples) {
  const pairs = (s) => new Set([...s.toLowerCase().normalize('NFC')].map((c, i, all) => c + (all[i + 1] ?? '')));
  const wanted = pairs(text);
  const score = (example) => {
    const have = pairs(example);
    return [...have].filter((pair) => wanted.has(pair)).length / (have.size + wanted.size);
  };
  return examples.toSorted((a, b) => score(b) - score(a)).slice(0, 3);
}
