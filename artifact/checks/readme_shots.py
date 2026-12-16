"""Take the screenshots for the README's visual guide, saved in docs/images/.

It walks through the artifact like a learner, with fake_platform.js standing in for Claude's
platform and readme_samples.js giving sample words, drawings and tasks. Run it again after
changing how a screen looks:
    python artifact/checks/readme_shots.py
"""
import json, shutil, subprocess, sys, tempfile, time
from datetime import date, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
SRC = HERE.parent
OUT = HERE.parents[1] / "docs" / "images"
SERVE = Path(tempfile.mkdtemp(prefix="imagier-shots-"))
SAMPLES = (HERE / "readme_samples.js").read_text(encoding="utf-8")
FAKE = (HERE / "fake_platform.js").read_text(encoding="utf-8")
PORT = 8459
BASE = f"http://127.0.0.1:{PORT}/index.html"
WIDTH, HEIGHT = 1100, 760
problems = []


def day(offset):
    return (date.today() + timedelta(days=offset)).isoformat()


# (sample word, box, first seen, due, right/wrong answers on the days before today, misheard as)
SEED = [
    ("chat", 2, -6, 0, [1, 1, 0, 1], None),
    ("chien", 1, -3, 0, [0, 1], "le chant"),
    ("pomme", 3, -6, 4, [1, 1, 1, 1], None),
    ("eau", 2, -5, 0, [1, 0, 1], None),
    ("soleil", 3, -6, 3, [1, 1, 1], "le sommeil"),
    ("maison", 4, -6, 9, [1, 1, 1, 1, 1], None),
    ("pain", 1, 0, 0, [], "le pin"),
]
NEW_WORDS = ["manger", "fleur"]  # cards Claude made earlier, not yet met


def seed_script():
    """Saved cards for the sample learner: met words with some history, and two new ones."""
    docs = []
    for n, (key, box, seen, due, answers, misheard) in enumerate(SEED):
        reviews = [{"day": day(i - len(answers)), "ok": bool(ok)} for i, ok in enumerate(answers)]  # one a day, up to yesterday
        attempts = [{"day": day(-1), "heard": [misheard], "ok": False, "at": n}] if misheard else []
        docs.append((key, {"box": box, "due": day(due), "first_seen": day(seen), "reviews": reviews, "attempts": attempts, "tests": [], "created": n}))
    docs += [(key, {"box": 0, "due": None, "reviews": [], "attempts": [], "tests": [], "created": 20 + n}) for n, key in enumerate(NEW_WORDS)]
    # Today has room for five new words; three were met earlier today, which leaves the two new ones.
    for key, extra in docs:
        if key in ("chien", "eau"):
            extra["first_seen"] = day(0)
    return f"""
    if (!localStorage.getItem('fake-db')) {{
      const docs = {json.dumps(docs)}.map(([key, extra], n) => [`data/users/u_test1/s${{n}}`, {{ ...window.__sampleCard(key), ...extra }}]);
      localStorage.setItem('fake-db', JSON.stringify(docs));
    }}"""


def new_page(browser, width=WIDTH, height=HEIGHT):
    page = browser.new_page(viewport={"width": width, "height": height})
    page.add_init_script(SAMPLES)
    page.add_init_script(seed_script())  # before the stand-in, which reads the saved cards when it starts
    page.add_init_script(FAKE)
    page.on("pageerror", lambda e: problems.append(f"pageerror: {e}"))
    page.on("console", lambda m: problems.append(f"console: {m.text}") if m.type == "error" else None)
    return page


def shot(page, name, full=False):
    page.mouse.move(1, page.viewport_size["height"] - 1)  # no hover highlight in the picture
    page.wait_for_timeout(250)  # let pictures finish drawing
    page.screenshot(path=str(OUT / f"{name}.png"), full_page=full)


def tab(page, screen):
    page.click(f"#tabs button[data-screen={screen}]")


def card_for_picture(page, img):
    """The saved card whose drawing this picture shows."""
    svg = img.evaluate("i => fetch(i.src).then(r => r.text())")
    cards = [body for _, body in page.evaluate("JSON.parse(localStorage.getItem('fake-db'))")]
    return next(card for card in cards if card.get("svg") == svg)


def answer(page):
    """Answer the exercise on screen correctly; returns its title."""
    title = page.locator("#screen h1").inner_text()
    if title == "Which picture is it?":
        heard = page.evaluate("window.__log.spoken.at(-1).text")
        pictures = page.locator(".choices.pictures img.picture")
        pick = next(i for i in range(pictures.count()) if card_for_picture(page, pictures.nth(i))["french"] == heard)
        page.locator(".choices.pictures .choice").nth(pick).click()
    else:
        french = card_for_picture(page, page.locator("#screen > div > img.picture"))["french"]
        if title == "What is this?":
            page.locator(".choices.words .choice", has_text=french).first.click()
        else:
            page.locator(".write input").fill(french)
            page.locator(".write button[type=submit]").click()
    return title


