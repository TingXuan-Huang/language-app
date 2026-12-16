// The My words screen: every card as a picture tile. Open one to change its picture or remove it.

import { h, fill } from "./dom.js";
import { get, post, remove } from "./api.js";
import { cardView, pictureOf } from "./card.js";

export async function showWords(root, openId = null) {
  const [cards, status] = await Promise.all([get("/api/cards"), get("/api/status")]);
  if (!cards.length) {
    fill(root, h("h1", {}, "My words"), h("p", { class: "lead" }, "No words yet. Start a Today session, or look up a word."));
    return;
  }
  const opened = h("div", { class: "opened" });
  const open = (card) => {
    fill(opened, cardView(card), actions(card, root, status));
    opened.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const tiles = cards.map((card) => h("button", { type: "button", class: "tile", onclick: () => open(card) },
    pictureOf(card), h("span", { lang: "fr" }, card.french), h("span", { class: `level ${card.level}` }, card.level)));
  const filter = h("input", { type: "search", id: "words-filter", placeholder: "Filter", "aria-label": "Filter my words" });
  filter.addEventListener("input", () => {
    const wanted = filter.value.trim().toLowerCase();
    cards.forEach((card, index) => {
      tiles[index].hidden = !`${card.french} ${card.translation}`.toLowerCase().includes(wanted);
    });
  });
  fill(root, h("h1", {}, "My words"), opened, filter, h("div", { class: "tiles" }, ...tiles));
  const wanted = cards.find((card) => card.id === openId);
  if (wanted) open(wanted);
}

function actions(card, root, status) {
  const problem = h("p", { class: "heard bad", "aria-live": "polite" });
  // Runs one picture change, then redraws the screen so the tile shows the new picture too.
  const change = (request, waiting) => async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    problem.className = "hint";
    problem.textContent = waiting;
    try {
      await request();
      showWords(root, card.id);
    } catch (error) {
      problem.className = "heard bad";
      problem.textContent = error.message;
      button.disabled = false;
    }
  };
  const photo = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/gif", hidden: true, "aria-label": "Your photo" });
  photo.addEventListener("change", (event) => {
    const file = photo.files[0];
    if (file) change(() => post(`/api/cards/${card.id}/photo`, { file }), "Saving your photo.")(event);
  });
  let armed = false; // removing takes two clicks, so a slip does not delete a word
  const removeWord = async (event) => {
    if (!armed) {
      armed = true;
      event.currentTarget.textContent = "Click again to remove it for good";
      return;
    }
    await remove(`/api/cards/${card.id}`);
    showWords(root);
  };
  return h("div", { class: "actions" },
    h("div", { class: "buttons" },
      !status.demo && h("button", { type: "button", onclick: change(() => post(`/api/cards/${card.id}/redraw`), "Claude is drawing a new picture.") }, "Draw a new picture"),
      status.can_upload && h("button", { type: "button", onclick: () => photo.click() }, "Use my own photo"),
      h("button", { type: "button", onclick: removeWord }, "Remove this word")),
    photo,
    problem);
}
