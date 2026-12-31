import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACTION_TYPES, buildAction, closest, parse } from '../parser.js';
import { APP_NAME } from '../config.js';

// [command, expected fields]. Only the listed fields are compared.
const yt = (query) => ({ type: 'youtube', query });
const g = (query) => ({ type: 'google', query });
const map = (query) => ({ type: 'maps', query });
const dir = (to, from) => ({ type: 'directions', to, from });
const wa = (message, number, name) => ({ type: 'whatsapp', message, number, name });
const call = (number) => ({ type: 'call', number });
const calc = (result) => ({ type: 'calc', result });
const mail = (message, to, name) => ({ type: 'email', message, to, name });
const site = (url) => ({ type: 'website', url });
const missing = { type: 'incomplete' };
const unknown = { type: 'unknown' };

const commands = {
  'YouTube': [
    ['play lofi music on youtube', yt('lofi music')],
    ['search youtube for cooking videos', yt('cooking videos')],
    ['open youtube and play Arijit Singh songs', yt('Arijit Singh songs')],
    ['YouTube par Kishore Kumar ke gaane chalao', yt('Kishore Kumar ke gaane')],
    ['youtube pe cricket highlights dikhao', yt('cricket highlights')],
    ['youtube kholo aur bhajan bajao', yt('bhajan')],
    ['yoga video youtube par search karo please', yt('yoga video')],
    ['यूट्यूब पर पुराने गाने चलाओ', yt('पुराने गाने')],
    ['यूट्यूब में हनुमान चालीसा सर्च करो', yt('हनुमान चालीसा')],
    ['यू ट्यूब पर खाना बनाना दिखाओ', yt('खाना बनाना')],
    ['play Tum Hi Ho', yt('Tum Hi Ho')],
    ['Tum Hi Ho gaana bajao', yt('Tum Hi Ho gaana')],
    ['लता मंगेशकर के गाने सुनाओ', yt('लता मंगेशकर के गाने')],
    ['YouTube par whatsapp status dikhao', yt('whatsapp status')],
    ['search google maps tricks on youtube', yt('google maps tricks')],
    ['open youtube', site('https://www.youtube.com/')],
    ['यूट्यूब खोलो', site('https://www.youtube.com/')],
  ],
  'Google': [
    ['search for best phone under 15000', g('best phone under 15000')],
    ['google weather in Delhi', g('weather in Delhi')],
    ['search train timings on google', g('train timings')],
    ['google par aaj ka mausam search karo', g('aaj ka mausam')],
    ['sasta laptop dhundo', g('sasta laptop')],
    ['google pe IPL score dikhao', g('IPL score')],
    ['गूगल पर सरकारी नौकरी खोजो', g('सरकारी नौकरी')],
    ['गूगल में आज की खबर सर्च कर दो', g('आज की खबर')],
    ['आलू के पराठे की रेसिपी ढूंढो', g('आलू के पराठे की रेसिपी')],
    ['what is photosynthesis', g('what is photosynthesis')],
    ['GST kya hai', g('GST kya hai')],
    ['जीएसटी क्या है', g('जीएसटी क्या है')],
    ['search whatsapp tricks on google', g('whatsapp tricks')],
    ['search job search tips', g('job search tips')],
    ['open google', site('https://www.google.com/')],
  ],
  'Maps search': [
    ['show India Gate on google maps', map('India Gate')],
    ['petrol pump near me', map('petrol pump near me')],
    ['nearest hospital', map('nearest hospital')],
    ['google maps par Taj Mahal dikhao', map('Taj Mahal')],
    ['map mein Connaught Place dhundo', map('Connaught Place')],
    ['mere aas paas ATM dikhao', map('ATM near me')],
    ['paas ka medical store', map('medical store near me')],
    ['गूगल मैप पर लाल किला दिखाओ', map('लाल किला')],
    ['मेरे पास के रेस्टोरेंट दिखाओ', map('रेस्टोरेंट near me')],
    ['India Gate kahan hai', map('India Gate')],
    ['कुतुब मीनार कहाँ है', map('कुतुब मीनार')],
  ],
  'Maps directions': [
    ['directions to Mumbai airport', dir('Mumbai airport')],
    ['directions from Delhi to Agra', dir('Agra', 'Delhi')],
    ['navigate to India Gate', dir('India Gate')],
    ['how to reach Lucknow railway station', dir('Lucknow railway station')],
    ['Jaipur ka rasta dikhao', dir('Jaipur')],
    ['Delhi se Agra ka rasta batao', dir('Agra', 'Delhi')],
    ['Delhi se Agra jaane ka raasta', dir('Agra', 'Delhi')],
    ['railway station kaise jaye', dir('railway station')],
    ['google maps par Noida se Gurgaon ka rasta dikhao', dir('Gurgaon', 'Noida')],
    ['जयपुर का रास्ता दिखाओ', dir('जयपुर')],
    ['दिल्ली से आगरा का रास्ता बताओ', dir('आगरा', 'दिल्ली')],
    ['रेलवे स्टेशन कैसे जाएं', dir('रेलवे स्टेशन')],
  ],
  'WhatsApp': [
    ['send hello on whatsapp to 9876543210', wa('hello', '919876543210')],
    ['whatsapp 98765 43210 saying I will be late', wa('I will be late', '919876543210')],
    ['whatsapp Rahul saying Happy Birthday', wa('Happy Birthday', undefined, 'Rahul')],
    ['send good morning to Priya on whatsapp', wa('good morning', undefined, 'Priya')],
    ['Rahul ko WhatsApp karo ki main aa raha hoon', wa('main aa raha hoon', undefined, 'Rahul')],
    ['9876543210 ko whatsapp par good morning bhejo', wa('good morning', '919876543210')],
    ['whatsapp par mummy ko message bhejo ki khana kha liya', wa('khana kha liya', undefined, 'mummy')],
    ['+1 415 555 2671 ko whatsapp karo ki hello', wa('hello', '14155552671')],
    ['राहुल को व्हाट्सएप करो कि मैं आ रहा हूँ', wa('मैं आ रहा हूँ', undefined, 'राहुल')],
    ['९८७६५४३२१० को व्हाट्सऐप पर नमस्ते भेजो', wa('नमस्ते', '919876543210')],
    ['वॉट्सऐप पर मम्मी को मैसेज भेजो कि खाना खा लिया', wa('खाना खा लिया', undefined, 'मम्मी')],
    ['whatsapp karo ki youtube par naya video dekho', wa('youtube par naya video dekho')],
    ['whatsapp karo ki mera number 9876543210 hai', wa('mera number 9876543210 hai')],
    ['Rahul ko message bhejo ki kal milte hain', wa('kal milte hain', undefined, 'Rahul')],
    ['whatsapp kholo', site('whatsapp://send')], // V2: opens the app; was "incomplete" in V1
    ['Rahul ko whatsapp karo', missing],
    ['whatsapp 12345 saying hello', missing],
  ],
  'Phone dialer': [
    ['call 9876543210', call('+919876543210')],
    ['dial 112', call('112')],
    ['call +91 98765-43210', call('+919876543210')],
    ['9876543210 par call karo', call('+919876543210')],
    ['98765 43210 ko phone lagao', call('+919876543210')],
    ['1800 123 4567 par phone karo', call('18001234567')],
    ['9876543210 पर कॉल करो', call('+919876543210')],
    ['९८७६५४३२१० पर फ़ोन लगाओ', call('+919876543210')],
    ['112 डायल करो', call('112')],
    ['call mummy', missing],
    ['papa ko call karo', missing],
    ['मम्मी को फोन करो', missing],
    ['call *123#', missing],
  ],
  'Calculator': [
    ['5 + 3', calc(8)],
    ['what is 25 into 4', calc(100)],
    ['100 divided by 8', calc(12.5)],
    ['2 + 3 * 4', calc(14)],
    ['(2 + 3) × 4', calc(20)],
    ['-5 + 2', calc(-3)],
    ['0.1 + 0.2', calc(0.3)],
    ['1,00,000 minus 1', calc(99999)],
    ['20% of 500', calc(100)],
    ['two plus two', calc(4)],
    ['25 guna 4 kitna hota hai', calc(100)],
    ['500 ka 20 percent kitna hoga', calc(100)],
    ['5 aur 3 jodo', calc(8)],
    ['100 mein se 30 ghatao', calc(70)],
    ['100 ko 5 se bhag do', calc(20)],
    ['दस प्लस पांच', calc(15)],
    ['२५ गुणा ४ कितना होता है', calc(100)],
    ['500 का 20 प्रतिशत', calc(100)],
    ['100 में से 30 घटाओ', calc(70)],
    ['10 divided by 0', { type: 'incomplete' }],
    ['5 +', unknown],
  ],
  'Website': [
    ['open wikipedia.org', site('https://wikipedia.org/')],
    ['open amazon dot in', site('https://amazon.in/')],
    ['open https://example.com/Some/Path?a=B', site('https://example.com/Some/Path?a=B')],
    ['http://example.com', site('https://example.com/')],
    ['flipkart kholo', site('https://www.flipkart.com/')],
    ['irctc ki website kholo', site('https://www.irctc.co.in/')],
    ['open whatsapp.com', site('https://whatsapp.com/')],
    ['gmail.com kholo', site('https://gmail.com/')],
    ['फेसबुक खोलो', site('https://www.facebook.com/')],
    ['फ्लिपकार्ट डॉट कॉम खोलो', site('https://flipkart.com/')],
    ['open some unknown thing', unknown],
  ],
  // Each of these was wrong once. See BUGS.md.
  'Regressions': [
    ['please play Despacito', yt('Despacito')],
    ['aaj ka mausam batao', g('aaj ka mausam')],
    ['आज का मौसम कैसा है', g('आज का मौसम कैसा है')],
    ['delhi ka weather dikhao', g('delhi ka weather')],
    ['Rahul bhai ko whatsapp par bolo ki main late hoon', wa('main late hoon', undefined, 'Rahul bhai')],
    ['message Rahul saying hello', wa('hello', undefined, 'Rahul')],
    ['whatsapp par video call karo Rahul ko', missing],
    ['9876543210 call', call('+919876543210')],
    ['mujhe Mumbai jaana hai', dir('Mumbai')],
    ['main delhi kaise jaun', dir('delhi')],
    ['delhi ka map dikhao', map('delhi')],
    ['नजदीकी अस्पताल दिखाओ', map('अस्पताल near me')],
    ['nazdiki petrol pump', map('petrol pump near me')],
    ['where is the nearest ATM', map('nearest ATM')],
    ['sabse paas ka petrol pump kahan hai', map('petrol pump near me')],
    ['rasta dikhao', missing],
    ['10 by 2', calc(5)],
    ['5 aur 6 kitna hota hai', calc(11)],
  ],
  'Open more apps': [
    ['instagram kholo', site('https://www.instagram.com/')],
    ['मेरा इंस्टाग्राम खोलो', site('https://www.instagram.com/')],
    ['open facebook', site('https://www.facebook.com/')],
    ['mera telegram kholo', site('https://web.telegram.org/')],
    ['टेलीग्राम खोलो', site('https://web.telegram.org/')],
    ['open google drive', site('https://drive.google.com/')],
    ['गूगल ड्राइव खोलो', site('https://drive.google.com/')],
    ['meri google photos kholo', site('https://photos.google.com/')],
    ['गूगल फोटोज़ खोलो', site('https://photos.google.com/')],
    ['calendar kholo', site('https://calendar.google.com/')],
    ['मेरा कैलेंडर खोलो', site('https://calendar.google.com/')],
    ['google translate kholo', site('https://translate.google.com/')],
    ['गूगल ट्रांसलेट खोलो', site('https://translate.google.com/')],
    ['open spotify app', site('https://open.spotify.com/')],
    ['स्पॉटिफाई खोलो', site('https://open.spotify.com/')],
    ['amazon kholo', site('https://www.amazon.in/')],
    ['अमेज़न खोलो', site('https://www.amazon.in/')],
    ['फ्लिपकार्ट खोलो', site('https://www.flipkart.com/')],
    ['telegram ki dukaan kholo', unknown],
    ['google par photos of tigers dikhao', g('photos of tigers')],
  ],
  'Email': [
    ['Rahul ko email likho ki kal meeting hai', mail('kal meeting hai', undefined, 'Rahul')],
    ['please Rahul ko mail bhejo ki mera kaam ho gaya', mail('mera kaam ho gaya', undefined, 'Rahul')],
    ['राहुल को ईमेल लिखो कि कल मीटिंग है', mail('कल मीटिंग है', undefined, 'राहुल')],
    ['rahul.k@example.com ko email karo ki hello', mail('hello', 'rahul.k@example.com')],
    ['send an email to Priya saying see you at 5', mail('see you at 5', undefined, 'Priya')],
    ['email priya@example.com saying hi & bye', mail('hi & bye', 'priya@example.com')],
    ['email likho ki whatsapp par baat karte hain', mail('whatsapp par baat karte hain')],
    ['Rahul ko whatsapp karo ki papa ko email likho ki aa jao', wa('papa ko email likho ki aa jao', undefined, 'Rahul')],
    ['Rahul ko email likho', missing],
    ['email likho', missing],
    ['email kya hai', g('email kya hai')],
  ],
  'Filler words in open commands': [
    ['व्हाट्सएप खोलो', site('whatsapp://send')],
    ['open whatsapp', site('whatsapp://send')],
    ['mera whatsapp kholo please', site('whatsapp://send')],
    ['मेरे जीमेल खोलो', site('https://mail.google.com/')],
    ['mera gmail kholo', site('https://mail.google.com/')],
    ['मुझे ज़रा मेरा जीमेल खोल दो', site('https://mail.google.com/')],
    ['zara gmail kholo please', site('https://mail.google.com/')],
    ['mujhe facebook kholna hai', site('https://www.facebook.com/')],
    ['open my gmail please', site('https://mail.google.com/')],
    ['mera youtube kholo', site('https://www.youtube.com/')],
    ['मेरा यूट्यूब खोलो', site('https://www.youtube.com/')],
    ['mera google kholo', site('https://www.google.com/')],
    ['mujhe google maps kholo', site('https://www.google.com/maps/')],
    ['zara wikipedia.org kholo', site('https://wikipedia.org/')],
    ['whatsapp khol do na', site('whatsapp://send')],
    ['mera darwaza kholo', unknown],
  ],
  'Filler words inside a message or search stay': [
    ['Rahul ko whatsapp karo ki mera phone kharab hai please zara jaldi aao', wa('mera phone kharab hai please zara jaldi aao', undefined, 'Rahul')],
    ['राहुल को व्हाट्सएप करो कि मुझे मेरे पैसे दो', wa('मुझे मेरे पैसे दो', undefined, 'राहुल')],
    ['zara Rahul ko whatsapp karo ki mujhe call karna', wa('mujhe call karna', undefined, 'Rahul')],
    ['Zara ko whatsapp karo ki hello', wa('hello', undefined, 'Zara')],
    ['youtube par mujhe tumse pyar hai chalao', yt('mujhe tumse pyar hai')],
    ['यूट्यूब पर मेरे सपनों की रानी चलाओ', yt('मेरे सपनों की रानी')],
    ['mujhe youtube par lofi dikhao', yt('lofi')],
    ['zara zara gaana chalao', yt('zara zara gaana')],
    ['google par mera naam search karo', g('mera naam')],
  ],
  'Not understood': [
    ['', unknown],
    ['   ', unknown],
    ['blah blah blah', unknown],
    ['कुछ भी', unknown],
    ['9876543210', unknown],
    ['open javascript:alert(1)', unknown],
    ['open https://google.com@evil.com', unknown],
    ['process.exit()', unknown],
  ],
};

