"""Drive the artifact page in headless Chrome with fake_platform.js standing in for Claude's platform."""
import json, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent          # artifact/checks
SRC = HERE.parent                                # the artifact's files
SERVE = Path(tempfile.mkdtemp(prefix="imagier-serve-"))
SHOTS = HERE / "shots"                           # screenshots, not kept in git
FAKE = (HERE / "fake_platform.js").read_text(encoding="utf-8")
PORT = 8457


def tiny_png(size=32, rgb=(232, 163, 61)):
    """A plain square PNG, made with the standard library only."""
    import struct, zlib
    rows = b"".join(b"\x00" + bytes(rgb) * size for _ in range(size))
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))

BASE = f"http://127.0.0.1:{PORT}/index.html"
problems = []

shutil.copytree(SRC, SERVE, dirs_exist_ok=True, ignore=shutil.ignore_patterns("checks"))
(SERVE / "_blob").mkdir()
(SERVE / "_blob" / "asset_1").write_bytes(tiny_png())  # stands in for an uploaded photo
SHOTS.mkdir(exist_ok=True)
server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=SERVE,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)


def new_page(browser, fake=None, width=1100, height=900, seed=None):
    page = browser.new_page(viewport={"width": width, "height": height})
    page.add_init_script(f"window.__fake = {json.dumps(fake or {})};")
    if seed:  # each new page is a fresh browser profile: copy the saved words over
        page.add_init_script(f"localStorage.getItem('fake-db') || localStorage.setItem('fake-db', {json.dumps(seed)});")
    page.add_init_script(FAKE)
    page.on("console", lambda m: problems.append(f"console {m.type}: {m.text}") if m.type == "error" and "_blob" not in m.text else None)
    page.on("pageerror", lambda e: problems.append(f"pageerror: {e}"))
    return page


def log(page):
    return page.evaluate("window.__log")


def colour_of_picture(page, locator):
    """The fill colour of the big circle in a drawing shown by an <img>, read from its blob."""
    src = locator.get_attribute("src")
    svg = page.evaluate("src => fetch(src).then(r => r.text())", src)
    return re.search(r'<circle[^>]*fill="([^"]+)"', svg).group(1)


def answer(page, cards_by_colour, wrong=False):
    title = page.locator("#screen h1").inner_text()
    if title == "Which picture is it?":
        target = log(page)["spoken"][-1]["text"]
        imgs = page.locator(".choices.pictures img.picture")
        words = [cards_by_colour.get(colour_of_picture(page, imgs.nth(i))) for i in range(imgs.count())]
        pick = next(i for i, w in enumerate(words) if (w != target) == wrong)
        page.locator(".choices.pictures .choice").nth(pick).click()
    elif title == "What is this?":
        target = cards_by_colour[colour_of_picture(page, page.locator("#screen > div > img.picture"))]
        options = page.locator(".choices.words .choice")
        texts = [options.nth(i).inner_text().strip() for i in range(options.count())]
        options.nth(next(i for i, t in enumerate(texts) if (t != target) == wrong)).click()
    elif title == "Write the French word":
        target = cards_by_colour[colour_of_picture(page, page.locator("#screen > div > img.picture"))]
        page.locator(".write input").fill("zzz" if wrong else target.upper())
        page.locator(".write button[type=submit]").click()
    else:
        raise AssertionError(f"unexpected screen {title}")
    verdict = page.locator(".feedback .heard").inner_text()
    assert verdict == ("Not yet. It is:" if wrong else "Right."), verdict
    return title


