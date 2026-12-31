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

Plain HTML, CSS and JavaScript. No build step and no dependencies.

```sh
npm start         # http://localhost:8080
npm test          # parser tests
npm run test:ui   # phone-size browser tests, needs Playwright
```

- The product name is in `config.js`. `manifest.webmanifest` must match it, and a test checks this.
- `parser.js` holds all command rules. Add a test in `tests/parser.test.js` before changing it.
- Bugs and untested areas: `BUGS.md`. Coding rules: `CLAUDE.md`.
