"""Tests for the internet-facing modules, run offline: images, card_agent, coach, demo_cards.

Image searches use saved sample answers in the libraries' real formats; Claude is
played by tests/fake_claude.py through the real `anthropic` client.
"""

import base64
import contextlib
import io
import sys
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import anthropic

import fake_claude
from imagier.cards import card_agent, demo_cards, images
from imagier.learning import coach

JPEG = b"\xff\xd8\xff\xe0" + b"fake jpeg bytes"
PNG = b"\x89PNG\r\n\x1a\n" + b"fake png bytes"

COMMONS_ANSWER = {
    "batchcomplete": True,
    "query": {"pages": [
        {"pageid": 22, "ns": 6, "title": "File:Apple tree.jpg", "index": 2, "imagerepository": "local",
         "imageinfo": [{"thumburl": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/Apple_tree.jpg/500px-Apple_tree.jpg",
                        "thumbwidth": 500, "thumbheight": 375,
                        "url": "https://upload.wikimedia.org/wikipedia/commons/b/bb/Apple_tree.jpg",
                        "descriptionurl": "https://commons.wikimedia.org/wiki/File:Apple_tree.jpg",
                        "extmetadata": {"LicenseShortName": {"value": "Public domain", "source": "commons-desc-page"}}}]},
        {"pageid": 11, "ns": 6, "title": "File:Red Apple.jpg", "index": 1, "imagerepository": "local",
         "imageinfo": [{"thumburl": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Red_Apple.jpg/500px-Red_Apple.jpg",
                        "thumbwidth": 500, "thumbheight": 500,
                        "url": "https://upload.wikimedia.org/wikipedia/commons/a/aa/Red_Apple.jpg",
                        "descriptionurl": "https://commons.wikimedia.org/wiki/File:Red_Apple.jpg",
                        "extmetadata": {"Artist": {"value": '<a href="//commons.wikimedia.org/wiki/User:Abc">Abc &amp; Co</a>'},
                                        "LicenseShortName": {"value": "CC BY-SA 3.0"}}}]},
        {"pageid": 33, "ns": 6, "title": "File:No thumbnail.pdf", "index": 3, "imageinfo": [{}]},
    ]},
}

OPENVERSE_ANSWER = {
    "result_count": 2, "page_count": 1, "page_size": 6, "page": 1,
    "results": [
        {"id": "a1b2", "title": "Apple on a table", "foreign_landing_url": "https://www.flickr.com/photos/x/1",
         "url": "https://live.staticflickr.com/1.jpg", "creator": "Jo Photo", "license": "by", "license_version": "2.0",
         "thumbnail": "https://api.openverse.org/v1/images/a1b2/thumb/", "mature": False},
        {"id": "c3d4", "title": "Old engraving", "foreign_landing_url": "https://example.org/2",
         "url": "https://example.org/2.jpg", "creator": None, "license": "cc0", "license_version": "1.0",
         "thumbnail": "https://api.openverse.org/v1/images/c3d4/thumb/", "mature": False},
    ],
}


def _too_many_requests(url):
    return urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)


def _patched_download(monkey):
    """Swap images.download for `monkey` and return a function that puts the original back."""
    original = images.download
    images.download = monkey
    return lambda: setattr(images, "download", original)


def test_commons_answer_is_parsed_in_rank_order_with_credit():
    found = images._parse_commons(COMMONS_ANSWER)
    assert [c["title"] for c in found] == ["Red Apple", "Apple tree"]
    assert found[0]["url"].endswith("500px-Red_Apple.jpg")
    assert found[0]["page"] == "https://commons.wikimedia.org/wiki/File:Red_Apple.jpg"
    assert found[0]["credit"] == "Abc & Co, CC BY-SA 3.0, via Wikimedia Commons"
    assert found[1]["credit"] == "unknown author, Public domain, via Wikimedia Commons"
    assert images._parse_commons({"batchcomplete": True}) == []  # no hits: there is no "query" key at all


