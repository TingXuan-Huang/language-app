"""What happened so far: answers given in exercises (reviews) and words spoken into the mic (attempts)."""

import json


def add_review(db, card_id, correct, day):
    with db:
        db.execute("INSERT INTO reviews (card_id, correct, day) VALUES (?, ?, ?)", [card_id, int(correct), day])


def list_reviews(db):
    rows = db.execute("SELECT card_id, correct, day FROM reviews ORDER BY id")
    return [{"card_id": row["card_id"], "correct": bool(row["correct"]), "day": row["day"]} for row in rows]


def add_attempt(db, card_id, heard, ok, day):
    """Record one spoken try. `heard` is the list of phrases the speech recognizer offered."""
    text = json.dumps(heard, ensure_ascii=False)
    with db:
        db.execute("INSERT INTO attempts (card_id, heard, ok, day) VALUES (?, ?, ?, ?)", [card_id, text, int(ok), day])


def list_attempts(db):
    """Spoken tries, oldest first, each with the card's French and IPA attached."""
    rows = db.execute(
        "SELECT a.card_id, a.heard, a.ok, a.day, c.french, c.ipa "
        "FROM attempts a JOIN cards c ON c.id = a.card_id ORDER BY a.id"
    )
    return [
        {"card_id": row["card_id"], "french": row["french"], "ipa": row["ipa"] or "",
         "heard": json.loads(row["heard"]), "ok": bool(row["ok"]), "day": row["day"]}
        for row in rows
    ]


if __name__ == "__main__":
    from imagier.storage import store

    db = store.open_db(":memory:")
    card_id = store.add_card(db, {"word": "rue", "french": "la rue", "ipa": "la ʁy"})
    add_review(db, card_id, True, "2026-12-14")
    add_attempt(db, card_id, ["la roue"], False, "2026-12-14")
    print(list_reviews(db), list_attempts(db), sep="\n")
