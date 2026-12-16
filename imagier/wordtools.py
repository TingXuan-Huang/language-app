"""Small text helper shared by several modules: reduce what was typed or heard to the bare word."""

import re

ARTICLES = ("le ", "la ", "les ", "l'", "un ", "une ", "des ")


def bare_word(text):
    """'La Pomme!' -> 'pomme', "l’arbre" -> 'arbre': lowercase, no article, no punctuation."""
    text = text.lower().replace("’", "'")
    text = re.sub(r"[^\w\s'-]", " ", text)  # \w keeps accented letters such as é, œ, ç
    text = " ".join(text.split())
    for article in ARTICLES:
        if text.startswith(article):
            return text[len(article):].strip()
    return text


if __name__ == "__main__":
    for example in ["La Pomme!", "l’arbre", "les cheveux", "manger", "la pomme de terre"]:
        print(f"{example!r} -> {bare_word(example)!r}")
