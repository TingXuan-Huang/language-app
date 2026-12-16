"""The local web server: serves the page and answers its requests by calling the other modules.

Run it from the top folder of the project with:  python -m imagier   then open http://localhost:8321
"""

import hmac
import mimetypes
import os
from datetime import date
from pathlib import Path

import anthropic
from flask import Flask, jsonify, request, send_from_directory

from imagier.cards import card_agent, demo_cards, images
from imagier.learning import coach, progress, pronunciation, schedule, starter_words
from imagier.settings import APP_PASSWORD, CONTACT, HOSTED, PORT, TRANSLATE_TO
from imagier.storage import history, store
from imagier.wordtools import bare_word

HERE = Path(__file__).parent  # the imagier folder; the page is in its static/ folder
MY_DATA = Path(os.environ.get("IMAGIER_DATA") or HERE.parent / "my_data")  # your words and pictures live here
DB_FILE = MY_DATA / "words.db"
PICTURES = MY_DATA / "pictures"

mimetypes.add_type("text/javascript", ".js")  # some Windows setups serve .js as text/plain, which browsers refuse
app = Flask(__name__, static_folder=str(HERE / "static"), static_url_path="")

if HOSTED and not APP_PASSWORD:
    raise SystemExit("Imagier is hosted online (IMAGIER_HOSTED=1) but APP_PASSWORD is not set. "
                     "Set it in your host's dashboard, so that only you can open the app.")


@app.before_request
def _ask_for_password():
    """Online, the browser asks for the password once (any user name) and remembers it."""
    if not APP_PASSWORD:
        return None  # on your own computer: no password
    given = request.authorization.password if request.authorization else ""
    if hmac.compare_digest((given or "").encode(), APP_PASSWORD.encode()):
        return None
    return "Imagier needs its password.", 401, {"WWW-Authenticate": 'Basic realm="Imagier"'}


def _db():
    # TODO(prototype): a new connection per request suits one learner. Online, gunicorn runs the app behind
    # one password (see docs/hosting.md); several learners would need accounts and their own words.
    return store.open_db(DB_FILE)


def _has_key():
    return bool(os.environ.get("ANTHROPIC_API_KEY"))


def _friendly(error):
    """A message the learner can act on, for the failures that happen in normal use."""
    if isinstance(error, anthropic.AuthenticationError):
        return "Claude did not accept the API key. Check the ANTHROPIC_API_KEY you set before starting the server."
    if isinstance(error, anthropic.APIConnectionError):
        return "Could not reach Claude. Check your internet connection and try again."
    return str(error)


@app.get("/")
def page():
    return app.send_static_file("index.html")


@app.get("/pictures/<name>")
def picture(name):
    return send_from_directory(PICTURES, name)


@app.get("/api/status")
def status():
    return {"demo": not _has_key(), "language": TRANSLATE_TO, "contact_missing": "example.com" in CONTACT}


@app.get("/api/today")
def today():
    """Today's session: reviews that are due, new cards to meet, and starter words still to be made into cards."""
    db, day = _db(), date.today()
    cards = store.list_cards(db)
    slots = schedule.new_word_slots(cards, day) + request.args.get("more", 0, type=int)
    session = schedule.pick_session(cards, day, slots)
    known = {card["word"] for card in cards} | {card["asked"] for card in cards}
    practice_days = [review["day"] for review in history.list_reviews(db)]
    return jsonify({
        **session,
        "to_prepare": starter_words.next_words(known, slots - len(session["new"])),
        "streak": schedule.streak(practice_days, day),
    })


@app.get("/api/cards")
def list_cards():
    """Every card, each with the plain name of its level (new, learning, familiar, known)."""
    return jsonify([{**card, "level": schedule.level_name(card["box"])} for card in store.list_cards(_db())])


@app.post("/api/cards")
def make_card():
    """Look up a word: return its card, making it first (with Claude, or from the demo set) if it is new."""
    word = (request.json.get("word") or "").strip()
    if not word:
        return {"error": "Type a word first."}, 400
    db = _db()
    card = store.find_card(db, bare_word(word))
    if card:
        return jsonify(card)
    maker = card_agent.make_card if _has_key() else demo_cards.make_card
    try:
        made = maker(word, TRANSLATE_TO)
    except (card_agent.CardError, ValueError) as error:  # the word itself cannot become a card
        return {"error": str(error)}, 422
    except Exception as error:  # Claude or the network failed: say why here, full trace in the terminal
        app.logger.exception("Could not make a card for %r", word)
        return {"error": _friendly(error)}, 502
    return jsonify(_save_new_card(db, made))