for (const [group, cases] of Object.entries(commands)) {
  for (const [command, expected] of cases) {
    test(`${group}: "${command}"`, () => {
      const actual = parse(command);
      const picked = Object.fromEntries(Object.keys(expected).map((k) => [k, actual[k]]));
      assert.deepEqual(picked, expected, JSON.stringify(actual));
      assert.ok(actual.say, 'every result needs a sentence for the user');
    });
  }
}

test('has at least 50 commands and no duplicates', () => {
  const all = Object.values(commands).flat().map(([c]) => c);
  assert.ok(all.length >= 50);
  assert.equal(new Set(all).size, all.length);
});

test('builds the documented link formats, encoded', () => {
  const url = (c) => parse(c).url;
  assert.equal(url('youtube par A&B songs chalao'), 'https://www.youtube.com/results?search_query=A%26B%20songs');
  assert.equal(url('google C++ jobs'), 'https://www.google.com/search?q=C%2B%2B%20jobs');
  assert.equal(url('show India Gate on map'), 'https://www.google.com/maps/search/?api=1&query=India%20Gate');
  assert.equal(url('directions from Delhi to Agra'), 'https://www.google.com/maps/dir/?api=1&origin=Delhi&destination=Agra');
  assert.equal(url('directions to Agra'), 'https://www.google.com/maps/dir/?api=1&destination=Agra');
  assert.equal(url('whatsapp 9876543210 saying hi & bye?'), 'https://wa.me/919876543210?text=hi%20%26%20bye%3F');
  assert.equal(url('whatsapp Rahul saying hi'), 'https://wa.me/?text=hi');
  assert.equal(url('call 9876543210'), 'tel:+919876543210');
});

