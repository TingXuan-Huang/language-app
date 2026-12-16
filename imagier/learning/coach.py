"""The pronunciation coach: Claude reads what the mic misheard and explains what is likely going wrong."""

import anthropic

from imagier.settings import EFFORT, MODEL

MAX_TOKENS = 6000  # ceiling for the reply, Claude's thinking included

SYSTEM_PROMPT = """\
You are the pronunciation coach inside a flashcard app for an adult who is a complete \
beginner in French. Your evidence comes from a speech recognizer: for each word the learner \
said aloud, you get the text the recognizer wrote down. The recognizer reports words, not \
sounds, and nobody has measured the learner's mouth. What you can do is compare the IPA of \
the word they aimed at with the IPA of what was written, and name the sound that most \
plausibly slipped. A single mishearing can be the recognizer's fault, so rely on patterns \
that repeat, and say so plainly when the evidence is thin.

Write to the learner, in their language, as plain text without Markdown symbols. Choose at \
most three sounds, the most important first. For each one give: the sound and the evidence \
for it (which word came out as which); what is probably happening in the mouth; one concrete \
thing to do differently; and three or four short French words to practise it with. If there \
is no clear pattern, say that instead of inventing one, and suggest what to practise aloud \
to find out more. Keep the whole note under about 180 words."""


def explain_mistakes(misses, stats, language="English", client=None):
    """Ask Claude for a short coaching note.

    misses: [{"french", "ipa", "heard", "times"}], stats: [{"name", "tries", "ok"}] (see pronunciation.py).
    """
    client = client or anthropic.Anthropic()
    reply = client.messages.create(
        model=MODEL, max_tokens=MAX_TOKENS, system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": _evidence(misses, stats, language)}],
        output_config={"effort": EFFORT},
    )
    note = "".join(block.text for block in reply.content if block.type == "text").strip()
    return note or "The coach had nothing to say this time. Please ask again."


def _evidence(misses, stats, language):
    """The learner's recent results written out as text for Claude."""
    lines = [f"The learner's language: {language}", "", "Words the recognizer got wrong, newest first:"]
    lines += [f'- aimed at "{m["french"]}" /{m["ipa"]}/, recognizer wrote "{m["heard"]}" ({m["times"]}x)' for m in misses]
    lines += ["", "How often words containing each sound were recognized correctly, weakest first:"]
    lines += [f"- {s['name']}: {s['ok']} of {s['tries']}" for s in stats]
    return "\n".join(lines)


if __name__ == "__main__":
    # Needs the ANTHROPIC_API_KEY environment variable and an internet connection.
    example_misses = [
        {"french": "la rue", "ipa": "la ʁy", "heard": "la roue", "times": 3},
        {"french": "tu", "ipa": "ty", "heard": "tout", "times": 2},
        {"french": "le vin", "ipa": "lə vɛ̃", "heard": "le vent", "times": 1},
    ]
    example_stats = [{"name": "u (as in tu)", "tries": 5, "ok": 1}, {"name": "r", "tries": 6, "ok": 5}]
    print(explain_mistakes(example_misses, example_stats))
