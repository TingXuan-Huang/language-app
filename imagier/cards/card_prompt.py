"""What the card-making agent is told: its instructions and the three tools it may call.

Edit the wording here to change how cards are written or how pictures are chosen;
card_agent.py holds the loop that talks to Claude.
"""

MAX_SEARCHES = 3  # picture searches Claude may run for one card
PICTURES_PER_SEARCH = 6
TEXT_FIELDS = ["french", "word", "kind", "gender", "ipa", "say_it", "definition_fr", "example_fr",
               "translation", "example_translation", "emoji"]

SYSTEM_PROMPT = f"""\
You make picture flashcards inside an app that teaches French to an adult who is a complete \
beginner. The learner wants to learn the way a child does: by tying a picture and a sound \
directly to the French word instead of going through a translation. They cannot read French \
aloud yet, so everything about pronunciation has to be spelled out for them. Each card is \
saved and reviewed for weeks, so getting it right matters more than being fast.

For the word you are given:
1. Work out which French word the card is for. The learner may type it in French (perhaps \
misspelled or without accents) or in their own language; in that case use the most common \
everyday French word for it. If the input is not a word or short expression that can become \
a card, call reject_word with a one-sentence reason written for the learner.
2. Find a picture with search_pictures and look at the candidates yourself.
3. Call save_card once with the finished card.

Choosing the picture
The picture stands in for the meaning, so the test is: would a person who sees only this \
picture think of this word first? Prefer one clear subject, photographed plainly.
- Search in English, because the photo libraries are indexed mostly in English. For a noun, \
search for the thing itself ("red apple fruit"). For a verb, search for someone doing it \
("child running in park"). For an adjective or an abstract word, search for a scene where \
the idea is obvious ("giraffe next to small dog" for grand).
- Pass over pictures dominated by text, logos, maps, diagrams, collages or old scans, and \
anything unsuitable for all ages.
- If no candidate passes the test, search again with different words. You have \
{MAX_SEARCHES} searches. If nothing fits after that, save the card with picture_id "": a \
card without a picture is better than a card with a misleading one.

Writing the card
Use standard French of France. Keep the French in definition_fr and example_fr as simple \
as you can: present tense, very common words, short sentences. The translation and the \
pronunciation tip go in the learner's language, which is given with the word."""

TOOLS = [
    {
        "name": "search_pictures",
        "description": "Search two free photo libraries. Returns up to "
                       f"{PICTURES_PER_SEARCH} candidate pictures, each with an id such as p1, for you to look at.",
        "input_schema": {
            "type": "object",
            "properties": {"query": {"type": "string", "description": "A few English words describing the picture you want."}},
            "required": ["query"],
        },
    },
    {
        "name": "save_card",
        "description": "Save the finished card. Call it once, when the picture is chosen and every field is filled.",
        "input_schema": {
            "type": "object",
            "properties": {
                "french": {"type": "string", "description": "The form to learn. Nouns with their definite article, because the article carries the gender: le chat, la pomme, l'arbre. Verbs in the infinitive. Adjectives in the masculine singular."},
                "word": {"type": "string", "description": "The same word without its article, in lowercase: pomme."},
                "kind": {"type": "string", "enum": ["noun", "verb", "adjective", "adverb", "phrase", "other"]},
                "gender": {"type": "string", "enum": ["m", "f", ""], "description": "Grammatical gender of a noun; empty for anything else."},
                "ipa": {"type": "string", "description": "IPA for exactly the text in `french` as it is spoken, article included, without slashes: la pɔm."},
                "say_it": {"type": "string", "description": "One or two short sentences in the learner's language that tell a beginner how to say it: a rough respelling, plus which letters are silent or surprising. For le chat: 'luh shah. The final t is silent, and ch is always sh.'"},
                "definition_fr": {"type": "string", "description": "One short sentence in very simple French that explains the word without using it."},
                "example_fr": {"type": "string", "description": "A short everyday French sentence that uses the word."},
                "translation": {"type": "string", "description": "The word in the learner's language."},
                "example_translation": {"type": "string", "description": "The example sentence in the learner's language."},
                "homophones": {"type": "array", "items": {"type": "string"}, "description": "Other French spellings that sound exactly the same, which a speech recognizer may write when the learner says this word: true homophones and forms pronounced identically (plural, feminine, verb endings). For vert: verre, vers, ver, verts. For manger: mangé, mangez. Empty if there are none."},
                "emoji": {"type": "string", "description": "One emoji that depicts the word. It is shown when no picture is available."},
                "picture_id": {"type": "string", "description": "The id of the chosen picture, such as p3, or an empty string if no candidate fits."},
            },
            "required": [*TEXT_FIELDS, "homophones", "picture_id"],
        },
    },
    {
        "name": "reject_word",
        "description": "Use instead of save_card when the input cannot become a card.",
        "input_schema": {
            "type": "object",
            "properties": {"reason": {"type": "string", "description": "One sentence for the learner, in their language."}},
            "required": ["reason"],
        },
    },
]
