# Bugs

Every fixed parser bug has a regression test in `tests/parser.test.js`.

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

## Known limits (not fixed)

- "whatsapp kholo" uses the app link `whatsapp://send`. If WhatsApp is not installed, nothing happens.
- Number words work only from zero to ten ("sau plus do" does not work, "100 plus 2" does).
- "500 + 18%" is not calculated, because its meaning is unclear. "500 ka 18%" works.
- "whatsapp Rahul" (no message) drafts the text "Rahul". The screen shows this before you tap.
- "2024-25" is treated as a subtraction.
- Old browsers (for example iOS before 16.4) cannot run the app.

## Never tested

- Real microphone, real Hindi or English voices, noise, accents.
- Real phones: Android, iPhone, installed app, opening the WhatsApp, YouTube and Maps apps or the dialer.
- Screen readers.
