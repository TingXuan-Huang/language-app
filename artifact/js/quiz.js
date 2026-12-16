// The Test screen: see a word's picture and meaning, say it in French, then write it.
// Ten words you have met, those you missed last time first. A word written wrong comes back
// in tomorrow's Today session, and what the microphone heard joins the pronunciation analysis.

import { h, fill, count, shuffle } from "./dom.js";
import { get, post } from "./api.js";
import { pictureOf, wordLine } from "./card.js";
import { sameWord, spellingForm } from "./exercises.js";
import { canListen, listen, micProblem, speak } from "./speech.js";

const MIN_WORDS = 3;
const SAY_TRIES = 2; // chances to say a word before moving on to writing it

export async function showTest(root) {
  const words = await get("/api/test");
  if (words.length < MIN_WORDS) {
    fill(root, h("h1", {}, "Test"),
      h("p", { class: "lead" }, `The test uses words you have met. Meet at least ${MIN_WORDS} in Today first; so far you have met ${count(words.length, "word")}.`));
    return;
  }
  fill(root,
    h("h1", {}, "Test"),
    h("p", { class: "lead" }, `${count(words.length, "word")} you have met. For each one you see its picture and meaning: say it in French, then write it.`),
    h("p", { class: "hint" }, canListen()
      ? "The microphone listens when you press “Say it”."
      : "This view can't listen, so you say each word aloud, then hear the answer and judge yourself."),
    h("button", { type: "button", class: "primary", onclick: () => runTest(root, shuffle(words)) }, "Start the test"));
}

async function runTest(root, words) {
  const results = [];
  for (const [index, card] of words.entries()) {
    const position = `Word ${index + 1} of ${words.length}`;
    const said = await sayStep(root, card, position);
    const written = said === "skip" ? { ok: false, typed: "" } : await writeStep(root, card, position);
    const saidResult = said === "skip" ? false : said;
    await post(`/api/test/${card.id}`, { said: saidResult, spelled: written.ok });
    results.push({ card, said: saidResult, spelled: written.ok });
    await reveal(root, card, saidResult, written, index === words.length - 1);
  }
  summary(root, results);
}

// The prompt both steps show: the picture and the meaning, never the French.
function prompt(card, position, step) {
  return [
    h("p", { class: "hint" }, `${position}. ${step}`),
    pictureOf(card),
    h("p", { class: "meaning" }, card.translation),
  ];
}

// Resolves with true or false (heard right or not), null (couldn't be checked) or "skip".
function sayStep(root, card, position) {
  return new Promise((done) => {
    const skip = h("button", { type: "button", class: "link", onclick: () => done("skip") }, "I don't know this one");
    if (!canListen()) {
      const judge = h("div", { class: "buttons", hidden: true },
        h("button", { type: "button", onclick: () => done(true) }, "I said it right"),
        h("button", { type: "button", onclick: () => done(false) }, "Not quite"));
      const hear = (slow) => () => { speak(card.french, slow); judge.hidden = false; };
      fill(root, ...prompt(card, position, "Say it aloud in French, then hear the answer."),
        h("div", { class: "buttons" },
          h("button", { type: "button", class: "primary", onclick: hear(false) }, "Hear the answer"),
          h("button", { type: "button", onclick: hear(true) }, "Slowly")),
        judge, skip);
      return;
    }
    let tries = 0;
    let heardRight = false;
    let checked = false;
    const verdict = h("p", { class: "heard", "aria-live": "polite" });
    const next = h("button", { type: "button", class: "primary", hidden: true, onclick: () => done(checked ? heardRight : null) }, "Now write it");
    const say = h("button", { type: "button", class: "mic primary" }, "Say it");
    say.addEventListener("click", async () => {
      say.disabled = true;
      verdict.className = "heard";
      verdict.textContent = "Listening. Say it now.";
      try {
        const heard = await listen(() => { verdict.textContent = "Listening…"; }); // live guesses could give the spelling away
        if (!heard.length) {
          verdict.textContent = "Nothing was heard. Try again, a little closer to the microphone.";
          say.disabled = false;
          return;
        }
        const result = await post("/api/attempts", { card_id: card.id, heard });
        tries += 1;
        checked = true;
        heardRight = heardRight || result.ok;
        verdict.className = `heard ${result.ok ? "good" : "bad"}`;
        verdict.textContent = result.ok ? "Heard right." : `Heard “${result.heard}”.${tries < SAY_TRIES ? " Try once more, or move on." : ""}`;
        say.textContent = "Say it again";
        say.classList.remove("primary");
        say.disabled = result.ok || tries >= SAY_TRIES;
      } catch (error) {
        verdict.textContent = micProblem(error);
        say.disabled = false;
      }
      next.hidden = false;
    });
    fill(root, ...prompt(card, position, "Say it in French."), h("div", { class: "buttons" }, say, next), verdict, skip);
  });
}

// Resolves with {ok, typed}.
function writeStep(root, card, position) {
  return new Promise((done) => {
    fill(root, ...prompt(card, position, "Now write it in French, with its article if it has one."),
      spellingForm((typed) => done({ ok: sameWord(typed, card), typed })),
      h("button", { type: "button", class: "link", onclick: () => done({ ok: false, typed: "" }) }, "I don't know how to write it"));
  });
}

function reveal(root, card, said, written, last) {
  return new Promise((next) => {
    const saidText = said === null ? "Saying it: not checked." : said ? "Saying it: right." : "Saying it: not yet.";
    const wroteText = written.ok ? "Writing it: right." : written.typed ? `Writing it: you wrote “${written.typed}”.` : "Writing it: not yet.";
    const button = h("button", { type: "button", class: "primary", onclick: next }, last ? "See the results" : "Next word");
    fill(root,
      pictureOf(card),
      wordLine(card),
      h("p", { class: "ipa" }, `/${card.ipa}/`),
      h("div", { class: "buttons" },
        h("button", { type: "button", onclick: () => speak(card.french) }, "Listen"),
        h("button", { type: "button", onclick: () => speak(card.french, true) }, "Listen slowly")),
      h("p", { class: said === false ? "heard bad" : said ? "heard good" : "hint" }, saidText),
      h("p", { class: written.ok ? "heard good" : "heard bad" }, wroteText),
      !written.ok && h("p", { class: "hint" }, "This word comes back in tomorrow's Today session."),
      button);
    speak(card.french);
    button.focus();
  });
}

function summary(root, results) {
  const checked = results.filter((result) => result.said !== null);
  const saidRight = checked.filter((result) => result.said).length;
  const wroteRight = results.filter((result) => result.spelled).length;
  const missed = results.filter((result) => !result.spelled || result.said === false);
  fill(root,
    h("h1", {}, "Test finished"),
    h("p", { class: "lead" }, `Written right: ${wroteRight} of ${results.length}.`
      + (checked.length ? ` Said right: ${saidRight} of ${checked.length}.` : "")),
    missed.length > 0 && h("div", {},
      h("h2", {}, "To practise"),
      h("ul", { class: "missed" }, ...missed.map(({ card, said, spelled }) => h("li", {},
        h("button", { type: "button", class: "sentence", lang: "fr", onclick: () => speak(card.french) }, card.french),
        ` ${card.translation}`,
        h("span", { class: "hint" }, [!spelled && " written wrong", said === false && " said wrong"].filter(Boolean).join(","))))),
    ),
    h("div", { class: "buttons" },
      h("button", { type: "button", class: "primary", onclick: () => showTest(root) }, "Test again"),
      h("a", { href: "#progress", class: "button-link" }, "See your progress")));
}
