# Web Speech API reference

- **What it is:** Speech features built into the browser: reading text aloud and turning speech into text.
- **Why we use it:** `imagier/static/speech.js` says French words (normal and slow) and listens to the learner for the "Say it" check. It is free and needs no key.
- **Version checked:** not a package; behaviour checked in Chrome on 2026-12-13 with a stand-in for the microphone and the voice
- **Install:** none
- **Official docs:** https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API

## What we use

| Function / class | What it does | Used in |
|---|---|---|
| `new SpeechSynthesisUtterance(text)` | Something to say. Set `.lang = "fr-FR"`, `.rate` (1 is normal speed) and optionally `.voice`. | `speech.js` |
| `speechSynthesis.speak(utterance)` | Says it. | `speech.js` |
| `speechSynthesis.cancel()` | Stops whatever is being said. | `speech.js`, `app.js` |
| `speechSynthesis.getVoices()` | The voices installed, each with a `.lang`. Can be empty until the `voiceschanged` event. | `speech.js` |
| `new (window.SpeechRecognition \|\| window.webkitSpeechRecognition)()` | A listener. Set `.lang = "fr-FR"` and `.maxAlternatives`. | `speech.js` |
| `recognition.start()`, `.onresult`, `.onerror`, `.onend` | Starts listening; reports what was heard, a problem, and the end. | `speech.js` |
| `event.results[0][i].transcript` | The i-th guess at what was said, best first. | `speech.js` |

## Minimal example

```js
const utterance = new SpeechSynthesisUtterance("la pomme");
utterance.lang = "fr-FR";
utterance.rate = 0.6; // slow
speechSynthesis.speak(utterance);
```

## Gotchas

- **Listening is not available everywhere.** Chrome is the safe choice; support in other browsers varies. The app hides "Say it" when the browser cannot listen.
- **The recognizer returns words, not sounds.** It cannot say how a sound was pronounced, only which word it understood. French has many words that sound alike (vert, verre, vers), so each card stores a list of same-sounding spellings to accept.
- **By default Chrome sends the audio to a speech service**, so listening needs an internet connection, and the microphone must be allowed for `localhost`.
- **The voice comes from the computer.** If no French voice is installed, words are read with the wrong accent; the app shows a notice. Voices are added in the system's speech settings.
- Browsers only speak after the first click on the page.
