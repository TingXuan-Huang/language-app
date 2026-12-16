# Imagier: French picture words

A local app for learning French words the way a child does: a picture and a sound first,
simple French second, translation only when you ask. It sits beside your lessons and books.
An *imagier* is a French children's picture-word book.

## Run it

You need Python 3.10 or newer and Chrome.

1. Open a terminal in this folder and install the two packages:

   ```
   python3 -m venv .venv              (Windows: python -m venv .venv)
   source .venv/bin/activate          (Windows: .venv\Scripts\activate)
   pip install -r requirements.txt
   ```

2. Open `settings.py` and put your email in `CONTACT`. Wikimedia's picture library asks every
   app to say who is calling.

3. Give the app your Claude API key, in the same terminal. Keep the key out of every file here.

   ```
   export ANTHROPIC_API_KEY="sk-ant-..."          (macOS, Linux)
   $env:ANTHROPIC_API_KEY = "sk-ant-..."          (Windows PowerShell)
   ```

4. Start it and open http://localhost:8321 in Chrome:

   ```
   python server.py
   ```

Without step 3 the app starts in **demo mode**: ten ready-made words with emoji instead of
photos, so you can try every screen before spending anything.

Stop the server with Ctrl+C. Your words, pictures and history are in `my_data/`; delete that
folder to start over.

## The five screens

- **Today**: a few new words (5 a day at most), then reviews. A new word shows its picture and
  plays its sound before you see it written. Exercises follow: hear the word and pick the
  picture, see the picture and pick the word, see the picture and write the word.
- **Look up**: type any word from a lesson or a book, in French or your own language. The
  agent makes its card and the word joins your next Today session.
- **My words**: every card as a picture. Open one to hear it, try another picture or remove it.
- **Sounds**: French sounds from zero, with words to tap and hear, at normal or slow speed.
- **Progress**: how many words are learning, familiar or known, and which sounds the
  microphone keeps mishearing. "Ask the coach" has Claude explain what is likely going wrong.

New words adapt to you. Answer well and you get 5 new words every day. The more words are
still in "learning", the fewer new ones are added, and at 10 none are, so reviews come first
when you need them. "Meet 3 more words now" overrides this when you want more.

## How it is built

Each file does one job. Python files are in this folder, the page is in `static/`.

| File | What it does | To extend it |
|---|---|---|
| `settings.py` | Model, effort, translation language, your contact, port | Change `TRANSLATE_TO` to `"Chinese (Simplified)"` for Chinese translations and tips |
| `schedule.py` | When a word comes back, how many new words today | Change `INTERVAL_DAYS`, `NEW_PER_DAY`, `LEARNING_LIMIT` |
| `store.py` | Cards in SQLite, pictures in a folder | Add a name to `CARD_FIELDS` for a new card field |
| `history.py` | Exercise answers and spoken tries | Add a table next to `reviews` and `attempts` |
| `starter_words.py`, `data/starter_words.txt` | The 150 common words, in teaching order | Edit the text file |
| `progress.py` | The tracker's numbers | Add a key to `summarize()` |
| `pronunciation.py`, `data/french_sounds.json` | Did the mic hear the word; which sounds go wrong | Add a sound to the JSON file |
| `images.py` | Picture search in Wikimedia Commons and Openverse | Add a `_parse_...` function for another library |
| `card_prompt.py` | What the agent is told, and its three tools | Edit the wording to change how cards are written |
| `card_agent.py` | The loop in which Claude searches, looks and saves a card | Add a tool and a branch in the loop |
| `coach.py` | Claude's note on your pronunciation | Edit its instructions |
| `demo_cards.py` | Ten ready-made cards for demo mode | Add cards to `CARDS` |
| `server.py` | Web addresses the page calls | Add a route; chat would be a new file of routes |
| `static/session.js`, `exercises.js` | Today's flow and the three exercises | Add an exercise function and name it in `askQuestion` |
| `static/card.js` | How a card looks and sounds | |
| `static/speech.js` | Speaking and listening in the browser | Swap in recorded voices here |
| `static/lookup.js`, `deck.js`, `sounds.js`, `progress.js` | One screen each | |

`docs/reference/` has a one-page note for each package and outside service the code uses.

## What it costs

Reviews, sounds and listening cost nothing. Each new card is a few requests to Claude with
six small pictures attached; my estimate, not yet measured, is a few US cents per card with
`claude-sonnet-5-5` at medium effort. `claude-haiku-5-5` in `settings.py` is much cheaper.

## Simplified for now

- **Pronunciation checking is indirect.** The browser reports which word it understood, not
  how each sound was made. The app infers trouble sounds from which words are misheard, and
  accepts the same-sounding spellings Claude listed on each card. Scoring each sound would
  need a dedicated speech service.
- **Openverse rations anonymous searches** (about 5 an hour by its defaults), so most pictures
  come from Wikimedia Commons. Registering a free Openverse key is not built.
- **The voice is the computer's own.** Quality depends on the French voice installed.
- **Cards are made while you wait.** A new card can take half a minute or so (not yet timed
  against the real service); the day's cards are made one after another while you study.
- **One learner, one computer.** No accounts, no sync, Flask's built-in server.
- **No database migrations.** See the note in `store.py` before adding card fields.
- The shortcuts are marked `TODO(prototype)` in the code.

## Tests

```
python tests/run_all.py
```

The tests run offline. Claude is played by a small stand-in server (`tests/fake_claude.py`)
that the real `anthropic` client talks to, and the picture libraries by saved sample answers.
What they cannot show is how good Claude's cards and picture choices are, or whether the
live picture searches answer as documented: the first real run on your computer tests that.

## The artifact version

`artifact/` holds a version of Imagier that runs inside Claude as an artifact, with no server
and no API key. It adds a Test screen, a Read & write section with four stages, and a word
panel: tap any French word to see its picture, French definition and synonyms. See
`artifact/README.md`.

## Ideas for later

Daily chat with the agent once you know enough words, recorded human voices, a per-sound
pronunciation score, making tomorrow's cards ahead of time, themed word packs.
