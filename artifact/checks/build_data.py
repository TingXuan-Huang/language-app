"""Write the artifact's js/data.js from the local app's data files, so both versions share one source.

Run it after changing data/starter_words.txt, data/french_sounds.json or demo_cards.py:
    python artifact/checks/build_data.py
"""
import json, sys
from pathlib import Path

app = Path(__file__).resolve().parents[2]  # the local app, at the top of this repository
sys.path.insert(0, str(app))
import demo_cards  # noqa: E402

words = [l.strip() for l in (app / "data/starter_words.txt").read_text(encoding="utf-8").splitlines()
         if l.strip() and not l.startswith("#")]
sounds = json.loads((app / "data/french_sounds.json").read_text(encoding="utf-8"))
keep = ["french", "kind", "gender", "ipa", "say_it", "definition_fr", "example_fr", "translation",
        "example_translation", "homophones", "emoji"]
cards = [{k: c[k] for k in keep} for c in demo_cards.CARDS]

def lines(items):
    return "[\n" + ",\n".join("  " + json.dumps(i, ensure_ascii=False) for i in items) + ",\n]"

out = ("// Built by build_data.py from the local app's data files (starter words, sounds guide, demo cards).\n\n"
       "// Common, easy-to-picture words in teaching order. Nouns carry their article.\n"
       f"export const STARTER_WORDS = {lines(words)};\n\n"
       "// The Sounds guide. A sound with `ipa` symbols is also tracked in the pronunciation analysis.\n"
       f"export const SOUNDS = {lines(sounds)};\n\n"
       "// Ready-made cards for demo mode, used when Claude can't be reached from the page.\n"
       f"export const DEMO_CARDS = {lines(cards)};\n")
Path(__file__).resolve().parents[1].joinpath("js", "data.js").write_text(out, encoding="utf-8")
print(len(words), "words,", len(sounds), "sounds,", len(cards), "demo cards")