def test_openverse_answer_is_parsed_with_credit():
    found = images._parse_openverse(OPENVERSE_ANSWER)
    assert found[0] == {"title": "Apple on a table", "url": "https://api.openverse.org/v1/images/a1b2/thumb/",
                        "page": "https://www.flickr.com/photos/x/1", "credit": "Jo Photo, CC BY 2.0, via Openverse"}
    assert found[1]["credit"] == "unknown author, CC0 1.0, via Openverse"


def test_search_urls_ask_for_what_we_need():
    commons = images._commons_url("red apple fruit", 6)
    assert commons.startswith("https://commons.wikimedia.org/w/api.php?")
    for part in ["generator=search", "gsrnamespace=6", "gsrsearch=red+apple+fruit+filetype%3Abitmap", "gsrlimit=6",
                 "prop=imageinfo", "iiprop=url%7Cextmetadata", "iiurlwidth=500", "formatversion=2", "format=json"]:
        assert part in commons, part
    assert images._openverse_url("red apple", 6) == "https://api.openverse.org/v1/images/?q=red+apple&page_size=6"
    assert "your-email@example.com" in images.USER_AGENT or "@" in images.USER_AGENT


def test_search_mixes_both_libraries_and_survives_openverse_rationing():
    import json

    def both_answer(url):
        return json.dumps(COMMONS_ANSWER if "wikimedia" in url else OPENVERSE_ANSWER).encode()

    def openverse_rations(url):
        if "openverse" in url:
            raise _too_many_requests(url)
        return json.dumps(COMMONS_ANSWER).encode()

    restore = _patched_download(both_answer)
    try:
        assert [c["title"] for c in images.search_images("apple", 3)] == ["Red Apple", "Apple on a table", "Apple tree"]
        with contextlib.redirect_stdout(io.StringIO()) as printed:  # a skipped library is reported, not raised
            images.download = openverse_rations
            assert [c["title"] for c in images.search_images("apple", 3)] == ["Red Apple", "Apple tree"]
            images.download = lambda url: (_ for _ in ()).throw(urllib.error.URLError("no internet"))
            assert images.search_images("apple") == []
        assert printed.getvalue().count("Picture search skipped") == 3
    finally:
        restore()


def test_add_picture_data_keeps_only_real_pictures():
    def fake_download(url):
        if "broken" in url:
            raise urllib.error.URLError("gone")
        return {"a": JPEG, "b": b"<html>not a picture</html>", "c": PNG}[url[-1]]

    restore = _patched_download(fake_download)
    try:
        candidates = [{"title": t, "url": f"https://x/{t}"} for t in ["a", "b", "c"]] + [{"title": "d", "url": "https://x/broken"}]
        ready = images.add_picture_data(candidates)
    finally:
        restore()
    assert [(c["title"], c["type"]) for c in ready] == [("a", "image/jpeg"), ("c", "image/png")]
    assert ready[0]["data"] == JPEG


def test_image_type_and_https_only():
    assert images.image_type(b"RIFF\x00\x00\x00\x00WEBPVP8 ") == "image/webp"
    assert images.image_type(b"GIF89a...") == "image/gif"
    assert images.image_type(b"%PDF-1.4") is None
    for bad in ["file:///etc/passwd", "http://example.org/a.jpg"]:
        try:
            images.download(bad)
            raise AssertionError("expected a refusal")
        except ValueError:
            pass


# ---- card_agent ---------------------------------------------------------------------------

CANDIDATES = [
    {"title": "Red Apple", "url": "https://x/1", "page": "https://page/1", "credit": "A, CC BY, via Wikimedia Commons"},
    {"title": "Apple tree", "url": "https://x/2", "page": "https://page/2", "credit": "B, CC0, via Openverse"},
]
APPLE = {
    "french": "la pomme", "word": "Pomme", "kind": "noun", "gender": "f", "ipa": "la pɔm",
    "say_it": "lah pom. The final e is silent.", "definition_fr": "Un fruit rond, rouge ou vert.",
    "example_fr": "Je mange une pomme.", "translation": "the apple", "example_translation": "I am eating an apple.",
    "homophones": ["pommes", "paume"], "emoji": "🍎", "picture_id": "p2",
}


