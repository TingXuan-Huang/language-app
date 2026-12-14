"""Local storage: word cards in one SQLite file, their pictures in a folder.

Cards go in and come out as plain dicts. This module owns the database layout;
history.py uses the `reviews` and `attempts` tables created here.
"""

import json
import sqlite3
import time
from pathlib import Path

CARD_FIELDS = [
    "word", "asked", "french", "kind", "gender", "ipa", "say_it",
    "definition_fr", "example_fr", "translation", "example_translation",
    "homophones", "emoji",
    "picture_file", "picture_credit", "picture_page", "picture_options",
    "box", "due", "first_seen",
]
LIST_FIELDS = ["homophones", "picture_options"]  # kept as JSON text in the database
NEW_CARD = {"box": 0, "homophones": [], "picture_options": []}

# TODO(prototype): no migrations. After adding a name to CARD_FIELDS, delete my_data/words.db to start
# fresh, or add the column by hand (ALTER TABLE cards ADD COLUMN ...).
SCHEMA = f"""
CREATE TABLE IF NOT EXISTS cards (id INTEGER PRIMARY KEY, {", ".join(CARD_FIELDS)}, UNIQUE (word));
CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY, card_id INTEGER, correct INTEGER, day TEXT);
CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY, card_id INTEGER, heard TEXT, ok INTEGER, day TEXT);
"""


def open_db(path):
    """Open (and create if needed) the database file."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def add_card(db, card):
    """Save a new card and return its id."""
    card = {**NEW_CARD, **card}
    marks = ", ".join("?" for _ in CARD_FIELDS)
    values = [_to_column(field, card.get(field)) for field in CARD_FIELDS]
    with db:
        cursor = db.execute(f"INSERT INTO cards ({', '.join(CARD_FIELDS)}) VALUES ({marks})", values)
    return cursor.lastrowid


def update_card(db, card_id, **changes):
    """Change some fields of a card, e.g. update_card(db, 3, box=2, due='2026-12-20')."""
    unknown = set(changes) - set(CARD_FIELDS)
    if unknown:
        raise ValueError(f"Not card fields: {unknown}")
    sets = ", ".join(f"{field} = ?" for field in changes)
    values = [_to_column(field, value) for field, value in changes.items()]
    with db:
        db.execute(f"UPDATE cards SET {sets} WHERE id = ?", [*values, card_id])


def get_card(db, card_id):
    row = db.execute("SELECT * FROM cards WHERE id = ?", [card_id]).fetchone()
    return _to_card(row) if row else None


def find_card(db, word):
    """Find a card by its bare word, or by the word that was originally asked for."""
    row = db.execute("SELECT * FROM cards WHERE word = ? OR asked = ?", [word, word]).fetchone()
    return _to_card(row) if row else None


def list_cards(db):
    return [_to_card(row) for row in db.execute("SELECT * FROM cards ORDER BY id")]


def delete_card(db, card_id):
    """Remove a card together with its history."""
    with db:
        for table, column in [("cards", "id"), ("reviews", "card_id"), ("attempts", "card_id")]:
            db.execute(f"DELETE FROM {table} WHERE {column} = ?", [card_id])


def save_picture(folder, card_id, data, extension):
    """Write picture bytes to the folder and return the file name."""
    Path(folder).mkdir(parents=True, exist_ok=True)
    name = f"{card_id}-{int(time.time() * 1000)}{extension}"  # new name each time, so browsers reload it
    (Path(folder) / name).write_bytes(data)
    return name


def _to_column(field, value):
    return json.dumps(value or [], ensure_ascii=False) if field in LIST_FIELDS else value


def _to_card(row):
    card = dict(row)
    for field in LIST_FIELDS:
        card[field] = json.loads(card[field] or "[]")
    return card


if __name__ == "__main__":
    db = open_db(":memory:")
    card_id = add_card(db, {"word": "pomme", "french": "la pomme", "homophones": ["paume"]})
    update_card(db, card_id, box=1, due="2026-12-14")
    print(get_card(db, card_id))
