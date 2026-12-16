"""The tracker: turns the cards and the review history into a picture of how well the words are known."""

from datetime import date, timedelta

from imagier.learning import schedule

RECENT_DAYS = 7  # window for accuracy and "hardest words"
HARDEST_COUNT = 5


def summarize(cards, reviews, today):
    """Counts per level, recent accuracy, streak, hardest words and today's room for new words."""
    levels = {"new": 0, "learning": 0, "familiar": 0, "known": 0}
    for card in cards:
        levels[schedule.level_name(card["box"])] += 1
    since = (today - timedelta(days=RECENT_DAYS - 1)).isoformat()
    recent = [review for review in reviews if review["day"] >= since]
    return {
        "levels": levels,
        "words_met": len(cards) - levels["new"],
        "accuracy": _share_correct(recent),
        "streak": schedule.streak([review["day"] for review in reviews], today),
        "hardest": _hardest(cards, recent),
        "new_slots_today": schedule.new_word_slots(cards, today),
        "new_per_day": schedule.NEW_PER_DAY,
        "learning_limit": schedule.LEARNING_LIMIT,
    }


def _share_correct(reviews):
    """Fraction of right answers, or None when there is nothing to judge yet."""
    if not reviews:
        return None
    return sum(1 for review in reviews if review["correct"]) / len(reviews)


def _hardest(cards, reviews):
    """The words answered wrong most often in the given reviews."""
    misses = {}
    for review in reviews:
        if not review["correct"]:
            misses[review["card_id"]] = misses.get(review["card_id"], 0) + 1
    french = {card["id"]: card["french"] for card in cards}
    ranked = sorted(misses.items(), key=lambda item: -item[1])[:HARDEST_COUNT]
    return [{"id": card_id, "french": french[card_id], "misses": count} for card_id, count in ranked if card_id in french]


if __name__ == "__main__":
    today = date(2026, 12, 14)
    cards = [
        {"id": 1, "french": "le chat", "box": 3, "first_seen": "2026-12-10"},
        {"id": 2, "french": "la rue", "box": 1, "first_seen": "2026-12-13"},
        {"id": 3, "french": "le pain", "box": 0, "first_seen": None},
    ]
    reviews = [
        {"card_id": 1, "correct": True, "day": "2026-12-13"},
        {"card_id": 2, "correct": False, "day": "2026-12-13"},
        {"card_id": 2, "correct": True, "day": "2026-12-14"},
    ]
    print(summarize(cards, reviews, today))
