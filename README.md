# TrackDive

Hindi, English ya Hinglish me bolo ya likho. App sahi page ya app ka link banati hai, aur tum tap karke kholte ho.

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

## Video edit

Home screen par "🎬 Video edit karo" dabao, video chuno, phir bolo ya likho. Pehle dikhega ki kya hoga, tap ke baad hi kaam shuru hota hai.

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

- App ka apna koi server, analytics ya AI API nahi hai.
- **Mic use karne par browser tumhari awaaz apni company (jaise Google ya Apple) ke server par bhej sakta hai.** Nahi chahiye to likhkar use karo.
- Pichhle 10 command sirf isi phone ke browser me save hote hain. "History saaf karo" se mit jaate hain.
- Link kholne par tumhari search ya message us website (YouTube, Google, WhatsApp) ke paas jaata hai.

## Mic kahan chalega

MDN ke hisaab se Chrome (Android) aur Safari me speech support hai, Firefox (Android) me nahi. Jahan support nahi hai, wahan text box chalta hai.

## Developers

Plain HTML, CSS and JavaScript. No build step and nothing to install.
The video screen uses a copy of [Mediabunny](https://github.com/Vanilagy/mediabunny) 1.66.8 (MPL-2.0, unchanged) in `vendor/`. The home screen does not load it.

```sh
npm start         # http://localhost:8080
npm test          # command tests
npm run test:ui   # phone-size browser tests, needs Playwright and ffmpeg
```

- The product name is in `config.js`. `manifest.webmanifest` must match it, and a test checks this.
- `parser.js` and `video-commands.js` hold all command rules. Add a test in `tests/` before changing them.
- Bugs and untested areas: `BUGS.md`. Coding rules: `CLAUDE.md`.
