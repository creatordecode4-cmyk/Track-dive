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

## Android bubble app

Ek chhota bubble doosri apps ke upar rehta hai. Tap karo, "Hey, aaj kya karna hai?" sunai dega, phir bolo.

- `gmail kholo`, `youtube par bhajan chalao`, `Jaipur ka rasta` jaise open aur search commands seedhe khulte hain.
- WhatsApp aur email draft, call aur AI ke suggestion "Kholo" dabane par hi khulte hain. Send aur call hamesha tum khud karte ho.
- Mic sirf tab chalta hai jab panel me "Sun raha hoon" likha ho.
- App screen nahi padhti aur doosri app me type nahi karti.

### Pehli baar: signing key (sirf owner, sirf ek baar)

Signing key se Android pehchaanta hai ki naya version usi owner ka hai. Isse update purani app ke upar install hota hai.

1. Phone par https://trackdive.vercel.app/signing-key.html kholo aur "Key banao aur copy karo" dabao.
2. https://github.com/creatordecode4-cmyk/track-dive/settings/secrets/actions/new kholo (login maangega).
3. Name: `ANDROID_SIGNING_KEY`. Secret box me paste karo. "Add secret" dabao.
4. https://github.com/creatordecode4-cmyk/track-dive/actions/workflows/android.yml kholo, "Run workflow" dabao, phir hara "Run workflow" button.
5. Hara tick aane par APK release me aa jaati hai.

Key kisi ko mat bhejo aur dobara mat banao. Nayi key se bani app purani ko update nahi kar sakti, tab purani hatani padegi.

### Install

1. https://github.com/creatordecode4-cmyk/track-dive/releases/latest/download/TrackDive.apk se APK download karo aur kholo.
2. Chrome "unknown apps" ki permission maangega. Matlab: app Play Store se nahi aa rahi. Settings me Chrome ke liye allow karo, baad me band kar sakte ho.
3. Play Protect bol sakta hai ki app ya developer ko nahi pehchaanta. Naye developer ki app ke liye yeh normal hai. Scan karne do. "Harmful" bole to install mat karo.
4. TrackDive kholo aur teeno permission do. Android 15 ya upar overlay par "Restricted setting" aa sakta hai: App info me ⋮ dabao, "Allow restricted settings" chuno, phir dobara permission do.
5. "Bubble chalu karo" on karo.

### Bubble gayab ho jaye to

Naam har phone par thode alag ho sakte hain.

| Phone | Settings |
|---|---|
| Xiaomi, Redmi, POCO | App info: Autostart on, Battery "No restrictions", Other permissions me "Display pop-up windows while running in the background" on. Iske bina bubble app nahi khol sakta |
| Oppo, Realme | App management, TrackDive, Battery usage: "Allow background activity" aur "Allow auto launch" on |
| Vivo, iQOO | Battery, Background power consumption: high allow karo. Applications, Autostart: on |

Phone restart ke baad bubble app kholkar dobara chalu karna padta hai: Android mic wali service ko apne aap start nahi hone deta.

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
- `parser.js` and `video-commands.js` hold all command rules. `android/` is the bubble app: Kotlin for the bubble, mic, voice and links, and a small page (`assets/panel.*`) that runs this same `parser.js` and `ask.js`. GitHub Actions builds it, uses it on an emulator (`android/e2e.test.js`) and publishes the signed APK. `api/chat.js` is the Vercel Function that calls Gemini (model name at the top). Add a test in `tests/` before changing them.
- Bugs and untested areas: `BUGS.md`. Coding rules: `CLAUDE.md`.
