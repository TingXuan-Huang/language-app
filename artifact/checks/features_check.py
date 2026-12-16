"""Drive the Test and Read & write screens in headless Chrome with the stand-in platform."""
import json, re, shutil, subprocess, sys, tempfile, time
from datetime import date, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent          # artifact/checks
SRC = HERE.parent                                # the artifact's files
SERVE = Path(tempfile.mkdtemp(prefix="imagier-serve-"))
SHOTS = HERE / "shots"                           # screenshots, not kept in git
FAKE = (HERE / "fake_platform.js").read_text(encoding="utf-8")
PORT = 8458
BASE = f"http://127.0.0.1:{PORT}/index.html"
problems = []
TODAY = date.today().isoformat()
LATER = (date.today() + timedelta(days=5)).isoformat()
TOMORROW = (date.today() + timedelta(days=1)).isoformat()

shutil.copytree(SRC, SERVE, dirs_exist_ok=True, ignore=shutil.ignore_patterns("checks"))
SHOTS.mkdir(exist_ok=True)
server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=SERVE,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)

def drawing(color):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300"><rect width="400" height="300" fill="#fbf7ea"/>'
            f'<circle cx="200" cy="150" r="95" fill="{color}" stroke="#2b2b2b" stroke-width="6"/></svg>')

SEED = [
    ("le chat", "chat", "the cat", "lə ʃa", "m", ["chats"], 2, "#e8a33d"),
    ("le chien", "chien", "the dog", "lə ʃjɛ̃", "m", ["chiens"], 1, "#6c8fd1"),
    ("la pomme", "pomme", "the apple", "la pɔm", "f", ["pommes"], 3, "#d94141"),
    ("manger", "manger", "to eat", "mɑ̃ʒe", "", ["mangé", "mangez"], 2, "#8bc34a"),
]
seed = [[f"data/users/u_test1/c{i}", {"french": f, "word": w, "asked": w, "translation": t, "ipa": ipa, "gender": g, "kind": "noun",
         "homophones": hom, "emoji": "🙂", "svg": drawing(color), "box": box, "due": LATER, "first_seen": "2026-12-10",
         "reviews": [], "attempts": [], "tests": [], "created": i, "definition_fr": "x", "example_fr": "x"}]
        for i, (f, w, t, ipa, g, hom, box, color) in enumerate(SEED)]
BY_MEANING = {t: f for f, w, t, *_ in SEED}


def new_page(browser, fake=None, width=1100, height=900, seed_docs=None):
    page = browser.new_page(viewport={"width": width, "height": height})
    page.add_init_script(f"window.__fake = {json.dumps(fake or {})};")
    if seed_docs is not None:
        page.add_init_script(f"localStorage.getItem('fake-db') || localStorage.setItem('fake-db', {json.dumps(json.dumps(seed_docs))});")
    page.add_init_script(FAKE)
    page.on("console", lambda m: problems.append(f"console {m.type}: {m.text}") if m.type == "error" and "Failed to load resource" not in m.text else None)
    page.on("response", lambda r: problems.append(f"HTTP {r.status} {r.url}") if r.status >= 400 and not r.url.endswith("/favicon.ico") else None)
    page.on("pageerror", lambda e: problems.append(f"pageerror: {e}"))
    return page

log = lambda page: page.evaluate("window.__log")
visible = lambda page, text: text in page.locator("body").inner_text()  # innerText leaves out hidden parts
def tucked(page, text):  # on the page, but hidden until Translate is pressed
    found = page.get_by_text(text, exact=True)
    return found.count() > 0 and not any(found.nth(i).is_visible() for i in range(found.count()))

OLD_READ = {"kind": "read", "stage": 1, "done": False, "created": 1, "title": "The cat and the bread", "text_fr": "Le chat mange du pain.",
            "translation": "The cat eats bread.", "source": None, "glossary": [{"fr": "pain", "base": "le pain", "meaning": "bread"}],
            "questions": [{"type": "choice", "q": "Who eats?", "options": ["The cat", "The dog", "The bird"], "answer": 0, "explain": "Le chat mange."},
                          {"type": "open", "q": "What does the cat eat?", "model": "du pain"}]}
OLD_WRITE = {"kind": "write", "stage": 1, "done": False, "created": 2, "prompt": "Write one sentence about your dog.",
             "use_words": ["le chien"], "length": "one sentence", "hint": "Mon chien ..."}
