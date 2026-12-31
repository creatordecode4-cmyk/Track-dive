# TrackDive

Ek chat screen: Hindi, English ya Hinglish me bolo ya likho. Chhote kaam ka link turant ban jaata hai aur tum tap karke kholte ho. Baaki baaton ka jawab AI deti hai.

## Kya kar sakti hai

| Kaam | Example |
|---|---|
| YouTube search | `YouTube par Kishore Kumar ke gaane chalao` |
| Google search | `गूगल पर आज का मौसम सर्च करो` |
| Maps search | `petrol pump near me` |
| Maps rasta | `Delhi se Agra ka rasta dikhao` |
| WhatsApp draft | `Rahul ko WhatsApp karo ki main aa raha hoon` |
| Phone dialer | `call 139` |
| Calculator | `500 ka 20 percent kitna hoga` |
| Email draft | `Rahul ko email likho ki kal meeting hai` |
| Website ya app | `mera gmail kholo`, `open wikipedia.org` |

Jo baat command nahi hai (sawaal, ideas, gup-shup), wo AI ke paas jaati hai.

## Video edit

Abhi home screen par iska button nahi hai, page `/video.html` par hai. Video chuno, phir bolo ya likho. Pehle dikhega ki kya hoga, tap ke baad hi kaam shuru hota hai.

| Kaam | Example |
|---|---|
| Shuru se kaatna | `pehle 10 second kaato` |
| Aakhir se kaatna | `aakhri 5 second hatao` |
| Ek hissa rakhna | `0:05 se 0:20 tak rakho` |
| Awaaz hatana | `awaaz hatao` |
| Reel size (9:16) | `reel size banao` |
| Speed | `speed 2x karo` |
| Text lagana | `upar likho Namaste dosto` |
| Wapas lena | `undo` |

- Video phone par hi edit hota hai, upload nahi hota. Original file nahi badalti.
- Limit: 300 MB, kam memory wale phone par 100 MB. Naya video hamesha MP4 hota hai.
- Chrome 94+ ya iOS 16.4+ chahiye. Firefox (Android) me nahi chalta.
- Speed badalne par awaaz patli ya bhaari ho jaati hai. Purane iPhone (iOS 26 se pehle) par pehle `awaaz hatao` karna padega.

## Kya nahi kar sakti

- Web app doosri apps ke andar button nahi daba sakti aur phone control nahi kar sakti.
- Khud se message ya email nahi bhejti aur call nahi lagati. Aakhri button hamesha tum dabaoge.
- Tumhare contacts nahi dekh sakti. WhatsApp me naam tum khud chunoge.
- Bina internet ke nahi chalti.
- 10 digit ke mobile number ko India (+91) ka maanti hai.

## Privacy

- **AI wale messages** hamare server function (`/api/chat`) se Google Gemini ko jaate hain. Free service aapke messages se apne products sudhaar sakti hai aur log unhe padh sakte hain. Password, bank ya ID details mat likho.
- Seedhe commands (jaise WhatsApp draft, call) AI ko nahi bheje jaate, aage ki baatcheet ke saath bhi nahi.
- Hamara server messages save ya log nahi karta. Analytics nahi hai.
- **Mic use karne par browser tumhari awaaz apni company (jaise Google ya Apple) ke server par bhej sakta hai.** Nahi chahiye to likhkar use karo.
- Pichhli 20 chats sirf isi phone ke browser me save hoti hain. "Naya chat" dabao, phir "Saari chats mitao".
- Link kholne par tumhari search ya message us website (YouTube, Google, WhatsApp) ke paas jaata hai.

## Mic kahan chalega

MDN ke hisaab se Chrome (Android) aur Safari me speech support hai, Firefox (Android) me nahi. Jahan support nahi hai, wahan text box chalta hai.

## AI chalu karna (Vercel)

1. https://aistudio.google.com/apikey par Google account se login karo, "Create API key" dabao aur key copy karo. Free rehne ke liye us project me billing chalu mat karo.
2. Vercel me project kholo: Settings, phir Environment Variables.
3. Name `GEMINI_API_KEY`, value me key, type Secret, environment Production. Save karo.
4. Deployments me sabse upar wali deployment ke menu se "Redeploy" karo. Bina redeploy ke key kaam nahi karti.

Key kabhi code, chat ya screenshot me mat daalo. Bina key ke commands chalte hain, sirf AI nahi.

### Rate limit

Code me limit 10 AI message per minute per visitor hai, par yeh **kamzor** hai: ginti server ki memory me hai, isliye restart ya doosri copy par zero se shuru hoti hai. Pakki limit ke liye Vercel me Firewall kholo aur ek Rate Limit rule banao: path `/api/chat`, 60 second me 10 request, key IP. Hobby plan me ek rule free milta hai. Origin check doosri websites ko rokta hai, script likhne wale ko nahi.

## Developers

Plain HTML, CSS and JavaScript. No build step and nothing to install.
The video screen uses a copy of [Mediabunny](https://github.com/Vanilagy/mediabunny) 1.66.8 (MPL-2.0, unchanged) in `vendor/`. The chat screen does not load it.

```sh
npm start         # http://localhost:8080, without api/chat
npm test          # command and server tests (Gemini is mocked)
npm run test:ui   # phone-size browser tests, needs Playwright and ffmpeg
```

- The product name is in `config.js`. `manifest.webmanifest` must match it, and a test checks this.
- `parser.js` and `video-commands.js` hold all command rules. `api/chat.js` is the Vercel Function that calls Gemini (model name at the top). Add a test in `tests/` before changing them.
- Bugs and untested areas: `BUGS.md`. Coding rules: `CLAUDE.md`.