test('email drafts are encoded and cannot add extra fields', () => {
  assert.equal(parse('Rahul ko email likho ki kal & parso?').url, 'mailto:?body=kal%20%26%20parso%3F');
  assert.equal(parse('a@example.com ko email likho ki hi').url, 'mailto:a@example.com?body=hi');
  assert.equal(parse('a@example.com?bcc=b@example.com ko email likho ki hi').to, undefined);
});

test('closest examples', () => {
  const examples = ['YouTube par gaane chalao', 'call 139', 'open wikipedia.org', 'Delhi se Agra ka rasta', 'व्हाट्सएप खोलो'];
  assert.equal(closest('delhi agra raste', examples)[0], 'Delhi se Agra ka rasta');
  assert.equal(closest('wikipedia', examples)[0], 'open wikipedia.org');
  assert.equal(closest('व्हाट्सएप', examples)[0], 'व्हाट्सएप खोलो');
  assert.equal(closest('zzzz', examples).length, 3);
  assert.equal(closest('', examples).length, 3);
});

test('only ever produces safe link types', () => {
  for (const [command] of Object.values(commands).flat()) {
    const { url } = parse(command);
    if (url) assert.match(url, /^(https:\/\/|tel:\+?\d+$|whatsapp:\/\/send$|mailto:[^?]*\?body=)/, command);
  }
});

