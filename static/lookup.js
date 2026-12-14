// The Look up screen: type any word and get its card. New words join the next Today session.

import { h, fill } from "./dom.js";
import { post } from "./api.js";
import { cardView } from "./card.js";

export async function showLookup(root) {
  const result = h("div", { class: "result" });
  const input = h("input", { type: "text", "aria-label": "A word", placeholder: "pomme, courir, happy", autocomplete: "off", autocapitalize: "off" });
  const button = h("button", { type: "submit", class: "primary" }, "Make the card");
  const find = async (event) => {
    event.preventDefault();
    const word = input.value.trim();
    if (!word) return;
    button.disabled = true;
    fill(result, h("p", { class: "hint" }, "Writing the card and choosing a picture. This can take half a minute."));
    try {
      const card = await post("/api/cards", { word });
      const note = card.box === 0 ? "Saved. You will meet this word in your next Today session." : "This word is already among your words.";
      fill(result, cardView(card), h("p", { class: "hint" }, note));
    } catch (error) {
      fill(result, h("p", { class: "heard bad" }, error.message));
    }
    button.disabled = false;
  };
  fill(root,
    h("h1", {}, "Look up a word"),
    h("p", { class: "lead" }, "Type a word you met in a lesson or a book, in French or in your own language."),
    h("form", { class: "write", onsubmit: find }, input, button),
    result);
  input.focus();
}