shutil.copytree(SRC, SERVE, dirs_exist_ok=True, ignore=shutil.ignore_patterns("checks"))
OUT.mkdir(parents=True, exist_ok=True)
server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=SERVE,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = new_page(browser)

    # Today: the plan, a new word, then practice
    page.goto(BASE + "#today")
    page.wait_for_selector("text=Start")
    shot(page, "01-today")
    page.get_by_role("button", name="Start", exact=True).click()
    page.wait_for_selector("text=New word 1 of 2")
    page.get_by_role("button", name="Show the word", exact=True).click()
    shot(page, "02-new-word", full=True)
    page.get_by_role("button", name="Next word", exact=True).click()
    page.wait_for_selector("text=New word 2 of 2")
    page.get_by_role("button", name="Show the word", exact=True).click()
    page.get_by_role("button", name="Next word", exact=True).click()
    taken = set()
    while True:
        page.wait_for_selector("#screen h1")
        title = page.locator("#screen h1").inner_text()
        if title == "Session finished":
            break
        names = {"Which picture is it?": "03-which-picture", "What is this?": "04-what-is-this"}
        if title in names and title not in taken:
            taken.add(title)
            shot(page, names[title])
        answer(page)
        page.click(".feedback button")
        page.wait_for_selector(".feedback button", state="detached")
    page.wait_for_selector("text=right the first time")

    # Look up a word you met somewhere else
    tab(page, "lookup")
    page.fill("#lookup-word", "strawberry")
    page.get_by_role("button", name="Make the card", exact=True).click()
    page.wait_for_selector("text=Saved. You will meet this word")
    shot(page, "07-look-up", full=True)

    # My words
    tab(page, "words")
    page.wait_for_selector(".tile")
    shot(page, "08-my-words")

    # Test: say it, then write it
    tab(page, "test")
    page.get_by_role("button", name="Start the test", exact=True).click()
    page.wait_for_selector(".meaning")
    meaning = page.locator(".meaning").inner_text()
    french = next(body["french"] for _, body in page.evaluate("JSON.parse(localStorage.getItem('fake-db'))") if body.get("translation") == meaning)
    page.evaluate(f"window.__nextHeard = {json.dumps(french)}")
    page.get_by_role("button", name="Say it", exact=True).click()
    page.wait_for_selector("text=Heard right.")
    shot(page, "09-test-say")
    page.get_by_role("button", name="Now write it", exact=True).click()
    page.locator(".write input").fill(french)
    page.locator(".write button[type=submit]").click()
    page.wait_for_selector(".word-line")
    shot(page, "10-test-write")

    # Read & write: French first, tap a word, translate a question
    tab(page, "reading")
    page.locator(".task-choice", has_text="Read").first.click()
    page.wait_for_selector(".text-fr")
    shot(page, "11-reading", full=True)
    page.set_viewport_size({"width": WIDTH, "height": 1040})  # room for the whole word panel
    page.locator(".text-fr button.word-tap", has_text="cuisine").click()
    panel = page.locator(".word-peek")
    panel.locator(".picture").wait_for()
    panel.get_by_role("button", name="French definition").click()
    panel.get_by_role("button", name="Translate").click()
    # The panel scrolls on screens shorter than it; show all of it at once for the picture.
    style = page.add_style_tag(content=".word-peek { max-height: none !important; }")
    shot(page, "12-word-panel")
    style.evaluate("s => s.remove()")
    page.get_by_role("button", name="Close", exact=True).click()
    page.set_viewport_size({"width": WIDTH, "height": HEIGHT})
    question = page.locator("fieldset.question").first
    question.get_by_role("button", name="Translate").click()
    question.locator(".option").nth(1).locator("label.pick").click()
    page.locator("fieldset.question").nth(1).locator(".option").nth(1).locator("label.pick").click()
    page.get_by_role("button", name="Check my answers", exact=True).click()
    page.wait_for_selector("text=100% right.")
    page.locator(".questions").scroll_into_view_if_needed()
    page.evaluate("document.querySelector('.questions h2').scrollIntoView()")
    shot(page, "13-questions")

    tab(page, "reading")
    page.locator(".task-choice", has_text="Write").first.click()
    page.wait_for_selector("textarea")
    page.locator("textarea").fill("Le matin, je mange le pain et je bois l'eau.")
    page.get_by_role("button", name="Check my writing", exact=True).click()
    page.wait_for_selector("text=Très bien")
    shot(page, "14-writing-feedback", full=True)

    # Sounds and Progress
    tab(page, "sounds")
    page.wait_for_selector("text=Nasal vowels")
    shot(page, "15-sounds")
    tab(page, "progress")
    page.wait_for_selector("text=in a row")
    shot(page, "16-progress", full=True)

    # On a phone
    phone = new_page(browser, width=390, height=844)
    phone.goto(BASE + "#reading")
    phone.locator(".task-choice", has_text="Read").first.click()
    phone.wait_for_selector(".text-fr")
    phone.locator(".text-fr button.word-tap", has_text="chat").click()
    phone.locator(".word-peek .picture").wait_for()
    shot(phone, "17-phone")
    browser.close()

server.terminate()
shutil.rmtree(SERVE, ignore_errors=True)
print("problems:", problems or "none")
print(f"Saved {len(list(OUT.glob('*.png')))} screenshots in {OUT}")
