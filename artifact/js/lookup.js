// The Look up screen: type any word and get its card. New words join the next Today session.

import { h, fill } from "./dom.js";
import { post } from "./api.js";
import { stages } from "./agent.js";
import { cardView } from "./card.js";
import { kept } from "./hot.js";

const STAGE_TEXT = {
  writing: "Claude is writing the card and drawing its picture. This often takes 20 to 60 seconds.",
  checking: "Claude is looking at its drawing.",
  redrawing: "The drawing wasn't clear enough, so Claude is drawing it again.",
};

export async function showLookup(root) {
  const result = h("div", { class: "result", "aria-live": "polite" });
  const input = h("input", { type: "text", id: "lookup-word", "aria-label": "A word", placeholder: "pomme, courir, happy", autocomplete: "off", autocapitalize: "off" });
  input.value = kept.lookup;
  input.addEventListener("input", () => { kept.lookup = input.value; });
  const button = h("button", { type: "submit", class: "primary" }, "Make the card");
  const find = async (event) => {
    event.preventDefault();
    const word = input.value.trim();
    if (!word || button.disabled) return;
    button.disabled = true;
    const status = h("p", { class: "hint" }, "Looking for the word.");
    fill(result, status);
    const follow = (stage) => { status.textContent = STAGE_TEXT[stage.detail.stage] || status.textContent; };
    stages.addEventListener("stage", follow);
    try {
      const card = await post("/api/cards", { word });
      const note = card.box === 0 ? "Saved. You will meet this word in your next Today session." : "This word is already among your words.";
      fill(result, cardView(card), h("p", { class: "hint" }, note));
      kept.lookup = "";
    } catch (error) {
      fill(result, h("p", { class: "heard bad" }, error.message));
    }
    stages.removeEventListener("stage", follow);
    button.disabled = false;
  };
  fill(root,
    h("h1", {}, "Look up a word"),
    h("p", { class: "lead" }, "Type a word you met in a lesson or a book, in French or in your own language."),
    h("form", { class: "write", onsubmit: find }, input, button),
    result);
  input.focus();
}
