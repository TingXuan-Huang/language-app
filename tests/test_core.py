"""Tests for the offline modules: schedule, store, history, starter_words, progress, pronunciation."""

import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from imagier.learning import progress, pronunciation, schedule, starter_words
from imagier.storage import history, store
from imagier.wordtools import bare_word

TODAY = date(2026, 12, 14)


def test_bare_word():
    assert bare_word("La Pomme!") == "pomme"
    assert bare_word("l’arbre") == "arbre"
    assert bare_word("l'eau") == "eau"
    assert bare_word("les cheveux") == "cheveux"
    assert bare_word("lait") == "lait"  # starts with "la" but is not an article
    assert bare_word("la pomme de terre") == "pomme de terre"
    assert bare_word(" Une  fleur. ") == "fleur"


def test_next_review_climbs_and_resets():
    box, due = schedule.next_review(1, True, TODAY)
    assert (box, due) == (2, "2026-12-15")
    box, due = schedule.next_review(2, True, TODAY)
    assert (box, due) == (3, "2026-12-17")
    box, due = schedule.next_review(5, True, TODAY)
    assert (box, due) == (5, "2027-01-13")
    box, due = schedule.next_review(4, False, TODAY)
    assert (box, due) == (1, "2026-12-15")


def test_levels():
    assert [schedule.level_name(box) for box in range(6)] == [
        "new", "learning", "learning", "familiar", "familiar", "known"]


def test_new_word_slots_shrink_when_many_words_are_shaky():
    def cards(learning, met_today=0):
        made = [{"box": 1, "first_seen": "2026-12-01"} for _ in range(learning)]
        made += [{"box": 3, "first_seen": TODAY.isoformat()} for _ in range(met_today)]
        return made

    assert schedule.new_word_slots(cards(0), TODAY) == 5
    assert schedule.new_word_slots(cards(5), TODAY) == 5
    assert schedule.new_word_slots(cards(7), TODAY) == 3
    assert schedule.new_word_slots(cards(12), TODAY) == 0
    assert schedule.new_word_slots(cards(0, met_today=5), TODAY) == 0
    assert schedule.new_word_slots(cards(0, met_today=2), TODAY) == 3


def test_pick_session_orders_reviews_and_limits_new():
    cards = [
        {"id": 1, "box": 2, "due": "2026-12-14"},
        {"id": 2, "box": 1, "due": "2026-12-10"},
        {"id": 3, "box": 3, "due": "2026-12-20"},
        {"id": 4, "box": 0, "due": None},
        {"id": 5, "box": 0, "due": None},
    ]
    session = schedule.pick_session(cards, TODAY, slots=1)
    assert [card["id"] for card in session["review"]] == [2, 1]
    assert [card["id"] for card in session["new"]] == [4]


def test_streak():
    days = ["2026-12-11", "2026-12-12", "2026-12-13"]
    assert schedule.streak(days, TODAY) == 3  # today not practised yet: yesterday still counts
    assert schedule.streak(days + ["2026-12-14"], TODAY) == 4
    assert schedule.streak(["2026-12-10"], TODAY) == 0
    assert schedule.streak([], TODAY) == 0


def test_a_good_learner_gets_five_new_words_every_day():
    """Simulate ten days where every answer is right: new words should never pause."""
    cards, met_per_day = [], []
    for offset in range(10):
        day = TODAY + timedelta(days=offset)
        slots = schedule.new_word_slots(cards, day)
        for _ in range(slots):  # meet the new words
            cards.append({"box": 1, "due": day.isoformat(), "first_seen": day.isoformat()})
        for card in schedule.pick_session(cards, day, 0)["review"]:  # answer everything right
            card["box"], card["due"] = schedule.next_review(card["box"], True, day)
        met_per_day.append(slots)
    assert met_per_day == [5] * 10


def test_a_struggling_learner_gets_fewer_new_words():
    """If every answer is wrong, words stay in 'learning' and new words stop at the limit."""
    cards = []
    for offset in range(6):
        day = TODAY + timedelta(days=offset)
        for _ in range(schedule.new_word_slots(cards, day)):
            cards.append({"box": 1, "due": day.isoformat(), "first_seen": day.isoformat()})
        for card in schedule.pick_session(cards, day, 0)["review"]:
            card["box"], card["due"] = schedule.next_review(card["box"], False, day)
    assert len(cards) == schedule.LEARNING_LIMIT


