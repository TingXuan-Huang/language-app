"""The built-in list of common, easy-to-picture French words, in the order they are taught."""

from pathlib import Path

from imagier.wordtools import bare_word

WORDS_FILE = Path(__file__).parents[1] / "data" / "starter_words.txt"


def load_words(path=WORDS_FILE):
    """Read the list: one word per line, blank lines and # comments ignored."""
    lines = Path(path).read_text(encoding="utf-8").splitlines()
    return [line.strip() for line in lines if line.strip() and not line.startswith("#")]


def next_words(known_words, count, words=None):
    """The next `count` words from the list whose bare form is not in `known_words`."""
    words = load_words() if words is None else words
    fresh = [word for word in words if bare_word(word) not in known_words]
    return fresh[:count]


if __name__ == "__main__":
    print(len(load_words()), "words in the list")
    print(next_words({"chat", "pomme"}, 5))