def _fake_search(query, limit):
    return [dict(candidate) for candidate in CANDIDATES]


def _fake_fetch(candidates):
    return [{**c, "data": JPEG + c["title"].encode(), "type": "image/jpeg"} for c in candidates]


def _run_agent(replies, word="apple"):
    base_url, requests, stop = fake_claude.start(replies)
    client = anthropic.Anthropic(api_key="test-key", base_url=base_url, max_retries=0)
    try:
        return card_agent.make_card(word, "English", client=client, search=_fake_search, fetch=_fake_fetch), requests
    finally:
        stop()


def test_agent_searches_looks_and_saves_a_card():
    replies = [
        [fake_claude.thinking("sig-1"), fake_claude.text("Looking for a picture."),
         fake_claude.tool_call("call_1", "search_pictures", {"query": "red apple fruit"})],
        [fake_claude.tool_call("call_2", "save_card", {**APPLE, "picture_id": "p9"})],  # an id that was never shown
        [fake_claude.tool_call("call_3", "save_card", APPLE)],
    ]
    card, requests = _run_agent(replies)

    assert card["french"] == "la pomme" and card["word"] == "pomme" and card["asked"] == "apple"
    assert card["homophones"] == ["pommes", "paume"] and card["emoji"] == "🍎"
    assert card["picture"] == {"data": JPEG + b"Apple tree", "type": "image/jpeg"}
    assert card["picture_credit"] == "B, CC0, via Openverse" and card["picture_page"] == "https://page/2"
    assert [option["url"] for option in card["picture_options"]] == ["https://x/2", "https://x/1"]
    assert "picture_id" not in card

    first, second, third = requests
    assert first["model"] == "claude-sonnet-5-5" and first["max_tokens"] == card_agent.MAX_TOKENS
    assert first["output_config"] == {"effort": "medium"}
    assert "tool_choice" not in first and "thinking" not in first  # Sonnet 5.5 rejects forced tools and "disabled"
    assert [tool["name"] for tool in first["tools"]] == ["search_pictures", "save_card", "reject_word"]
    assert first["system"].startswith("You make picture flashcards")
    assert first["messages"] == [{"role": "user", "content": "Word from the learner: apple\nThe learner's language: English"}]

    # Second request: Claude's reply is echoed unchanged (thinking signature included), then our tool result.
    echoed = second["messages"][1]
    assert echoed["role"] == "assistant"
    assert [block["type"] for block in echoed["content"]] == ["thinking", "text", "tool_use"]
    assert echoed["content"][0]["signature"] == "sig-1"
    assert echoed["content"][2]["id"] == "call_1" and echoed["content"][2]["input"] == {"query": "red apple fruit"}
    result = second["messages"][2]["content"][0]
    assert second["messages"][2]["role"] == "user" and result["type"] == "tool_result" and result["tool_use_id"] == "call_1"
    assert [block["type"] for block in result["content"]] == ["text", "image", "text", "image"]
    assert result["content"][0]["text"] == "p1: Red Apple" and result["content"][2]["text"] == "p2: Apple tree"
    source = result["content"][3]["source"]
    assert source["type"] == "base64" and source["media_type"] == "image/jpeg"
    assert base64.standard_b64decode(source["data"]) == JPEG + b"Apple tree"

    # Third request: the bad picture id came back to Claude as an error it could fix.
    complaint = third["messages"][4]["content"][0]
    assert complaint["type"] == "tool_result" and complaint["tool_use_id"] == "call_2" and complaint["is_error"] is True
    assert "p9" in complaint["content"]


