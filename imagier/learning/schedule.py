"""Spaced-repetition rules: when a word comes back, and how many new words today can take.

A card's `box` says how well it is known: 0 = not met yet, 1-2 = learning,
3-4 = familiar, 5 = known. A right answer moves it up a box and pushes the next
review further away; a wrong answer sends it back to box 1.
"""

from datetime import date, timedelta

# TODO(prototype): fixed steps for every word. A fuller scheduler would adapt the steps to each word.
INTERVAL_DAYS = {1: 1, 2: 3, 3: 7, 4: 14, 5: 30}  # box -> days until the next review
TOP_BOX = 5
NEW_PER_DAY = 5  # new words met per day, at most
LEARNING_LIMIT = 10  # new words pause while this many are still in "learning"
REVIEW_LIMIT = 30  # reviews in one session, at most


def level_name(box):
    """Plain name for how well a word is known."""
    if box == 0:
        return "new"
    if box <= 2:
        return "learning"
    if box <= 4:
        return "familiar"
    return "known"


def next_review(box, correct, today):
    """After an answer, return (new_box, due_day); due_day is an ISO date string."""
    if not correct:
        return 1, (today + timedelta(days=1)).isoformat()
    box = max(box, 1)
    due = today + timedelta(days=INTERVAL_DAYS[box])
    return min(box + 1, TOP_BOX), due.isoformat()


def new_word_slots(cards, today, new_per_day=NEW_PER_DAY, learning_limit=LEARNING_LIMIT):
    """How many new words may be met today: fewer while many words are still shaky."""
    met_today = sum(1 for card in cards if card["first_seen"] == today.isoformat())
    learning = sum(1 for card in cards if level_name(card["box"]) == "learning")
    return max(0, min(new_per_day - met_today, learning_limit - learning))


def pick_session(cards, today, slots):
    """Today's work: reviews that are due (most overdue first) and up to `slots` unmet cards."""
    due = [card for card in cards if card["box"] >= 1 and card["due"] <= today.isoformat()]
    due.sort(key=lambda card: (card["due"], card["box"]))
    unmet = [card for card in cards if card["box"] == 0]
    return {"review": due[:REVIEW_LIMIT], "new": unmet[:slots]}


def streak(practice_days, today):
    """Days in a row with practice, ending today (or yesterday if today has none yet)."""
    days = set(practice_days)
    day = today if today.isoformat() in days else today - timedelta(days=1)
    count = 0
    while day.isoformat() in days:
        count += 1
        day -= timedelta(days=1)
    return count


if __name__ == "__main__":
    today = date(2026, 12, 14)
    box, due = 1, today.isoformat()
    for answer in [True, True, False, True]:
        box, due = next_review(box, answer, today)
        print(f"answer {'right' if answer else 'wrong'} -> box {box} ({level_name(box)}), due {due}")