def test_store_roundtrip_update_find_delete():
    with tempfile.TemporaryDirectory() as folder:
        db = store.open_db(Path(folder) / "sub" / "app.db")
        card_id = store.add_card(db, {"word": "pomme", "asked": "apple", "french": "la pomme",
                                      "homophones": ["paume"], "ipa": "la pɔm"})
        card = store.get_card(db, card_id)
        assert card["box"] == 0 and card["homophones"] == ["paume"] and card["picture_options"] == []
        store.update_card(db, card_id, box=2, due="2026-12-20", picture_options=[{"url": "u"}])
        assert store.find_card(db, "pomme")["box"] == 2
        assert store.find_card(db, "apple")["picture_options"] == [{"url": "u"}]
        assert store.find_card(db, "poire") is None
        assert len(store.list_cards(db)) == 1
        name = store.save_picture(Path(folder) / "pictures", card_id, b"abc", ".jpg")
        assert (Path(folder) / "pictures" / name).read_bytes() == b"abc"
        history.add_review(db, card_id, True, "2026-12-14")
        history.add_attempt(db, card_id, ["la paume"], True, "2026-12-14")
        store.delete_card(db, card_id)
        assert store.list_cards(db) == [] and history.list_reviews(db) == [] and history.list_attempts(db) == []
        db.close()


def test_store_rejects_unknown_fields_and_duplicate_words():
    db = store.open_db(":memory:")
    card_id = store.add_card(db, {"word": "chat", "french": "le chat"})
    for bad_call in (lambda: store.update_card(db, card_id, nonsense=1),
                     lambda: store.add_card(db, {"word": "chat", "french": "le chat"})):
        try:
            bad_call()
            raise AssertionError("expected an error")
        except (ValueError, store.sqlite3.IntegrityError):
            pass


def test_history_lists_what_was_added():
    db = store.open_db(":memory:")
    card_id = store.add_card(db, {"word": "rue", "french": "la rue", "ipa": "la ʁy"})
    history.add_review(db, card_id, False, "2026-12-13")
    history.add_attempt(db, card_id, ["la roue", "la rue"], False, "2026-12-13")
    assert history.list_reviews(db) == [{"card_id": card_id, "correct": False, "day": "2026-12-13"}]
    attempt = history.list_attempts(db)[0]
    assert attempt["french"] == "la rue" and attempt["heard"] == ["la roue", "la rue"] and attempt["ok"] is False


def test_starter_words_file_is_sound():
    words = starter_words.load_words()
    assert len(words) == 150
    bare = [bare_word(word) for word in words]
    assert len(set(bare)) == len(bare), "duplicate words in the list"
    assert starter_words.next_words(set(), 3) == ["le chat", "le chien", "la pomme"]
    assert starter_words.next_words({"chat", "pomme"}, 3) == ["le chien", "l'eau", "manger"]


def test_progress_summary():
    cards = [
        {"id": 1, "french": "le chat", "box": 3, "first_seen": "2026-12-10"},
        {"id": 2, "french": "la rue", "box": 1, "first_seen": "2026-12-13"},
        {"id": 3, "french": "le pain", "box": 0, "first_seen": None},
    ]
    reviews = [
        {"card_id": 1, "correct": True, "day": "2026-12-01"},  # too old for accuracy
        {"card_id": 1, "correct": True, "day": "2026-12-13"},
        {"card_id": 2, "correct": False, "day": "2026-12-13"},
        {"card_id": 2, "correct": False, "day": "2026-12-14"},
        {"card_id": 2, "correct": True, "day": "2026-12-14"},
    ]
    summary = progress.summarize(cards, reviews, TODAY)
    assert summary["levels"] == {"new": 1, "learning": 1, "familiar": 1, "known": 0}
    assert summary["words_met"] == 2
    assert summary["accuracy"] == 0.5
    assert summary["streak"] == 2
    assert summary["hardest"] == [{"id": 2, "french": "la rue", "misses": 2}]
    assert summary["new_slots_today"] == 5
    assert progress.summarize([], [], TODAY)["accuracy"] is None