def test_agent_can_save_without_a_picture_and_reports_rejections():
    card, _ = _run_agent([[fake_claude.tool_call("c1", "save_card", {**APPLE, "picture_id": ""})]])
    assert card["picture"] is None and card["picture_options"] == [] and card["picture_credit"] == ""
    try:
        _run_agent([[fake_claude.tool_call("c1", "reject_word", {"reason": "“qzx” is not a word."})]], word="qzx")
        raise AssertionError("expected CardError")
    except card_agent.CardError as error:
        assert str(error) == "“qzx” is not a word."


def test_agent_nudges_when_claude_forgets_the_tools_and_stops_extra_searches():
    search = fake_claude.tool_call
    replies = [
        [fake_claude.text("Here is your card: la pomme...")],  # no tool call: gets a nudge
        [search("s1", "search_pictures", {"query": "a"})],
        [search("s2", "search_pictures", {"query": "b"})],
        [search("s3", "search_pictures", {"query": "c"})],
        [search("s4", "search_pictures", {"query": "d"})],  # one too many
        [fake_claude.tool_call("c1", "save_card", {**APPLE, "picture_id": "p6"})],
    ]
    card, requests = _run_agent(replies)
    assert requests[1]["messages"][2] == {"role": "user", "content": "Please finish by calling save_card, or reject_word."}
    refusal = requests[5]["messages"][-1]["content"][0]
    assert refusal["tool_use_id"] == "s4" and refusal["content"].startswith("No searches left")
    assert card["picture"]["data"] == JPEG + b"Apple tree"  # p6 is the second picture of the third search


def test_agent_gives_up_after_too_many_turns_and_checks_required_fields():
    try:
        _run_agent([[fake_claude.text("hmm")]] * card_agent.MAX_TURNS)
        raise AssertionError("expected CardError")
    except card_agent.CardError as error:
        assert "did not finish" in str(error)
    for cut_short in ({"content": [fake_claude.text("Let me think")], "stop_reason": "max_tokens"},
                      {"content": [], "stop_reason": "end_turn"}):
        try:
            _run_agent([cut_short])
            raise AssertionError("expected CardError")
        except card_agent.CardError as error:
            assert "cut short" in str(error)
    assert "ipa" in card_agent._card_problem({**APPLE, "ipa": " "}, {"p2": {}})
    assert card_agent._card_problem(APPLE, {"p2": {}}) is None


def test_coach_sends_the_evidence_and_returns_the_note():
    base_url, requests, stop = fake_claude.start([[fake_claude.thinking("s"), fake_claude.text("  Your u slides to ou.  ")]])
    client = anthropic.Anthropic(api_key="test-key", base_url=base_url, max_retries=0)
    try:
        note = coach.explain_mistakes(
            [{"french": "la rue", "ipa": "la ʁy", "heard": "la roue", "times": 3}],
            [{"name": "u (as in tu)", "tries": 5, "ok": 1}], "English", client=client)
    finally:
        stop()
    assert note == "Your u slides to ou."
    sent = requests[0]["messages"][0]["content"]
    assert '- aimed at "la rue" /la ʁy/, recognizer wrote "la roue" (3x)' in sent
    assert "- u (as in tu): 1 of 5" in sent and "The learner's language: English" in sent
    assert "tools" not in requests[0] and requests[0]["output_config"] == {"effort": "medium"}
    base_url, _, stop = fake_claude.start([[fake_claude.thinking("only thinking, no text")]])
    try:
        silent = coach.explain_mistakes([], [], client=anthropic.Anthropic(api_key="k", base_url=base_url, max_retries=0))
    finally:
        stop()
    assert silent.startswith("The coach had nothing to say")


def test_demo_cards_cover_the_first_ten_starter_words():
    from imagier.learning import starter_words

    for word in starter_words.load_words()[:10]:
        card = demo_cards.make_card(word)
        assert card["french"] == word and card["ipa"] and card["emoji"] and card["picture"] is None
    try:
        demo_cards.make_card("ordinateur")
        raise AssertionError("expected ValueError")
    except ValueError as error:
        assert "Demo mode" in str(error)


if __name__ == "__main__":
    from run_all import run_module
    run_module(sys.modules[__name__])
