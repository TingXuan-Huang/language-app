// The three exercises of a session. askQuestion resolves with true (right) or false (wrong)
// after the learner has answered, seen the answer and pressed Next.

import { h, fill, shuffle } from "./dom.js";
import { speak } from "./speech.js";
import { pictureOf, wordLine } from "./card.js";

const ACCENTS = ["é", "è", "ê", "à", "â", "ç", "î", "ô", "ù", "û", "œ"];

// Easier exercises for words just met, harder ones as a word climbs its boxes.
export function askQuestion(root, card, deck, left) {
  const others = shuffle(deck.filter((other) => other.id !== card.id && other.box > 0)).slice(0, 3);
  const kind = !others.length || card.box >= 3 ? "write" : card.box <= 1 ? "hear" : "name";
  return new Promise((finish) => {
    const feedback = h("div", { class: "feedback", "aria-live": "polite" });
    const answered = (correct) => {
      speak(card.french);
      const next = h("button", { type: "button", class: "primary", onclick: () => finish(correct) }, "Next");
      fill(feedback,
        h("p", { class: correct ? "heard good" : "heard bad" }, correct ? "Right." : "Not yet. It is:"),
        wordLine(card), next);
      next.focus();
    };
    const body = { hear: hearAndPickPicture, name: seeAndPickWord, write: seeAndWrite }[kind](card, others, answered);
    fill(root, h("p", { class: "hint" }, left ? `${left} more after this one` : "Last one"), ...body, feedback);
  });
}

function hearAndPickPicture(card, others, answered) {
  speak(card.french);
  return [
    h("h1", {}, "Which picture is it?"),
    h("div", { class: "buttons" },
      h("button", { type: "button", onclick: () => speak(card.french) }, "Listen again"),
      h("button", { type: "button", onclick: () => speak(card.french, true) }, "Listen slowly")),
    choices(card, others, (option) => pictureOf(option, false), "pictures", answered),
  ];
}

function seeAndPickWord(card, others, answered) {
  return [
    h("h1", {}, "What is this?"),
    pictureOf(card, false),
    choices(card, others, (option) => h("span", { lang: "fr" }, option.french), "words", answered),
  ];
}

function seeAndWrite(card, others, answered) {
  return [
    h("h1", {}, "Write the French word"),
    pictureOf(card, false),
    spellingForm((typed) => answered(sameWord(typed, card))),
  ];
}

// A box to type a French word in, with buttons for accented letters. `onAnswer` gets what was typed,
// once. Also used by the Test screen.
export function spellingForm(onAnswer, label = "Check") {
  const input = h("input", { type: "text", lang: "fr", autocapitalize: "off", autocomplete: "off", spellcheck: "false", "aria-label": "The French word" });
  const check = (event) => {
    event.preventDefault();
    if (!input.value.trim() || input.disabled) return;
    input.disabled = true;
    onAnswer(input.value);
  };
  const addLetter = (letter) => () => { input.value += letter; input.focus(); };
  setTimeout(() => input.focus(), 0);
  return h("form", { class: "write", onsubmit: check },
    input,
    h("button", { type: "submit", class: "primary" }, label),
    h("div", { class: "accents" }, ...ACCENTS.map((letter) => h("button", { type: "button", onclick: addLetter(letter) }, letter))));
}

// A shuffled row of answer buttons. After a click all are locked and the right one is marked.
function choices(card, others, render, className, answered) {
  const options = shuffle([card, ...others]);
  const buttons = options.map((option) => h("button", { type: "button", class: "choice" }, render(option)));
  buttons.forEach((button, index) => button.addEventListener("click", () => {
    const correct = options[index].id === card.id;
    buttons.forEach((other, i) => {
      other.disabled = true;
      if (options[i].id === card.id) other.classList.add("right");
    });
    if (!correct) button.classList.add("wrong");
    answered(correct);
  }));
  return h("div", { class: `choices ${className}` }, ...buttons);
}

// Lenient comparison for typed answers: capitals, accents and the article do not count.
export function sameWord(typed, card) {
  return plain(typed) === plain(card.french) || plain(typed) === plain(card.word);
}

function plain(text) {
  return text.toLowerCase().replace(/’/g, "'").normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/œ/g, "oe").replace(/æ/g, "ae")
    .replace(/^\s*(le |la |les |l'|un |une |des )/, "").replace(/\s+/g, " ").trim();
}