test('regression: half an emoji (cut by the length limit) does not crash', () => {
  assert.equal(parse('youtube par hi \ud83d').type, 'youtube');
});

test('the manifest uses the configured product name', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url)));
  assert.equal(manifest.name, APP_NAME);
  assert.equal(manifest.short_name, APP_NAME);
});

test('V3 open commands: fillers are ignored, but stay inside messages', () => {
  for (const [command, url] of [
    ['whatsapp kholo', 'whatsapp://send'], ['व्हाट्सएप खोलो', 'whatsapp://send'], ['मुझे व्हाट्सएप खोलना है', 'whatsapp://send'],
    ['मेरे जीमेल खोलो', 'https://mail.google.com/'], ['mera gmail kholo', 'https://mail.google.com/'],
    ['please mujhe gmail khol do', 'https://mail.google.com/'], ['मेरा जीमेल खोलो', 'https://mail.google.com/'],
  ]) assert.equal(parse(command).url, url, command);
  assert.equal(parse('Rahul ko whatsapp karo ki please mujhe mera mere paise do').message, 'please mujhe mera mere paise do');
  assert.equal(parse('राहुल को व्हाट्सएप करो कि मुझे मेरा मेरे घर ले चलो').message, 'मुझे मेरा मेरे घर ले चलो');
});

