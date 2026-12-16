# Imagier, artifact version

This folder is the version of Imagier that runs inside Claude as an artifact. It does what the
local app at the top of this repository does, plus a few things the local app doesn't do yet.
It asks Claude through the account of whoever opens it, so it needs no API key.

## How it differs from the local app

| | Local app | Artifact |
|---|---|---|
| Claude | Your API key, from `imagier/server.py` | The viewer's own Claude account |
| Pictures | Photos from Wikimedia Commons and Openverse | A drawing by Claude, checked once and redrawn if unclear, or your own photo |
| Storage | `my_data/` on your computer | The artifact's own storage, private to each viewer |
| Voice and mic | The browser's built-in voice and speech recognition | Claude's voice and dictation |
| Test screen | No | Say the word, then write it. A word spelled wrong comes back the next day |
| Read & write | No | Four stages (sentences, short texts, book passages, open writing), made one task at a time and saved |
| Word panel | No | Tap any French word to see its picture, French definition, synonyms and hidden translation, and add it to your words |

For pictures of every screen and how to use it, see "How to use it" in the
[main README](../README.md#how-to-use-it).

On Read & write, everything Claude writes starts in French, and each translation stays hidden
behind its own Translate button. Book passages only come from works in the public domain.
Exam-style texts are written by Claude, never copied from real exams.

## The files

- `index.html` and `style.css`: the page and its notebook look. The fonts are in `fonts/`.
- `js/app.js`: switches between screens.
- `js/api.js` and `js/backend.js`: the screens ask for data by the same addresses the local app's
  server answers (`/api/today`, `/api/cards` and so on). `api.js` sends each one to a function
  in `backend.js`, which does in the page what `imagier/server.py` does.
- `js/agent.js`: makes word cards and drawings.
- `js/tutor.js`: makes reading and writing tasks, grades answers and writing, and suggests books.
- `js/peek.js` and `js/translate.js`: the tappable French words, the word panel and the
  Translate buttons.
- `js/store.js` and `js/synced.js`: saving cards and tasks.
- `js/platform.js` and `js/claude.js`: the link to Claude's artifact platform.
- `js/data.js`: the starter words, sounds guide and demo cards. It is built from the local app's
  data files, so both versions share one source.
- The other files in `js/` are the screens, and logic shared with the local app (schedule,
  tracker, pronunciation).

Served from an ordinary web server outside Claude, the page opens in demo mode: ten ready-made
words, and nothing is saved.

## Checks

`checks/` drives the page in headless Chrome. `fake_platform.js` stands in for Claude's
platform, with canned answers, a fake database, voice and microphone.

```
pip install playwright
cd artifact/checks
python artifact_check.py      # today's session, look up, my words, sounds, progress, demo mode
python features_check.py      # Test, Read & write, the word panel, French-first tasks
```

```
python readme_shots.py        # retakes the screenshots in docs/images/ for the main README
```

`readme_samples.js` gives the screenshots their sample words, drawings and tasks.

All three scripts need Chrome installed. Each one ends with `... CHECK PASSED` or lists the problems
it found. Screenshots go to `checks/shots/`, which git ignores.

After changing `imagier/data/starter_words.txt`, `imagier/data/french_sounds.json` or
`imagier/cards/demo_cards.py`, run
`python artifact/checks/build_data.py` to rebuild `js/data.js`.
