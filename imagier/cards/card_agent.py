"""The card-making agent: Claude writes one word's card, searches pictures, looks at them and picks one.

Claude gets three tools and decides how to use them: search_pictures (as often
as it needs, within a limit), then save_card or reject_word to finish.
"""

import base64

import anthropic

from imagier.cards import images
from imagier.cards.card_prompt import MAX_SEARCHES, PICTURES_PER_SEARCH, SYSTEM_PROMPT, TEXT_FIELDS, TOOLS
from imagier.settings import EFFORT, MODEL
from imagier.wordtools import bare_word

MAX_TOKENS = 8000  # ceiling for one reply from Claude, its thinking included
MAX_TURNS = 7  # requests to Claude for one card before giving up
MUST_HAVE = ["french", "word", "ipa", "definition_fr", "translation"]  # a card is refused without these


class CardError(Exception):
    """No card could be made. The message is written for the learner."""


def make_card(word, translate_to="English", client=None, search=images.search_images, fetch=images.add_picture_data):
    """Ask Claude for a card. Returns a dict of card fields plus `picture` ({"data", "type"} or None).

    `client`, `search` and `fetch` can be replaced by stand-ins, which is how the tests run offline.
    """
    # TODO(prototype): no progress updates while Claude works, and a failed card is simply tried again
    # the next time the word comes up.
    client = client or anthropic.Anthropic()
    messages = [{"role": "user", "content": f"Word from the learner: {word}\nThe learner's language: {translate_to}"}]
    pictures = {}  # picture id -> candidate (with its bytes), for every picture Claude has been shown
    searches = 0
    for _ in range(MAX_TURNS):
        reply = client.messages.create(
            model=MODEL, max_tokens=MAX_TOKENS, system=SYSTEM_PROMPT, tools=TOOLS, messages=messages,
            output_config={"effort": EFFORT},
        )
        if reply.stop_reason == "max_tokens" or not reply.content:
            raise CardError(f"Claude's answer for “{word}” was cut short. Please try again.")
        # The reply goes back unchanged: Claude needs its own earlier steps to continue.
        messages.append({"role": "assistant", "content": reply.content})
        calls = [block for block in reply.content if block.type == "tool_use"]
        if not calls:
            messages.append({"role": "user", "content": "Please finish by calling save_card, or reject_word."})
            continue
        results = []
        for call in calls:
            if call.name == "reject_word":
                raise CardError(call.input.get("reason") or "That word cannot be made into a card.")
            if call.name == "save_card":
                problem = _card_problem(call.input, pictures)
                if not problem:
                    return _finished_card(call.input, pictures, word)
                results.append(_answer(call, problem, failed=True))
            elif call.name == "search_pictures" and searches < MAX_SEARCHES:
                searches += 1
                results.append(_answer(call, _show_pictures(call.input.get("query", ""), pictures, search, fetch)))
            else:
                results.append(_answer(call, "No searches left. Choose from the pictures you have seen, or save with picture_id \"\"."))
        messages.append({"role": "user", "content": results})
    raise CardError(f"The agent did not finish a card for “{word}”. Please try again.")


def _show_pictures(query, pictures, search, fetch):
    """Run one search and build what Claude sees: an id line, then the picture, for each candidate."""
    found = fetch(search(query, PICTURES_PER_SEARCH))
    if not found:
        return "No pictures came back for that search. Try different words."
    shown = []
    for candidate in found:
        picture_id = f"p{len(pictures) + 1}"
        pictures[picture_id] = candidate
        encoded = base64.standard_b64encode(candidate["data"]).decode("ascii")
        shown.append({"type": "text", "text": f"{picture_id}: {candidate['title']}"})
        shown.append({"type": "image", "source": {"type": "base64", "media_type": candidate["type"], "data": encoded}})
    return shown


def _answer(call, content, failed=False):
    """A tool_result block: our reply to one of Claude's tool calls."""
    return {"type": "tool_result", "tool_use_id": call.id, "content": content, "is_error": failed}


def _card_problem(fields, pictures):
    """What is wrong with a save_card call, as a message Claude can act on; None if it is fine."""
    missing = [name for name in MUST_HAVE if not str(fields.get(name) or "").strip()]
    if missing:
        return f"These fields are empty: {', '.join(missing)}. Call save_card again with every field filled."
    if fields.get("picture_id") and fields["picture_id"] not in pictures:
        return f"There is no picture with id {fields['picture_id']!r}. Use an id you were shown, or \"\"."
    return None


def _finished_card(fields, pictures, asked):
    """Turn Claude's save_card input into the card dict the rest of the app uses."""
    chosen = pictures.get(fields.get("picture_id") or "")
    ordered = ([chosen] if chosen else []) + [p for p in pictures.values() if p is not chosen]
    card = {name: str(fields.get(name) or "").strip() for name in TEXT_FIELDS}
    card["word"] = bare_word(card["word"])
    card["asked"] = bare_word(asked)
    card["homophones"] = [str(item) for item in fields.get("homophones") or []]
    card["picture"] = {"data": chosen["data"], "type": chosen["type"]} if chosen else None
    card["picture_credit"] = chosen["credit"] if chosen else ""
    card["picture_page"] = chosen["page"] if chosen else ""
    # The chosen picture first, then the others Claude saw: "swap picture" walks through this list.
    card["picture_options"] = [{"url": p["url"], "credit": p["credit"], "page": p["page"]} for p in ordered]
    return card


if __name__ == "__main__":
    import sys

    # Needs the ANTHROPIC_API_KEY environment variable and an internet connection.
    card = make_card(sys.argv[1] if len(sys.argv) > 1 else "pomme")
    picture = card.pop("picture")
    for name, value in card.items():
        print(f"{name:20} {value}")
    if picture:
        file_name = "card-demo" + images.EXTENSIONS[picture["type"]]
        open(file_name, "wb").write(picture["data"])
        print(f"picture saved as {file_name}")