test('questions go to the assistant, commands do not', () => {
  const forAssistant = (command) => { const r = parse(command); return r.type === 'unknown' || Boolean(r.guess); };
  for (const command of [
    'Koi business idea do', 'hello', 'tum kaise ho', 'startup kya hota hai', 'whatsapp business kya hai', 'mujhe ek startup idea batao',
    'mujhe ek youtube channel shuru karna hai batao kya karu', 'ek joke sunao', 'what is a startup', 'मुझे बिज़नेस आइडिया बताओ', 'tell me a joke',
    'kya tum meri email padh sakte ho', 'aaj ka mausam batao',
  ]) assert.ok(forAssistant(command), command);
  for (const command of [
    'gmail kholo', 'whatsapp kholo', 'Jaipur ka rasta', 'youtube par lofi chalao', 'arijit ke gaane sunao', 'petrol pump near me', '25 into 4', 'call mummy',
    'Rahul ko whatsapp karo ki tum kaise ho', 'whatsapp Rahul saying how are you', 'youtube par business kaise kare', 'google par startup kya hai search karo', 'taj mahal dikhao',
  ]) assert.ok(!forAssistant(command), command);
  assert.equal(parse('startup kya hota hai').url, 'https://www.google.com/search?q=startup%20kya%20hota%20hai');
});

test('AI actions: only known types, and the link is always built here', () => {
  assert.equal(buildAction('youtube', 'lofi & jazz').url, 'https://www.youtube.com/results?search_query=lofi%20%26%20jazz');
  assert.equal(buildAction('google', 'https://evil.example').url, 'https://www.google.com/search?q=https%3A%2F%2Fevil.example');
  assert.equal(buildAction('directions', 'Jaipur').url, 'https://www.google.com/maps/dir/?api=1&destination=Jaipur');
  assert.equal(buildAction('whatsapp', 'hi&phone=1').url, 'https://wa.me/?text=hi%26phone%3D1');
  assert.equal(buildAction('email', 'hi&bcc=a@b.c').url, 'mailto:?body=hi%26bcc%3Da%40b.c');
  assert.equal(buildAction('open', 'gmail').url, 'https://mail.google.com/');
  for (const [type, query] of [
    ['open', 'evil.example'], ['open', 'javascript:alert(1)'], ['open', 'gmail.evil.example'], ['call', '139'], ['constructor', 'x'], ['__proto__', 'x'],
    [undefined, 'x'], ['google', ''], ['google', '  '], ['google', null], ['google', { a: 1 }],
  ]) assert.equal(buildAction(type, query), null, `${type} ${query}`);
  assert.ok(buildAction('google', `${'x'.repeat(299)}😀`).url.length < 400);
  for (const type of ACTION_TYPES) assert.ok(buildAction(type, 'gmail').say);
});