def run_session(page, cards_by_colour, wrong_first=False):
    kinds, first = [], True
    while True:
        page.wait_for_selector("#screen h1")
        if page.locator("#screen h1").inner_text() == "Session finished":
            return kinds
        kinds.append(answer(page, cards_by_colour, wrong=wrong_first and first))
        first = False
        page.click(".feedback button")
        page.wait_for_selector(".feedback button", state="detached")


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)  # your installed Chrome
    page = new_page(browser)
    page.goto(BASE)
    page.wait_for_selector("text=5 new words to meet.")
    assert page.locator("#notice").is_hidden(), page.locator("#notice").inner_text()
    assert "Claude makes the 5 new cards as you go" in page.locator("#screen").inner_text()
    page.screenshot(path=str(SHOTS / "01-today.png"))

    # ---- meet five new words, made by "Claude" two at a time ----
    page.get_by_role("button", name="Start", exact=True).click()
    page.wait_for_selector("text=Preparing new word 1 of 5.")
    page.screenshot(path=str(SHOTS / "02-preparing.png"))
    colours = {}
    for n, word in enumerate(["le chat", "le chien", "la pomme", "l'eau", "manger"], start=1):
        page.wait_for_selector(f"text=New word {n} of 5", timeout=15000)
        img = page.locator(".card img.picture")
        assert img.get_attribute("src").startswith("blob:")
        assert img.evaluate("i => i.complete && i.naturalWidth") == 400
        colours[colour_of_picture(page, img)] = word
        assert log(page)["spoken"][-1] == {"text": word, "language": "fr-FR", "rate": 1}
        page.get_by_role("button", name="Show the word", exact=True).click()
        assert page.locator(".word-line").inner_text() == word
        assert page.locator(".credit").inner_text() == "Drawn by Claude."
        if n == 1:
            page.get_by_role("button", name="Listen slowly", exact=True).first.click()
            assert log(page)["spoken"][-1]["rate"] == 0.7
            page.click(".mic"); page.wait_for_selector("text=Heard “le chat”. That matches.")
            page.evaluate("window.__nextHeard = 'le chant'")
            page.click(".mic"); page.wait_for_selector("text=Heard “le chant”. Listen slowly once more")
            page.evaluate("window.__nextHeard = ''")
            page.click(".mic"); page.wait_for_selector("text=Nothing was heard.")
            page.evaluate("window.__micError = 'not_granted'")
            page.click(".mic"); page.wait_for_selector("text=The microphone is off for this page.")
            page.evaluate("window.__micError = null")
            page.get_by_role("button", name="Show translation", exact=True).click()
            assert page.locator(".translation").inner_text().startswith("the cat")
            page.screenshot(path=str(SHOTS / "03-card.png"), full_page=True)
        page.get_by_role("button", name="Next word", exact=True).click()

    calls = log(page)["sample"]
    kinds = [("card" if "Word from the learner" in c["prompt"] else "check" if c["prompt"].startswith("The image") else "redraw") for c in calls]
    assert kinds.count("card") == 5 and kinds.count("check") == 5 and kinds.count("redraw") == 1, kinds
    assert all(c["options"].get("model") == "claude-sonnet-5-5" for c, k in zip(calls, kinds) if k != "check")
    assert all(c["options"].get("modelTier") == "quick" and c["options"]["images"] == 1 for c, k in zip(calls, kinds) if k == "check")
    assert set(log(page)["checkedTypes"]) == {"image/png"}
    assert "#123456" in colours, "the dog should show the redrawn picture"

    # what was saved: one private document per card, drawings cleaned
    saved = page.evaluate("JSON.parse(localStorage.getItem('fake-db'))")
    assert len(saved) == 5 and all(path.startswith("data/users/u_test1/") for path, _ in saved)
    for _, body in saved:
        svg = body["svg"]
        assert svg.startswith("<svg") and 'xmlns="http://www.w3.org/2000/svg"' in svg and 'width="400"' in svg
        for bad in ["<script", "<text", "onload", "example.com", "<image", "<a "]:
            assert bad not in svg, (bad, svg)
        assert body["box"] == 1 and body["first_seen"] and "id" not in body

    # ---- practise: first answer wrong on purpose ----
    kinds = run_session(page, colours, wrong_first=True)
    assert kinds == ["Which picture is it?"] * 6, kinds
    assert page.locator(".lead").inner_text() == "4 of 5 words right the first time."

    # ---- look up ----
    page.click("#tabs button[data-screen=lookup]")
    page.fill("#lookup-word", "apple"); page.get_by_role("button", name="Make the card", exact=True).click()
    page.wait_for_selector("text=This word is already among your words.")
    page.fill("#lookup-word", "Soleil"); page.get_by_role("button", name="Make the card", exact=True).click()
    page.wait_for_selector("text=Saved. You will meet this word in your next Today session.")
    assert page.locator(".word-line").inner_text() == "le soleil"
    page.screenshot(path=str(SHOTS / "04-lookup.png"), full_page=True)
    page.fill("#lookup-word", "qzx"); page.get_by_role("button", name="Make the card", exact=True).click()
    page.wait_for_selector("text=“qzx” is not a French or English word.")
    page.evaluate("window.__sampleError = 'rate_limited'")
    page.fill("#lookup-word", "pain"); page.get_by_role("button", name="Make the card", exact=True).click()
    page.wait_for_selector("text=You've reached a Claude usage limit for now.")
    page.evaluate("window.__sampleError = null")

    # ---- my words: redraw, own photo, remove ----
    page.click("#tabs button[data-screen=words]")
    page.wait_for_selector(".tile")
    assert page.locator(".tile").count() == 6
    page.screenshot(path=str(SHOTS / "05-words.png"), full_page=True)
    page.locator(".tile", has_text="le soleil").click()
    before = page.locator(".opened img.picture").get_attribute("src")
    page.get_by_role("button", name="Draw a new picture", exact=True).click()
    page.wait_for_function("src => document.querySelector('.opened img.picture')?.getAttribute('src') !== src", arg=before)
    assert colour_of_picture(page, page.locator(".opened img.picture")) == "#123456"
    photo = SERVE / "my-photo.png"
    shutil.copy(SERVE / "_blob" / "asset_1", photo)
    page.locator(".opened input[type=file]").set_input_files(str(photo))
    page.wait_for_selector(".opened .credit:text-is('Your photo.')")
    assert page.locator(".opened img.picture").get_attribute("src") == "/_blob/asset_1"
    assert log(page)["uploaded"] == "image/png"
    page.get_by_role("button", name="Remove this word", exact=True).click()
    page.get_by_role("button", name="Click again to remove it for good", exact=True).click()
    page.wait_for_function("document.querySelectorAll('.tile').length === 5")

    # ---- sounds ----
    page.click("#tabs button[data-screen=sounds]")
    page.wait_for_selector("text=Nasal vowels")
    page.locator(".example-word", has_text="la lune").click()
    assert log(page)["spoken"][-1] == {"text": "la lune", "language": "fr-FR", "rate": 1}
    page.screenshot(path=str(SHOTS / "06-sounds.png"))

    # ---- progress and coach ----
    page.click("#tabs button[data-screen=progress]")
    page.wait_for_selector("text=5 words met, 0 known. 1 day in a row.")
    text = page.locator("#screen").inner_text()
    assert "83% of your answers were right" in text and "2 spoken tries so far" in text and "le chat was heard as “le chant”" in text, text
    page.get_by_role("button", name="Ask the coach what is going wrong", exact=True).click()
    page.wait_for_selector("text=Your u slides towards ou")
    assert 'recognizer wrote "le chant" (1x)' in log(page)["sample"][-1]["prompt"]
    page.screenshot(path=str(SHOTS / "07-progress.png"), full_page=True)

    # ---- the language setting reaches Claude ----
    page.select_option("#language", "Chinese (Simplified)")
    page.click("#tabs button[data-screen=lookup]")
    page.fill("#lookup-word", "maison"); page.get_by_role("button", name="Make the card", exact=True).click()
    page.wait_for_selector("text=Saved. You will meet this word")
    assert "The learner's language: Chinese (Simplified)" in [c for c in log(page)["sample"] if "Word from the learner: maison" in c["prompt"]][0]["prompt"]

    # ---- reload: everything is still there, and today is done ----
    page.goto(BASE + "#today"); page.reload()
    page.wait_for_selector("text=Done for today")
    assert page.locator("#language").input_value() == "Chinese (Simplified)"
    page.click("#tabs button[data-screen=words]")
    page.wait_for_function("document.querySelectorAll('.tile').length === 6")

    # ---- reviews on a later day: make words due at higher boxes ----
    page.evaluate("""() => {
      const day = new Date(); const pad = n => String(n).padStart(2, '0');
      const today = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
      const docs = JSON.parse(localStorage.getItem('fake-db'));
      for (const [path, body] of docs) if (body.box >= 1) { body.due = today; body.box = ['le chat', 'le chien', 'la pomme'].includes(body.french) ? 2 : 3; }
      localStorage.setItem('fake-db', JSON.stringify(docs));
    }""")
    page.reload(); page.goto(BASE + "#today")
    page.wait_for_selector("text=5 words to review.")
    page.get_by_role("button", name="Start", exact=True).click()
    shots = set()
    kinds = []
    while True:
        page.wait_for_selector("#screen h1")
        title = page.locator("#screen h1").inner_text()
        if title == "Session finished":
            break
        if title not in shots:
            shots.add(title); page.screenshot(path=str(SHOTS / f"08-{title.split()[0].lower()}.png"))
        kinds.append(answer(page, colours))
        page.click(".feedback button"); page.wait_for_selector(".feedback button", state="detached")
    assert sorted(kinds) == ["What is this?"] * 3 + ["Write the French word"] * 2, kinds

    # ---- dark theme and phone ----
    page.click("#tabs button[data-screen=words]"); page.wait_for_selector(".tile")
    page.evaluate("document.documentElement.dataset.theme = 'dark'")
    page.locator(".tile").first.click(); page.wait_for_selector(".opened .word-line")
    page.screenshot(path=str(SHOTS / "09-dark-words.png"), full_page=True)
    phone = new_page(browser, width=390, height=820, seed=page.evaluate("localStorage.getItem('fake-db')"))
    phone.goto(BASE + "#words"); phone.wait_for_selector(".tile")
    phone.locator(".tile").first.click(); phone.wait_for_selector(".opened .word-line")
    phone.screenshot(path=str(SHOTS / "10-phone.png"), full_page=True)
    wide = phone.evaluate("document.documentElement.scrollWidth > window.innerWidth")
    assert not wide, "page is wider than a phone screen"

    # ---- a write that fails is reported ----
    page.evaluate("window.__failNextWrite = true")
    page.click("#tabs button[data-screen=lookup]")
    page.fill("#lookup-word", "pain"); page.get_by_role("button", name="Make the card", exact=True).click()
    page.wait_for_selector("text=Your storage in this artifact is full")
    page.wait_for_selector("#notice:has-text('database is full')")

    # ---- no Claude: demo mode; no database: not saved ----
    demo = new_page(browser, fake={"sample": False, "db": False, "tts": False, "dictation": False, "assets": False})
    demo.goto(BASE)
    demo.wait_for_selector("text=5 new words to meet.")
    demo.wait_for_selector("#notice:has-text('demo mode')")
    notice = demo.locator("#notice").inner_text()
    assert "demo mode" in notice and "aren't being saved" in notice, notice
    assert "the new words come from the ready-made set" in demo.locator("#screen").inner_text()
    demo.get_by_role("button", name="Start", exact=True).click()
    demo.wait_for_selector("text=New word 1 of 5")
    assert demo.locator(".card .picture.emoji").inner_text() == "🐱"
    demo.get_by_role("button", name="Show the word", exact=True).click()
    assert demo.locator(".mic").count() == 0 and "“Say it” listens in Claude in Chrome" in demo.locator(".card").inner_text()
    demo.screenshot(path=str(SHOTS / "11-demo.png"), full_page=True)
    demo.goto(BASE + "#lookup"); demo.wait_for_selector("#lookup-word")
    demo.fill("#lookup-word", "ordinateur"); demo.get_by_role("button", name="Make the card", exact=True).click()
    demo.wait_for_selector("text=Without Claude, only these demo words work")

    # ---- Claude turned off for the page: falls back to demo cards ----
    off = new_page(browser)
    off.evaluate("localStorage.clear()") if False else None
    off.goto(BASE + "#lookup"); off.wait_for_selector("#lookup-word")
    off.evaluate("localStorage.removeItem('fake-db'); window.__sampleError = 'not_granted'")
    off.fill("#lookup-word", "chien"); off.get_by_role("button", name="Make the card", exact=True).click()
    off.wait_for_selector("text=Claude isn't allowed for this page")
    off.evaluate("window.__sampleError = null")
    off.fill("#lookup-word", "chien"); off.get_by_role("button", name="Make the card", exact=True).click()
    off.wait_for_selector(".card .picture.emoji")
    browser.close()

server.terminate()
shutil.rmtree(SERVE, ignore_errors=True)
real = [x for x in problems if "Failed to load resource" not in x]
print("problems:", real or "none")
print("ARTIFACT CHECK PASSED" if not real else "FAILED")
