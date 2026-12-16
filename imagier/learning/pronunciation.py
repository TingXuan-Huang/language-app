"""Pronunciation analytics: did the mic hear the right word, and which French sounds go wrong most.

The browser's speech recognizer only reports which words it heard. So a sound is
judged indirectly: every spoken try counts for each tricky sound in that word's
IPA, and sounds whose words are often misheard float to the top.
"""

import json
import unicodedata
from pathlib import Path

from imagier.wordtools import bare_word

SOUNDS_FILE = Path(__file__).parents[1] / "data" / "french_sounds.json"
MIN_TRIES = 3  # spoken tries needed before a sound is judged
NASAL_MARK = "̃"  # the tilde above a nasal vowel, e.g. in ɑ̃


def load_sounds(path=SOUNDS_FILE):
    """The sounds guide: a list of dicts with id, name, ipa symbols, tip and examples."""
    return json.loads(Path(path).read_text(encoding="utf-8"))


def is_match(card, heard):
    """True if any phrase the recognizer heard is the card's word, or sounds the same."""
    # TODO(prototype): "sounds the same" relies on the homophones Claude listed on the card. A phonetic
    # dictionary, or a speech service that scores each sound, would judge this properly.
    accepted = {_sound_key(text) for text in [card["french"], card["word"], *card.get("homophones", [])]}
    return any(_sound_key(phrase) in accepted for phrase in heard)


def sounds_in(ipa, sounds):
    """Ids of the guide's sounds that occur in an IPA string."""
    spoken = _spaced(ipa)
    return [s["id"] for s in sounds if any(_spaced(symbol) in spoken for symbol in s.get("ipa", []))]


def sound_stats(attempts, sounds):
    """Per sound: spoken tries that contained it and how many were heard right. Weakest first."""
    stats = {s["id"]: {"id": s["id"], "name": s["name"], "tries": 0, "ok": 0} for s in sounds if s.get("ipa")}
    for attempt in attempts:
        for sound_id in sounds_in(_word_ipa(attempt["french"], attempt["ipa"]), sounds):
            stats[sound_id]["tries"] += 1
            stats[sound_id]["ok"] += 1 if attempt["ok"] else 0
    judged = [s for s in stats.values() if s["tries"] >= MIN_TRIES]
    return sorted(judged, key=lambda s: s["ok"] / s["tries"])


def recent_misses(attempts, limit=12):
    """Distinct mishearings, newest first: what was aimed at, what was heard, and how many times."""
    times = {}
    for attempt in reversed(attempts):
        if not attempt["ok"] and attempt["heard"]:
            key = (attempt["french"], attempt["ipa"], attempt["heard"][0])
            times[key] = times.get(key, 0) + 1
    return [{"french": french, "ipa": ipa, "heard": heard, "times": count}
            for (french, ipa, heard), count in list(times.items())[:limit]]


def _sound_key(text):
    """Bare word without the silent plural ending: 'Les pommes' -> 'pomme'."""
    word = bare_word(text)
    return word[:-1] if len(word) > 3 and word[-1] in "sx" else word


def _word_ipa(french, ipa):
    """The IPA of the word without its article, ('le chat', 'lə ʃa') -> 'ʃa', so that the
    sounds of le and la are not counted again for every noun."""
    text, ipa = french.lower().replace("’", "'"), ipa.strip()
    if text.startswith(("le ", "la ", "les ")) and " " in ipa:
        return ipa.split(" ", 1)[1]
    if text.startswith("l'") and ipa.startswith("l"):
        return ipa[1:]
    return ipa


def _spaced(ipa):
    """' l ɑ̃ f ɑ̃ ' for 'lɑ̃fɑ̃': phonemes separated by spaces, a nasal vowel kept as one unit."""
    phonemes = []
    for char in unicodedata.normalize("NFD", ipa):
        if char == NASAL_MARK and phonemes:
            phonemes[-1] += char
        elif char.isalpha():
            phonemes.append(char)
    return " " + " ".join(phonemes) + " "


if __name__ == "__main__":
    sounds = load_sounds()
    card = {"french": "la rue", "word": "rue", "homophones": ["rues"]}
    print("heard 'la roue':", is_match(card, ["la roue"]), "| heard 'La rue.':", is_match(card, ["La rue."]))
    print("sounds in /la ʁy/:", sounds_in("la ʁy", sounds))