def test_sounds_file_is_sound():
    sounds = pronunciation.load_sounds()
    ids = [sound["id"] for sound in sounds]
    assert len(set(ids)) == len(ids)
    for sound in sounds:
        assert sound["group"] and sound["name"] and sound["how"] and sound["examples"]
        for example in sound["examples"]:
            assert example["french"] and example["ipa"] and example["english"]
        if sound.get("ipa"):  # every tracked sound must occur in each of its own examples
            for example in sound["examples"]:
                assert sound["id"] in pronunciation.sounds_in(example["ipa"], sounds), (sound["id"], example)
    nasal = {sound["id"]: sound["ipa"] for sound in sounds if sound["group"] == "Nasal vowels"}
    assert nasal == {"an": ["ɑ̃"], "on": ["ɔ̃"], "in": ["ɛ̃", "œ̃"]}


def test_sounds_in_keeps_nasal_and_oral_vowels_apart():
    sounds = pronunciation.load_sounds()
    assert set(pronunciation.sounds_in("la ʁy", sounds)) == {"u", "r"}
    assert set(pronunciation.sounds_in("lə pɛ̃", sounds)) == {"e-mute", "in"}  # nasal ɛ̃ is not the open è
    assert set(pronunciation.sounds_in("la mɛʁ", sounds)) == {"e-open", "r"}
    assert set(pronunciation.sounds_in("bwaʁ", sounds)) == {"oi", "r"}
    assert set(pronunciation.sounds_in("la nɥi", sounds)) == {"ui"}  # ɥ is not the vowel u
    assert pronunciation.sounds_in("ã", sounds) == []  # a precomposed nasal a is not one of ours


def test_is_match_accepts_articles_plurals_and_homophones():
    card = {"french": "la pomme", "word": "pomme", "homophones": ["paume"]}
    assert pronunciation.is_match(card, ["La pomme."])
    assert pronunciation.is_match(card, ["pommes"])
    assert pronunciation.is_match(card, ["l'appât", "la paume"])
    assert not pronunciation.is_match(card, ["la pompe"])
    assert not pronunciation.is_match(card, [])
    verb = {"french": "manger", "word": "manger", "homophones": ["mangé", "mangez"]}
    assert pronunciation.is_match(verb, ["Mangez"])
    short = {"french": "le bras", "word": "bras", "homophones": []}
    assert pronunciation.is_match(short, ["le bras"]) and not pronunciation.is_match(short, ["le bar"])


def test_sound_stats_ranks_the_weakest_sound_first():
    sounds = pronunciation.load_sounds()
    attempts = (
        [{"french": "la rue", "ipa": "la ʁy", "ok": False}] * 3  # u and r: missed
        + [{"french": "Paris", "ipa": "paʁi", "ok": True}] * 3  # r: fine
        + [{"french": "le chat", "ipa": "lə ʃa", "ok": True}] * 2  # ch: only 2 tries, not judged yet
        + [{"french": "le lit", "ipa": "lə li", "ok": False}] * 4  # the article's e must not be counted
    )
    stats = pronunciation.sound_stats(attempts, sounds)
    by_id = {stat["id"]: stat for stat in stats}
    assert stats[0]["id"] == "u" and by_id["u"]["ok"] == 0 and by_id["u"]["tries"] == 3
    assert by_id["r"]["tries"] == 6 and by_id["r"]["ok"] == 3
    assert "ch" not in by_id and "e-mute" not in by_id
    assert pronunciation._word_ipa("l'eau", "lo") == "o" and pronunciation._word_ipa("les amis", "lez‿ami") == "lez‿ami"
    assert pronunciation._word_ipa("manger", "mɑ̃ʒe") == "mɑ̃ʒe" and pronunciation._word_ipa("La Rue", "la ʁy") == "ʁy"


def test_recent_misses_are_distinct_and_newest_first():
    attempts = [
        {"french": "la rue", "ipa": "la ʁy", "heard": ["la roue"], "ok": False},
        {"french": "le pain", "ipa": "lə pɛ̃", "heard": ["le pain"], "ok": True},
        {"french": "le vin", "ipa": "lə vɛ̃", "heard": ["le vent", "le vin"], "ok": False},
        {"french": "tu", "ipa": "ty", "heard": [], "ok": False},  # nothing heard: nothing to learn from
        {"french": "la rue", "ipa": "la ʁy", "heard": ["la roue", "la rue"], "ok": False},
    ]
    assert pronunciation.recent_misses(attempts) == [
        {"french": "la rue", "ipa": "la ʁy", "heard": "la roue", "times": 2},
        {"french": "le vin", "ipa": "lə vɛ̃", "heard": "le vent", "times": 1},
    ]


if __name__ == "__main__":
    from run_all import run_module
    run_module(sys.modules[__name__])
