"""Tests for server.py through Flask's test client: demo mode, and the full path with a stand-in Claude."""

import contextlib
import io
import json
import os
import sys
import tempfile
import urllib.error
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import fake_claude
from imagier import server
from imagier.cards import images
from test_agent import APPLE, COMMONS_ANSWER, JPEG

TODAY = date.today().isoformat()
TOMORROW = (date.today() + timedelta(days=1)).isoformat()


def _fresh_app(folder):
    """Point the server at an empty data folder and return a test client."""
    server.app.logger.disabled = True  # the failures provoked below would otherwise print tracebacks
    server.MY_DATA = Path(folder)
    server.DB_FILE = Path(folder) / "words.db"
    server.PICTURES = Path(folder) / "pictures"
    return server.app.test_client()


def test_demo_mode_from_first_visit_to_progress():
    os.environ.pop("ANTHROPIC_API_KEY", None)
    with tempfile.TemporaryDirectory() as folder:
        app = _fresh_app(folder)
        assert app.get("/api/status").json["demo"] is True
        today = app.get("/api/today").json
        assert today["new"] == [] and today["review"] == [] and today["streak"] == 0
        assert today["to_prepare"] == ["le chat", "le chien", "la pomme", "l'eau", "manger"]

        chat = app.post("/api/cards", json={"word": "le chat"}).json
        assert chat["french"] == "le chat" and chat["box"] == 0 and chat["picture_file"] is None
        assert app.post("/api/cards", json={"word": "Chat"}).json["id"] == chat["id"]  # found, not made twice
        assert app.post("/api/cards", json={"word": " "}).status_code == 400
        refused = app.post("/api/cards", json={"word": "ordinateur"})
        assert refused.status_code == 422 and "Demo mode only knows" in refused.json["error"]

        today = app.get("/api/today").json
        assert [card["word"] for card in today["new"]] == ["chat"] and len(today["to_prepare"]) == 4

        met = app.post(f"/api/cards/{chat['id']}/met").json
        assert (met["box"], met["due"], met["first_seen"]) == (1, TODAY, TODAY)
        today = app.get("/api/today").json
        assert [card["word"] for card in today["review"]] == ["chat"]
        assert len(today["to_prepare"]) == 4  # one of today's five new words is already met
        assert len(app.get("/api/today?more=3").json["to_prepare"]) == 7

        wrong = app.post("/api/review", json={"card_id": chat["id"], "correct": False}).json
        assert (wrong["box"], wrong["due"]) == (1, TOMORROW)
        right = app.post("/api/review", json={"card_id": chat["id"], "correct": True}).json
        assert (right["box"], right["due"]) == (2, TOMORROW)
        assert app.get("/api/today").json["streak"] == 1

        assert app.post("/api/attempts", json={"card_id": chat["id"], "heard": ["Le chat."]}).json == {"ok": True, "heard": "Le chat."}
        assert app.post("/api/attempts", json={"card_id": chat["id"], "heard": ["le chant", "le champ"]}).json == {"ok": False, "heard": "le chant"}
        assert app.post("/api/attempts", json={"card_id": chat["id"], "heard": []}).json == {"ok": False, "heard": ""}

        report = app.get("/api/progress").json
        assert report["words_met"] == 1 and report["levels"]["learning"] == 1 and report["accuracy"] == 0.5
        assert report["spoken"] == 2 and report["sounds"] == []
        assert report["misses"] == [{"french": "le chat", "ipa": "lə ʃa", "heard": "le chant", "times": 1}]
        assert report["hardest"] == [{"id": chat["id"], "french": "le chat", "misses": 1}]
        assert "demo mode" in app.post("/api/coach").json["note"]

        assert app.get("/api/cards").json[0]["level"] == "learning"
        assert len(app.get("/api/sounds").json) == 23
        assert app.get("/").status_code == 200 and b"Imagier" in app.get("/").data
        assert app.delete(f"/api/cards/{chat['id']}").json == {"deleted": chat["id"]}
        assert app.get("/api/cards").json == [] and app.get("/api/progress").json["spoken"] == 0


