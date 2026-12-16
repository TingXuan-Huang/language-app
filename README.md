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

2. Open `imagier/settings.py` and put your email in `CONTACT`. Wikimedia's picture library asks every
   app to say who is calling.

3. Give the app your Claude API key, in the same terminal. Keep the key out of every file here.

   ```
   export ANTHROPIC_API_KEY="sk-ant-..."          (macOS, Linux)
   $env:ANTHROPIC_API_KEY = "sk-ant-..."          (Windows PowerShell)
   ```

4. Start it from this folder and open http://localhost:8321 in Chrome:

   ```
   python -m imagier
   ```

Without step 3 the app starts in **demo mode**: ten ready-made words with emoji instead of
photos, so you can try every screen before spending anything.

Stop the server with Ctrl+C. Your words, pictures and history are in `my_data/`; delete that
folder to start over.

## How to use it

The pictures below are from the artifact version, with sample words, drawings and tasks made
for this guide. In the app, Claude writes each card and task for you, and draws each picture
(the local app finds a photo instead). The local app has the Today, Look up, My words, Sounds
and Progress screens; Test and Read & write are in the artifact version so far.

### 1. Open Today

Today tells you how many new words you will meet and how many earlier words come back for
review. Press **Start**.

![Today: 2 new words to meet and 4 words to review](docs/images/01-today.png)

### 2. Meet a new word

A new word starts as a picture and a sound. Press **Show the word** to see it written. The
article is coloured by gender: blue for le, red for la.

- **Listen** and **Listen slowly** play the word. **Say it** listens to you and tells you
  whether it heard the word.
- Under the buttons are a tip for saying it, a simple French definition and an example. Tap
  either sentence to hear it.
- **Show translation** shows the English. It stays hidden until you ask.

![A new word card for manger: a drawing, the word on notebook lines, sound buttons and a French definition](docs/images/02-new-word.png)

### 3. Practise

Then come short exercises. You hear a word and pick its picture, see a picture and pick its
word, or see a picture and write the word. A word you get right comes back after a longer
gap; a word you miss comes back sooner.

<p>
  <img src="docs/images/03-which-picture.png" alt="Which picture is it? Four drawings to choose from" width="49%">
  <img src="docs/images/04-what-is-this.png" alt="What is this? A drawing of a cat and four French words" width="49%">
</p>

### 4. Look up a word you met somewhere else

Type any word from a lesson or a book, in French or English. Claude makes its card, and you
meet it in your next Today session.

![Looking up strawberry gives a card for la fraise](docs/images/07-look-up.png)

### 5. My words

Every word you have, as a picture, with how well you know it: new, learning, familiar or
known. Open one to hear it, draw a new picture, use your own photo or remove it.

![My words: a grid of drawings with each word and its level](docs/images/08-my-words.png)

### 6. Test yourself

The Test shows the picture and meaning of words you have met. Say the word in French, then
write it. A word you misspell comes back in tomorrow's session.

<p>
  <img src="docs/images/09-test-say.png" alt="Test: the picture of bread, the meaning, and Heard right after saying it" width="49%">
  <img src="docs/images/10-test-write.png" alt="Test: the answer la maison, said right and written right" width="49%">
</p>

### 7. Read in French

Read & write has four stages: sentences, short texts, passages from books, then open
writing. The stage that suits you is marked. Everything is in French first: the title, the
text, the questions and the answers. Each has a **Translate** button, and the English
stays hidden until you press it.

![A reading task: a French sentence, a word list and two questions in French](docs/images/11-reading.png)

Tap any word you don't know, even inside a question or an answer. A panel shows its picture,
its French definition, synonyms and its hidden translation. **Add to my words** saves it, so
it comes up in your Today sessions.

![The word panel for la cuisine: a drawing, the French definition and the translation](docs/images/12-word-panel.png)

Pick an answer by its letter. **Translate** on a question shows the question and its
answers in English. After **Check my answers**, each explanation is in French too.

![Two answered questions, one with its translation shown](docs/images/13-questions.png)

### 8. Write in French

Writing tasks come with words to use and a sentence to start from. Claude corrects what you
wrote, explains each change in simple French, and suggests useful words to add.

![Feedback on a sentence: 80%, the corrected sentence and what changed](docs/images/14-writing-feedback.png)

### 9. Sounds

French sounds from zero: how to make each one, and words to tap and hear, at normal or slow
speed. Start here before your first words, and come back when a sound gives you trouble.

![The Sounds guide: the u sound with example words](docs/images/15-sounds.png)

### 10. Progress

