"""Stand-in for the card agent when no Claude API key is set: ten ready-made cards, no photos.

It lets you try every screen before spending anything. Real cards come from card_agent.py.
"""

from imagier.wordtools import bare_word


def _card(french, kind, gender, ipa, say_it, definition_fr, example_fr, translation, example_translation, homophones, emoji):
    return {
        "french": french, "word": bare_word(french), "kind": kind, "gender": gender, "ipa": ipa, "say_it": say_it,
        "definition_fr": definition_fr, "example_fr": example_fr, "translation": translation,
        "example_translation": example_translation, "homophones": homophones, "emoji": emoji,
        "picture": None, "picture_credit": "", "picture_page": "", "picture_options": [],
    }


CARDS = [
    _card("le chat", "noun", "m", "lə ʃa", "luh shah. The final t is silent, and ch is always “sh”.",
          "Un petit animal qui dit « miaou ».", "Le chat dort sur le lit.",
          "the cat", "The cat is sleeping on the bed.", ["chats"], "🐱"),
    _card("le chien", "noun", "m", "lə ʃjɛ̃", "luh shyeh(n). The ending is a nasal vowel: send the air through your nose and do not pronounce the n.",
          "Un animal qui dit « ouaf » et qui aime jouer.", "Le chien court dans le jardin.",
          "the dog", "The dog is running in the garden.", ["chiens"], "🐶"),
    _card("la pomme", "noun", "f", "la pɔm", "lah pom. The final e is silent.",
          "Un fruit rond, rouge ou vert.", "Je mange une pomme.",
          "the apple", "I am eating an apple.", ["pommes", "paume"], "🍎"),
    _card("l'eau", "noun", "f", "lo", "loh. The three letters e-a-u make a single sound: “o”.",
          "On la boit quand on a soif.", "Je bois de l'eau.",
          "the water", "I am drinking water.", ["eaux", "au", "haut", "oh", "lot"], "💧"),
    _card("manger", "verb", "", "mɑ̃ʒe", "mah(n)-zhay. The an is nasal, the g sounds like the s in “measure”, and the final r is silent.",
          "Mettre de la nourriture dans sa bouche.", "Je mange du pain.",
          "to eat", "I am eating bread.", ["mangé", "mangez", "mangée", "mangés"], "🍽️"),
    _card("la maison", "noun", "f", "la mɛzɔ̃", "lah meh-zoh(n). The s between two vowels sounds like z, and on is a nasal vowel.",
          "Une famille habite dedans.", "La maison est grande.",
          "the house", "The house is big.", ["maisons"], "🏠"),
    _card("le soleil", "noun", "m", "lə sɔlɛj", "luh so-lehy. The ending -eil finishes with a “y” sound, not an l.",
          "Il brille dans le ciel pendant le jour.", "Le soleil est chaud.",
          "the sun", "The sun is hot.", ["soleils"], "☀️"),
    _card("le pain", "noun", "m", "lə pɛ̃", "luh pa(n), like the start of “pan” said through the nose. Do not pronounce the n.",
          "On le fait avec de la farine et on l'achète à la boulangerie.", "Je mange du pain le matin.",
          "the bread", "I eat bread in the morning.", ["pains", "pin", "peint"], "🍞"),
    _card("boire", "verb", "", "bwaʁ", "bwahr. oi always sounds like “wa”, and the r comes from the throat.",
          "Avaler de l'eau, du lait ou du jus.", "Je bois de l'eau.",
          "to drink", "I am drinking water.", [], "🥤"),
    _card("grand", "adjective", "", "ɡʁɑ̃", "grah(n). The an is nasal and the final d is silent.",
          "Très haut ou très large.", "L'arbre est grand.",
          "big, tall", "The tree is tall.", ["grands"], "🐘"),
]


def make_card(word, translate_to="English"):
    """Same call as card_agent.make_card, answered from the ready-made list."""
    wanted = bare_word(word)
    for card in CARDS:
        if card["word"] == wanted:
            return {**card, "asked": wanted}
    known = ", ".join(card["french"] for card in CARDS)
    raise ValueError(f"Demo mode only knows these words: {known}. Set your Claude API key to look up any word.")


if __name__ == "__main__":
    print(make_card("La pomme"))
