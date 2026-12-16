// Tap a French word in a text to see its picture card: hear it, read its French definition or
// synonyms, show the translation when you need it, and add it to your words.
// The card is made by Claude the first time and only saved when you add it.

import { h, fill } from "./dom.js";
import { post } from "./api.js";
import { stages } from "./agent.js";
import { pictureOf, wordLine } from "./card.js";
import { speak } from "./speech.js";
import { hiddenTranslation, translateButton } from "./translate.js";

const WORD = /(\p{L}+(?:[-'’]\p{L}+)*)/u; // a word, kept whole with its elision or hyphen (l'eau, peut-être)
const STAGE_TEXT = {
  writing: "Claude is making a picture card for this word. This often takes 20 to 60 seconds.",
  checking: "Claude is looking at its drawing.",
  redrawing: "The drawing wasn't clear enough, so Claude is drawing it again.",
};

let panel = null;
let turn = 0; // the latest tap, so a slow earlier card never replaces a newer one

// French text with every word a button. `bases` maps a word as written to its dictionary form.
export function frenchText(text, bases = {}) {
  return String(text ?? "").split(WORD).filter((part) => part !== "").map((part) => (WORD.test(part)
    ? wordButton(part, bases[part.toLowerCase()])
    : part));
}

// One word or expression (la pomme, chanté) that opens its card; `base` is the form to look up.
export function wordButton(label, base) {
  return h("button", { type: "button", class: "word-tap", lang: "fr", title: "See this word", onclick: () => peek(label, base) }, label);
}

export function closePeek() {
  if (panel) panel.hidden = true;
  turn += 1;
}

function sheet() {
  if (!panel) {
    panel = h("aside", { class: "word-peek", "aria-label": "Word", "aria-live": "polite" });
    document.body.append(panel);
    document.addEventListener("keydown", (event) => { if (event.key === "Escape") closePeek(); });
  }
  panel.hidden = false;
  return panel;
}

async function peek(word, base) {
  const asked = base || word;
  const mine = (turn += 1);
  const box = sheet();
  const status = h("p", { class: "hint" }, STAGE_TEXT.writing);
  fill(box, head(word), status);
  speak(word);
  const follow = (event) => { if (event.detail.word === asked) status.textContent = STAGE_TEXT[event.detail.stage] || status.textContent; };
  stages.addEventListener("stage", follow);
  try {
    const card = await post("/api/peek", { word: asked });
    if (mine === turn) fill(box, head(word), ...details(card));
  } catch (error) {
    if (mine === turn) fill(box, head(word), h("p", { class: "heard bad" }, error.message));
  } finally {
    stages.removeEventListener("stage", follow);
  }
}

function head(word) {
  return h("div", { class: "peek-head" },
    h("strong", { class: "peek-word", lang: "fr" }, word),
    h("button", { type: "button", onclick: () => speak(word) }, "Listen"),
    h("button", { type: "button", class: "link", onclick: closePeek }, "Close"));
}

function details(card) {
  const definitionBox = h("div", { class: "peek-extra" });
  const synonymBox = h("div", { class: "peek-extra" });
  const definition = () => fill(definitionBox, card.definition_fr || card.example_fr
    ? [readable(card.definition_fr, "definition"), readable(card.example_fr, "example")]
    : h("p", { class: "hint" }, "This card has no French definition."));
  const synonyms = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    fill(synonymBox, h("p", { class: "hint" }, "Looking for synonyms."));
    try {
      const list = Array.isArray(card.synonyms) ? card.synonyms : await post("/api/synonyms", { french: card.french });
      card.synonyms = list;
      fill(synonymBox, list.length
        ? h("p", { class: "synonyms", lang: "fr" }, ...list.flatMap((word, n) => [n ? ", " : "", wordButton(word)]))
        : h("p", { class: "hint" }, "This word has no simple synonym."));
    } catch (error) {
      fill(synonymBox, h("p", { class: "heard bad" }, error.message));
    }
    button.disabled = false;
  };
  const translation = hiddenTranslation([card.translation, card.example_translation].filter(Boolean).join(". "), "p");
  const add = h("button", { type: "button", class: "primary", disabled: Boolean(card.saved) }, card.saved ? "In my words" : "Add to my words");
  add.addEventListener("click", async () => {
    add.disabled = true;
    add.textContent = "Adding…";
    try {
      await post("/api/cards", { word: card.asked || card.french });
      add.textContent = "Added";
    } catch (error) {
      add.textContent = "Couldn't add";
      add.title = error.message;
      add.disabled = false;
    }
  });
  return [
    pictureOf(card),
    wordLine(card),
    card.ipa && h("p", { class: "ipa" }, `/${card.ipa}/`),
    h("div", { class: "buttons" },
      h("button", { type: "button", onclick: () => speak(card.french, true) }, "Listen slowly"),
      h("button", { type: "button", onclick: definition }, "French definition"),
      h("button", { type: "button", onclick: synonyms }, "Synonyms")),
    definitionBox,
    synonymBox,
    translateButton([translation]),
    translation,
    h("div", { class: "buttons peek-add" }, add),
  ];
}

// A French sentence of the card, its words tappable too, with a button to hear it.
function readable(text, className) {
  return text && h("p", { class: className, lang: "fr" }, ...frenchText(text), " ",
    h("button", { type: "button", class: "link", lang: "en", onclick: () => speak(text) }, "Listen"));
}