How many words you have met, how many days in a row you practised, how your tests and
reading went, and which sounds the microphone keeps mishearing. **Ask the coach** has Claude
explain what is likely going wrong.

![Progress: words met, levels, tests, reading stages and pronunciation](docs/images/16-progress.png)

### On a phone

Every screen works on a phone. The menu sits at the top.

<img src="docs/images/17-phone.png" alt="The word panel for le chat on a phone" width="300">

### How new words are paced

You get up to 5 new words a day. The more words are still in "learning", the fewer new ones
are added, and at 10 none are, so reviews come first when you need them. "Meet 3 more words
now" overrides this when you want more.

## How it is built

```
language-app/
├── imagier/             the local app (Python)
│   ├── server.py        the web addresses the page calls
│   ├── settings.py      the few settings you are most likely to change
│   ├── wordtools.py     small helpers for French words
│   ├── cards/           making word cards: Claude's agent, picture search, demo cards
│   ├── learning/        schedule, progress, pronunciation, the coach, starter words
│   ├── storage/         cards, answers and spoken tries on disk
│   ├── data/            the starter word list and the French sounds guide
│   └── static/          the page
├── tests/               the local app's tests
├── docs/                reference notes, the hosting guide, the README's pictures
├── artifact/            the version that runs inside Claude
├── Dockerfile           for hosting the local app online
└── requirements.txt
```

Each file does one job.

| File | What it does | To extend it |
|---|---|---|
| `imagier/settings.py` | Model, effort, translation language, your contact, port | Change `TRANSLATE_TO` to `"Chinese (Simplified)"` for Chinese translations and tips |
| `imagier/server.py` | Web addresses the page calls | Add a route; chat would be a new file of routes |
| `imagier/cards/card_prompt.py` | What the agent is told, and its three tools | Edit the wording to change how cards are written |
| `imagier/cards/card_agent.py` | The loop in which Claude searches, looks and saves a card | Add a tool and a branch in the loop |
| `imagier/cards/images.py` | Picture search in Wikimedia Commons and Openverse | Add a `_parse_...` function for another library |
| `imagier/cards/demo_cards.py` | Ten ready-made cards for demo mode | Add cards to `CARDS` |
| `imagier/learning/schedule.py` | When a word comes back, how many new words today | Change `INTERVAL_DAYS`, `NEW_PER_DAY`, `LEARNING_LIMIT` |
| `imagier/learning/progress.py` | The tracker's numbers | Add a key to `summarize()` |
| `imagier/learning/pronunciation.py`, `imagier/data/french_sounds.json` | Did the mic hear the word; which sounds go wrong | Add a sound to the JSON file |
| `imagier/learning/coach.py` | Claude's note on your pronunciation | Edit its instructions |
| `imagier/learning/starter_words.py`, `imagier/data/starter_words.txt` | The 150 common words, in teaching order | Edit the text file |
| `imagier/storage/store.py` | Cards in SQLite, pictures in a folder | Add a name to `CARD_FIELDS` for a new card field |
| `imagier/storage/history.py` | Exercise answers and spoken tries | Add a table next to `reviews` and `attempts` |
| `imagier/static/session.js`, `exercises.js` | Today's flow and the three exercises | Add an exercise function and name it in `askQuestion` |
| `imagier/static/card.js` | How a card looks and sounds | |
| `imagier/static/speech.js` | Speaking and listening in the browser | Swap in recorded voices here |
| `imagier/static/lookup.js`, `deck.js`, `sounds.js`, `progress.js` | One screen each | |

`docs/reference/` has a one-page note for each package and outside service the code uses.

## Host it online

To open the local app from your phone or another computer, put it on a server. The
`Dockerfile` is ready for that: online, the app asks for a password and keeps your words on
the host's disk. `docs/hosting.md` walks through it step by step on Render.

## What it costs

Reviews, sounds and listening cost nothing. Each new card is a few requests to Claude with
six small pictures attached; my estimate, not yet measured, is a few US cents per card with
`claude-sonnet-5-5` at medium effort. `claude-haiku-5-5` in `imagier/settings.py` is much cheaper.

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
- **One learner.** No accounts and no sync. On your computer the app uses Flask's built-in
  server; online it uses gunicorn and one password.
- **No database migrations.** See the note in `imagier/storage/store.py` before adding card fields.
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
`artifact/README.md`. The screenshots in "How to use it" are made by
`artifact/checks/readme_shots.py`; run it again after changing how a screen looks.

## Ideas for later

Daily chat with the agent once you know enough words, recorded human voices, a per-sound
pronunciation score, making tomorrow's cards ahead of time, themed word packs.