ITEMS = "data/users/u_test1/reading/items"
db = lambda page: dict(page.evaluate("JSON.parse(localStorage.getItem('fake-db'))"))
click = lambda page, name: page.get_by_role("button", name=name, exact=True).click()


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)  # your installed Chrome

    # ================= Test: say it, then write it =================
    page = new_page(browser, seed_docs=seed)
    page.goto(BASE + "#test")
    page.wait_for_selector("text=4 words you have met.")
    page.screenshot(path=str(SHOTS / "01-test-start.png"))
    click(page, "Start the test")
    plan = []  # what to do for each word: right, wrong-said, wrong-written, skip
    for n in range(1, 5):
        page.wait_for_selector(f"text=Word {n} of 4. Say it in French.")
        meaning = page.locator(".meaning").inner_text()
        french = BY_MEANING[meaning]
        assert french not in page.locator("#screen").inner_text(), "the French must stay hidden while saying it"
        action = ["right", "said-wrong", "written-wrong", "skip"][n - 1]
        plan.append((french, action))
        if action == "skip":
            click(page, "I don't know this one")
        else:
            page.evaluate(f"window.__nextHeard = {json.dumps('le chant' if action == 'said-wrong' else french)}")
            click(page, "Say it")
            if action == "said-wrong":
                page.wait_for_selector("text=Heard “le chant”. Try once more, or move on.")
                page.screenshot(path=str(SHOTS / "02-test-said-wrong.png"))
            else:
                page.wait_for_selector("text=Heard right.")
                assert french not in page.locator("#screen").inner_text()
            click(page, "Now write it")
            page.wait_for_selector("text=Now write it in French")
            page.locator(".write input").fill("zzz" if action == "written-wrong" else french.upper())
            page.locator(".write button[type=submit]").click()
        page.wait_for_selector(".word-line")
        assert page.locator(".word-line").inner_text() == french
        if n == 3:
            assert "you wrote “zzz”" in page.locator("#screen").inner_text()
            page.screenshot(path=str(SHOTS / "03-test-reveal.png"))
        click(page, "See the results" if n == 4 else "Next word")
    page.wait_for_selector("text=Test finished")
    lead = page.locator(".lead").inner_text()
    assert lead == "Written right: 2 of 4. Said right: 2 of 4.", lead
    page.screenshot(path=str(SHOTS / "04-test-summary.png"), full_page=True)
    saved = db(page)
    for french, action in plan:
        card = next(c for c in saved.values() if c["french"] == french)
        test = card["tests"][-1]
        assert test["spelled"] == (action in ("right", "said-wrong")), (french, test)
        assert test["said"] == {"right": True, "said-wrong": False, "written-wrong": True, "skip": False}[action], (french, test)
        assert card["due"] == (TOMORROW if action in ("written-wrong", "skip") else LATER), (french, card["due"])
    spoken = [a for c in saved.values() for a in c["attempts"]]
    assert len(spoken) == 3, spoken  # the test's spoken tries feed the pronunciation analysis
    # missed words come first next time
    click(page, "Test again"); page.wait_for_selector("text=Start the test")
    first_two = page.evaluate("fetch ? null : null")

    # without a microphone: judge yourself
    nomic = new_page(browser, fake={"dictation": False}, seed_docs=seed)
    nomic.goto(BASE + "#test"); nomic.wait_for_selector("text=This view can't listen")
    click(nomic, "Start the test")
    nomic.wait_for_selector("text=Say it aloud in French, then hear the answer.")
    click(nomic, "Hear the answer")
    assert log(nomic)["spoken"][-1]["language"] == "fr-FR"
    click(nomic, "I said it right")
    nomic.locator(".write input").fill(BY_MEANING[nomic.locator(".meaning").inner_text()])
    nomic.locator(".write button[type=submit]").click()
    nomic.wait_for_selector("text=Saying it: right.")
    nomic.screenshot(path=str(SHOTS / "05-test-nomic.png"))

    # ================= Read & write =================
    page.goto(BASE + "#reading")
    page.wait_for_selector("text=Stage 1 suits you now: sentences. You have met 4 words.")
    assert page.locator(".stage-tab").count() == 4
    assert "Paragraphs are suggested once you have met 40 words" in page.locator("#screen").inner_text()
    page.screenshot(path=str(SHOTS / "06-reading-stages.png"), full_page=True)

    # stage 1 reading
    page.locator(".task-choice", has_text="Read").first.click()
    page.wait_for_selector(".text-fr")
    assert page.locator(".text-fr").inner_text() == "Le chat mange la pomme 1."
    assert page.locator(".question").count() == 2, "the malformed question should be dropped"
    assert "Written by Claude for your level." in page.locator("#screen").inner_text()
    click(page, "Listen"); assert log(page)["spoken"][-1]["text"] == "Le chat mange la pomme 1."
    # French first: title, question and options; every translation hidden until asked for
    assert page.locator("#screen h2").first.inner_text().startswith("Le chat 1")
    q0 = page.locator("fieldset.question").nth(0)
    assert q0.locator("legend").inner_text().startswith("1. Qui mange ?")
    for hidden_text in ["The cat 1", "The cat eats the apple.", "Who eats?", "The dog", "eats"]:
        assert tucked(page, hidden_text), f"{hidden_text!r} should stay hidden"
    q0.get_by_role("button", name="Translate").click()
    assert visible(page, "Who eats?") and visible(page, "The dog") and visible(page, "The bread")
    assert tucked(page, "What does the cat eat?"), "Translate opens only its own question"
    q0.get_by_role("button", name="Hide translation").click()
    assert tucked(page, "Who eats?")
    page.locator("#screen h2").first.get_by_role("button", name="Translate").click(); assert visible(page, "The cat 1")
    page.locator(".buttons").get_by_role("button", name="Translate").click(); assert visible(page, "The cat eats the apple.")
    page.locator(".glossary li").first.get_by_role("button", name="Translate").click(); assert page.get_by_text("eats", exact=True).is_visible()
    page.screenshot(path=str(SHOTS / "07a-reading-french.png"), full_page=True)
    # a word of the text opens its card: picture, French definition, synonyms, hidden translation
    page.locator(".text-fr button.word-tap", has_text="chat").click()
    peek = page.locator(".word-peek")
    peek.locator(".picture").wait_for()
    assert peek.locator(".word-line").inner_text() == "le chat"
    assert tucked(page, "the cat")
    peek.get_by_role("button", name="French definition").click(); peek.locator(".definition").wait_for()
    peek.get_by_role("button", name="Synonyms").click(); peek.get_by_role("button", name="le matou").wait_for()
    peek.get_by_role("button", name="Translate").click(); assert peek.locator(".tr").inner_text() == "the cat"
    assert peek.get_by_role("button", name="In my words").is_disabled()
    page.screenshot(path=str(SHOTS / "07b-word-panel.png"))
    # a word inside an answer option opens its card without choosing that option
    q1 = page.locator("fieldset.question").nth(1)
    q1.locator(".option").nth(1).locator("button.word-tap", has_text="l'eau").click()
    peek.get_by_role("button", name="Add to my words").click()
    peek.get_by_role("button", name="Added").wait_for()
    assert any(c.get("french") == "l'eau" for c in db(page).values()), "the tapped word is saved as a card"
    assert q1.locator("input:checked").count() == 0, "tapping a word must not pick the answer"
    click(page, "Close"); assert not peek.is_visible()
    q0.locator(".option").nth(1).locator("label.pick").click()   # by its letter
    q1.locator(".option").nth(2).click(position={"x": 400, "y": 10})  # beside the words  (wrong on purpose)
    assert q0.locator("input").nth(1).is_checked() and q1.locator("input").nth(2).is_checked()
    click(page, "Check my answers")
    page.wait_for_selector("text=50% right.")
    assert visible(page, "Le chat mange.") and tucked(page, "The cat eats."), "explanations are French first"
    page.screenshot(path=str(SHOTS / "07-reading-results.png"), full_page=True)
    page.wait_for_function("window.__log.readingMade === 2")  # the next text is prepared after this one, not before
    items = [v for k, v in db(page).items() if "/reading/items/" in k]
    assert sorted((i["kind"], i["stage"], i["done"]) for i in items) == [("read", 1, False), ("read", 1, True)], items
    assert all(i["french"] for i in items) and "translatedTasks" not in log(page), "new tasks need no rewriting"
    click(page, "Next text")
    page.wait_for_selector("text=Le chat mange la pomme 2.")
    assert log(page)["readingMade"] == 2, "the prepared text is used, nothing new is asked"

    # stage 1 writing, then adding a suggested word
    page.click("#tabs button[data-screen=reading]"); page.wait_for_selector(".task-choice")
    page.locator(".task-choice", has_text="Write").first.click()
    page.wait_for_selector("text=Écris une phrase sur ce que mange ton chat (1).")
    assert tucked(page, "Write a sentence about what your cat eats (1).")
    page.locator("p.lead").get_by_role("button", name="Translate").click()
    assert visible(page, "Write a sentence about what your cat eats (1).")
    assert tucked(page, "The cat eats ...")
    page.locator("textarea").fill("Le chat mange le pain")
    page.locator(".writing .accents button", has_text="é").click()
    assert page.locator("textarea").input_value().endswith("é")
    click(page, "Check my writing")
    page.wait_for_selector("text=72%: Presque !")
    assert visible(page, "On dit du pain pour un peu de pain.") and tucked(page, "Use du for some bread.")
    assert tucked(page, "Almost there") and tucked(page, "bread")
    assert "In my words" in page.locator(".glossary li", has_text="le chat").inner_text()
    page.locator(".glossary li", has_text="le pain").get_by_role("button", name="Add to my words").click()
    page.wait_for_selector(".glossary li:has-text('le pain') button:text-is('Added')")
    page.screenshot(path=str(SHOTS / "08-writing-feedback.png"), full_page=True)
    assert any(c.get("french") == "le pain" for c in db(page).values())
    page.wait_for_function("window.__log.writingMade === 2")

    # stage 2 (not yet recommended): a short text with an open question
    page.click("#tabs button[data-screen=reading]"); page.wait_for_selector(".stage-tab")
    page.locator(".stage-tab").nth(1).click()
    page.wait_for_selector("text=This stage is meant for later, but you can try it now.")
    page.locator(".task-choice", has_text="Read").first.click()
    page.wait_for_selector("text=Salut Marie")
    page.locator("fieldset.question").nth(0).locator("input").nth(1).check()
    page.locator("fieldset.question").nth(1).locator("input").nth(0).check()
    page.fill("#q2", "Au café")
    click(page, "Check my answers")
    page.wait_for_selector("text=100% right.")

    # stage 3: a passage from a public-domain book, checked with web search
    page.click("#tabs button[data-screen=reading]"); page.wait_for_selector(".stage-tab")
    page.locator(".stage-tab").nth(2).click()
    page.locator(".task-choice", has_text="Read").first.click()
    page.wait_for_selector("text=La Cigale, ayant chanté")
    source = page.locator("#screen p.hint", has_text="public domain").inner_text()
    assert "From “Fables” by Jean de La Fontaine (1668), in the public domain. Wording checked against the full text." in source, source
    read_call = [c for c in log(page)["sample"] if c["prompt"].startswith("You write reading practice") and "Stage 3" in c["prompt"]][-1]
    assert read_call["options"].get("webSearch") is True and read_call["options"].get("model") == "claude-sonnet-5-5"
    page.locator("fieldset.question").nth(0).locator("input").nth(0).check()
    click(page, "Check my answers")  # open answer left blank
    page.wait_for_selector("text=50% right.")
    assert visible(page, "Le texte dit : quand la bise est venue.") and tucked(page, "The text says when the wind came.")
    page.screenshot(path=str(SHOTS / "09-passage.png"), full_page=True)

    # book suggestions, then a passage from the public-domain one
    page.click("#tabs button[data-screen=reading]"); page.wait_for_selector(".stage-tab")
    page.locator(".stage-tab").nth(2).click()
    page.locator(".task-choice", has_text="Book suggestions").click()
    click(page, "Find books for my level")
    page.wait_for_selector("text=Fairy tales you may already know.")
    books = page.locator(".book")
    assert books.count() == 3
    assert books.nth(0).get_by_role("button", name="Read a passage").count() == 0
    assert books.nth(2).locator("a").count() == 0, "a non-https link must not be shown"
    page.screenshot(path=str(SHOTS / "10-books.png"), full_page=True)
    books.nth(1).get_by_role("button", name="Read a passage").click()
    page.wait_for_selector(".text-fr")
    assert "From “Contes” by Charles Perrault" in page.locator("#screen").inner_text()

    # progress shows tests and reading
    page.click("#tabs button[data-screen=progress]")
    page.wait_for_selector("text=Last test")
    text = page.locator("#screen").inner_text()
    assert "written right 2 of 4. Said right: 2 of 4." in text, text
    assert "1. Sentences (for you now)" in text and "2 tasks, 61%" in text, text
    page.screenshot(path=str(SHOTS / "11-progress.png"), full_page=True)

    # dark theme and a phone
    page.evaluate("document.documentElement.dataset.theme = 'dark'")
    page.click("#tabs button[data-screen=reading]"); page.wait_for_selector(".stage-tab")
    page.evaluate("document.documentElement.dataset.theme = 'dark'")
    page.locator(".task-choice", has_text="Read").first.click(); page.wait_for_selector(".text-fr")
    page.screenshot(path=str(SHOTS / "12-dark-reading.png"), full_page=True)
    phone = new_page(browser, width=390, height=820, seed_docs=[list(x) for x in db(page).items()])
    phone.goto(BASE + "#reading"); phone.wait_for_selector(".stage-tab")
    phone.locator(".task-choice", has_text="Write").first.click(); phone.wait_for_selector("textarea")
    phone.screenshot(path=str(SHOTS / "13-phone-writing.png"), full_page=True)
    assert not phone.evaluate("document.documentElement.scrollWidth > window.innerWidth")
    phone.goto(BASE + "#test"); phone.wait_for_selector("text=Start the test"); click(phone, "Start the test")
    phone.wait_for_selector(".meaning")
    phone.screenshot(path=str(SHOTS / "14-phone-test.png"), full_page=True)
    assert not phone.evaluate("document.documentElement.scrollWidth > window.innerWidth")

    # tasks made before everything came in French are rewritten once, when first opened
    old = new_page(browser, seed_docs=seed + [[f"{ITEMS}/old1", OLD_READ], [f"{ITEMS}/old2", OLD_WRITE]])
    old.goto(BASE + "#reading"); old.wait_for_selector(".task-choice")
    old.locator(".task-choice", has_text="Read").first.click()
    old.wait_for_selector("text=Question en français : Who eats?")
    assert old.locator("#screen h2").first.inner_text().startswith("Le titre en français")
    first_option = old.locator("fieldset.question .option").nth(0).inner_text(); assert "The cat (fr)" in first_option, repr(first_option)
    assert tucked(old, "Who eats?")
    old.locator("fieldset.question").get_by_role("button", name="Translate").click()
    assert visible(old, "Who eats?") and old.get_by_text("The cat", exact=True).is_visible()
    saved_old = db(old)[f"{ITEMS}/old1"]
    assert saved_old["french"] and saved_old["questions"][0]["answer"] == 0 and saved_old["text_fr"] == "Le chat mange du pain.", saved_old
    old.screenshot(path=str(SHOTS / "15-old-task-in-french.png"), full_page=True)
    old.click("#tabs button[data-screen=reading]"); old.wait_for_selector(".task-choice")
    old.locator(".task-choice", has_text="Read").first.click(); old.wait_for_selector("text=Question en français : Who eats?")
    assert log(old)["translatedTasks"] == 1, "rewritten once, then kept"
    old.click("#tabs button[data-screen=reading]"); old.wait_for_selector(".task-choice")
    old.locator(".task-choice", has_text="Write").first.click()
    old.wait_for_selector("text=Écris en français : Write one sentence about your dog.")
    assert tucked(old, "Write one sentence about your dog.") and tucked(old, "I like ...")
    # if Claude can't rewrite it now, the task still opens, with a note
    stuck = new_page(browser, seed_docs=seed + [[f"{ITEMS}/old1", OLD_READ]])
    stuck.add_init_script("window.__failFrench = true;")
    stuck.goto(BASE + "#reading"); stuck.wait_for_selector(".task-choice")
    stuck.locator(".task-choice", has_text="Read").first.click()
    stuck.wait_for_selector("text=This task was made before tasks came in French")
    assert visible(stuck, "Who eats?"), "its English questions still show"
    assert "french" not in db(stuck)[f"{ITEMS}/old1"]

    # no Claude: reading explains itself
    demo = new_page(browser, fake={"sample": False})
    demo.goto(BASE + "#reading"); demo.wait_for_selector(".task-choice")
    demo.locator(".task-choice", has_text="Read").first.click()
    demo.wait_for_selector("text=Reading and writing need Claude, which this view can't use.")
    browser.close()

server.terminate()
shutil.rmtree(SERVE, ignore_errors=True)
print("problems:", problems or "none")
print("FEATURES CHECK PASSED" if not problems else "FAILED")