def _internet(url):
    """Stand-in for images.download: Commons answers, Openverse is rationing, pictures are tiny JPEGs."""
    if "commons.wikimedia.org" in url:
        return json.dumps(COMMONS_ANSWER).encode()
    if "openverse" in url:
        raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
    return JPEG + url.encode()


def test_with_a_key_claude_makes_the_card_and_the_picture_is_saved():
    replies = [
        [fake_claude.tool_call("s1", "search_pictures", {"query": "red apple fruit"})],
        [fake_claude.tool_call("c1", "save_card", {**APPLE, "picture_id": "p1"})],
        [fake_claude.text("Your u slides towards ou.")],  # the coach
        [fake_claude.tool_call("r1", "reject_word", {"reason": "“qzx” is not a word I know."})],
        fake_claude.BAD_KEY,
    ]
    base_url, requests, stop = fake_claude.start(replies)
    os.environ.update(ANTHROPIC_API_KEY="test-key", ANTHROPIC_BASE_URL=base_url)
    real_download, images.download = images.download, _internet
    try:
        # redirect_stdout hides the expected "Picture search skipped" lines from the rationed Openverse
        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stdout(io.StringIO()):
            app = _fresh_app(folder)
            assert app.get("/api/status").json["demo"] is False

            card = app.post("/api/cards", json={"word": "apple"}).json
            assert card["french"] == "la pomme" and card["word"] == "pomme" and card["asked"] == "apple"
            assert card["picture_credit"] == "Abc & Co, CC BY-SA 3.0, via Wikimedia Commons"
            assert card["picture_page"] == "https://commons.wikimedia.org/wiki/File:Red_Apple.jpg"
            first_file = card["picture_file"]
            served = app.get(f"/pictures/{first_file}")
            assert served.data.startswith(JPEG) and served.data.endswith(b"500px-Red_Apple.jpg")
            assert served.mimetype == "image/jpeg" and len(card["picture_options"]) == 2
            assert len(requests) == 2

            assert app.post("/api/cards", json={"word": "la pomme"}).json["id"] == card["id"]
            assert len(requests) == 2  # a known word costs no call to Claude

            swapped = app.post(f"/api/cards/{card['id']}/picture").json
            assert swapped["picture_file"] != first_file and not (server.PICTURES / first_file).exists()
            assert app.get(f"/pictures/{swapped['picture_file']}").data.endswith(b"500px-Apple_tree.jpg")
            assert swapped["picture_credit"] == "unknown author, Public domain, via Wikimedia Commons"
            assert swapped["picture_options"][0]["url"].endswith("500px-Apple_tree.jpg")

            app.post("/api/attempts", json={"card_id": card["id"], "heard": ["la paume de terre"]})
            assert app.post("/api/coach").json == {"note": "Your u slides towards ou."}
            assert 'recognizer wrote "la paume de terre" (1x)' in requests[2]["messages"][0]["content"]

            rejected = app.post("/api/cards", json={"word": "qzx"})
            assert rejected.status_code == 422 and rejected.json == {"error": "“qzx” is not a word I know."}
            bad_key = app.post("/api/cards", json={"word": "poire"})
            assert bad_key.status_code == 502 and "did not accept the API key" in bad_key.json["error"]
            assert len(app.get("/api/cards").json) == 1
    finally:
        images.download = real_download
        os.environ.pop("ANTHROPIC_API_KEY", None)
        os.environ.pop("ANTHROPIC_BASE_URL", None)
        stop()


if __name__ == "__main__":
    from run_all import run_module
    run_module(sys.modules[__name__])


def test_online_the_app_asks_for_its_password():
    import base64
    with tempfile.TemporaryDirectory() as folder:
        app = _fresh_app(folder)
        assert app.get("/api/status").status_code == 200, "no password on your own computer"
        server.APP_PASSWORD = "correct horse"
        try:
            asked = app.get("/")
            assert asked.status_code == 401 and asked.headers["WWW-Authenticate"].startswith("Basic")
            basic = lambda password: {"Authorization": "Basic " + base64.b64encode(f"me:{password}".encode()).decode()}
            assert app.get("/api/status", headers=basic("wrong")).status_code == 401
            assert app.get("/api/status", headers=basic("correct horse")).status_code == 200
        finally:
            server.APP_PASSWORD = ""