def _save_new_card(db, made):
    picture = made.pop("picture")
    card = store.find_card(db, made["word"])  # "apple" and "pomme" lead to the same card
    if card:
        return card
    card_id = store.add_card(db, made)
    if picture:
        name = store.save_picture(PICTURES, card_id, picture["data"], images.EXTENSIONS[picture["type"]])
        store.update_card(db, card_id, picture_file=name)
    return store.get_card(db, card_id)


@app.delete("/api/cards/<int:card_id>")
def delete_card(card_id):
    db = _db()
    card = store.get_card(db, card_id)
    if card and card["picture_file"]:
        (PICTURES / card["picture_file"]).unlink(missing_ok=True)
    store.delete_card(db, card_id)
    return {"deleted": card_id}


@app.post("/api/cards/<int:card_id>/met")
def mark_met(card_id):
    """The learner has just been shown this new word: it enters box 1 and is practised today."""
    db, day = _db(), date.today().isoformat()
    store.update_card(db, card_id, box=1, due=day, first_seen=day)
    return jsonify(store.get_card(db, card_id))


@app.post("/api/cards/<int:card_id>/picture")
def swap_picture(card_id):
    """Replace the picture with the next candidate Claude was shown when it made the card."""
    db = _db()
    card = store.get_card(db, card_id)
    options = card["picture_options"]
    if len(options) < 2:
        return {"error": "No other picture is saved for this word."}, 404
    options = options[1:] + options[:1]
    try:
        data = images.download(options[0]["url"])
    except (OSError, ValueError) as error:
        return {"error": f"Could not download the next picture: {error}"}, 502
    kind = images.image_type(data)
    if not kind:
        return {"error": "The next picture could not be read. Try again to skip it."}, 502
    name = store.save_picture(PICTURES, card_id, data, images.EXTENSIONS[kind])
    if card["picture_file"]:
        (PICTURES / card["picture_file"]).unlink(missing_ok=True)
    store.update_card(db, card_id, picture_file=name, picture_credit=options[0]["credit"],
                      picture_page=options[0]["page"], picture_options=options)
    return jsonify(store.get_card(db, card_id))


@app.post("/api/review")
def review():
    """Record an exercise answer and reschedule the card."""
    db, day = _db(), date.today()
    card = store.get_card(db, request.json["card_id"])
    correct = bool(request.json["correct"])
    box, due = schedule.next_review(card["box"], correct, day)
    store.update_card(db, card["id"], box=box, due=due)
    history.add_review(db, card["id"], correct, day.isoformat())
    return jsonify(store.get_card(db, card["id"]))


@app.post("/api/attempts")
def attempt():
    """Judge what the mic heard for a card, and keep it for the pronunciation analysis."""
    db = _db()
    card = store.get_card(db, request.json["card_id"])
    heard = [str(phrase) for phrase in request.json.get("heard") or []]
    if not heard:
        return {"ok": False, "heard": ""}
    ok = pronunciation.is_match(card, heard)
    history.add_attempt(db, card["id"], heard, ok, date.today().isoformat())
    return {"ok": ok, "heard": heard[0]}


@app.get("/api/progress")
def progress_report():
    db = _db()
    attempts = history.list_attempts(db)
    return jsonify({
        **progress.summarize(store.list_cards(db), history.list_reviews(db), date.today()),
        "spoken": len(attempts),
        "sounds": pronunciation.sound_stats(attempts, pronunciation.load_sounds()),
        "misses": pronunciation.recent_misses(attempts),
    })


@app.post("/api/coach")
def coach_note():
    """Claude's reading of the recent mishearings."""
    attempts = history.list_attempts(_db())
    misses = pronunciation.recent_misses(attempts)
    if not misses:
        return {"note": "Nothing has been misheard yet. Use “Say it” on a few words first."}
    if not _has_key():
        return {"note": "The coach needs your Claude API key. This is demo mode."}
    try:
        stats = pronunciation.sound_stats(attempts, pronunciation.load_sounds())
        return {"note": coach.explain_mistakes(misses, stats, TRANSLATE_TO)}
    except Exception as error:
        app.logger.exception("The coach failed")
        return {"error": _friendly(error)}, 502


@app.get("/api/sounds")
def sounds():
    return jsonify(pronunciation.load_sounds())


def main():
    mode = "Claude makes the cards" if _has_key() else "DEMO MODE, no ANTHROPIC_API_KEY found: ten ready-made cards"
    print(f"\n  Imagier is running. Open http://localhost:{PORT}\n  {mode}\n")
    app.run(port=PORT)


if __name__ == "__main__":
    main()
