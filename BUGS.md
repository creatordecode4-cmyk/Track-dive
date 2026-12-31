# Bugs

Every fixed bug has a regression test in `tests/` or `android/e2e.test.js`.

## Fixed

| # | What went wrong | Root cause | Fix |
|---|---|---|---|
| 1 | "map mein Connaught Place" searched for "mein Connaught Place" | The map pattern swallowed the space before "mein" | The space moved into the lookahead |
| 2 | `https://google.com@evil.com` became a Google search | "google" was found inside an address | Service names inside addresses are ignored |
| 3 | "please play ..." was not understood | "please" hid the first command word | A leading "please" is removed first |
| 4 | "aaj ka mausam batao", "delhi ka weather dikhao", "मौसम कैसा है" were not understood | No rule for general "dikhao / batao / kaisa" requests | They become a Google search |
| 5 | "... bolo ki X" put "bolo ki" in the WhatsApp message | "bolo" was not a message connector | Added bolo, kaho and similar words |
| 6 | "message Rahul saying hello" was not understood | Only "send message" and "message bhejo" were known | Added a leading "message ... saying" |
| 7 | "whatsapp par video call karo" drafted a wrong message | Calls were treated as message text | The app now says WhatsApp calls are not possible |
| 8 | "9876543210 call" was not understood | A verb was required after "call" | Number followed by "call" is accepted |
| 9 | "Mumbai jaana hai", "main delhi kaise jaun", "delhi ka map" failed or kept "main" | Missing phrasings | Added to the maps rules |
| 10 | "nazdiki / sabse paas ka ..." and "where is the nearest ..." were wrong | Missing phrasings, and "nearest" was checked too early | Added, and "where" is now checked first |
| 11 | "10 by 2" and "5 aur 6 kitna hota hai" were not calculated | Missing operator words | Added |
| 12 | "rasta dikhao" gave no useful help | No place was given | The app asks where to go |
| 13 | Half an emoji crashed the parser | `encodeURIComponent` rejects broken text | Broken characters are replaced first |
| 14 | "whatsapp kholo" and "व्हाट्सएप खोलो" asked for a message | Opening WhatsApp was treated as an empty draft | WhatsApp is now in the list of things that open |
| 15 | "mera gmail kholo", "मेरे जीमेल खोलो" were not understood, "mera youtube kholo" searched for "mera" | Filler words stayed in the name | Filler words are ignored in open commands |
| 16 | "youtube par mujhe tumse pyar hai" lost "mujhe" | Filler words were also removed from search text | They are now removed only before the command |
| 17 | "gmail.com kholo" opened google.com | The name was replaced by part of the wrong address | The name itself is used |
| 18 | Phones that cannot encode sound (iOS before 26) got a video with raw PCM sound after a speed change | The library falls back to PCM, which many players cannot play in an MP4 | PCM is not allowed, the app asks to remove the sound first |
| 19 | "shuru se 10 second kaato", "aakhri ke 5 second hatao", "awaj hatao", "पंद्रह सेकंड" were not understood | Missing phrasings | Added to the video rules |
| 20 | "whatsapp business kya hai" drafted a WhatsApp message, and "startup kya hota hai" became a search | Every sentence with a service or question word was treated as a command | Questions go to the assistant. Google is only the fallback when the AI is not available |
| 21 | Android 16: closing the bubble's panel could disconnect the speech service before it handled "cancel" | Cancel and disconnect were sent together, and either could arrive first | The app disconnects one second after the cancel. `android/e2e.test.js` also checks Android's own record of mic use |

## Known limits (not fixed)

- "whatsapp kholo" uses the app link `whatsapp://send`. If WhatsApp is not installed, nothing happens.
- The rate limit in `api/chat.js` is counted in memory, so it is weak. See the README for a real one.
- The AI can be wrong, and does not know live facts.
- Commands are not part of what the AI sees, so "wahan kya khaye" after "Jaipur ka rasta" is unclear to it.
- Android bubble: no typing, and no chat history after the panel closes. It must be started again after the phone restarts. Some bank apps refuse to work while any bubble is on the screen.
- Number words work only from zero to ten ("sau plus do" does not work, "100 plus 2" does).
- "500 + 18%" is not calculated, because its meaning is unclear. "500 ka 18%" works.
- "whatsapp Rahul" (no message) drafts the text "Rahul". The screen shows this before you tap.
- "2024-25" is treated as a subtraction.
- Old browsers (for example iOS before 16.4) cannot run the app.

- Changing the speed also changes the pitch of the sound.
- If the browser cannot encode AAC sound, a speed change saves Opus sound in the MP4. Some apps or phones may play that without sound.
- "upar likho" only writes at the top, up to 100 letters. New text replaces the old text.
- The new video is built in memory, so files over 300 MB (100 MB on phones with 2 GB memory or less) are refused.

## Never tested

- The real Gemini service and the function on Vercel: tests use a mocked answer.
- The real phone keyboard, and replies read aloud by a real voice.
- Real microphone, real Hindi or English voices, noise, accents.
- Real phones: Android, iPhone, installed app, opening the WhatsApp, YouTube and Maps apps or the dialer.
- Video editing on a real phone: speed, heat, memory, sharing, HEVC, HDR and 4K videos. The tests used H.264, VP9, AAC and Opus in desktop Chromium.
- Safari and Firefox.
- Screen readers.
- The Android bubble on a real phone: the real speech service, noise, battery savers of phone brands, the install warnings. The emulator test replaces only the speech service and runs offline.
- `/api/chat` called from the real Android app has no repeatable test: the emulator is offline on purpose. It answered once in an early emulator run that was online by mistake.
