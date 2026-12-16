// How one word card looks: picture, the word on ruled lines, sound buttons, simple French, hidden translation.

import { h } from "./dom.js";
import { post } from "./api.js";
import { speak, listen, canListen, micProblem } from "./speech.js";

const ARTICLE = /^(le |la |les |l['’])(.+)$/i;

// The card's photo, or its emoji when there is no photo. `named: false` keeps the answer out of the alt text.
export function pictureOf(card, named = true) {
  const label = named ? card.translation : "picture to name";
  if (card.picture_file) {
    return h("img", { class: "picture", src: `/pictures/${card.picture_file}`, alt: label });
  }
  return h("div", { class: "picture emoji", role: "img", "aria-label": label }, card.emoji || "?");
}

// The French word, with its article coloured by gender (blue masculine, red feminine).
export function wordLine(card) {
  const parts = card.french.match(ARTICLE);
  if (!parts) return h("p", { class: "word-line", lang: "fr" }, card.french);
  return h("p", { class: "word-line", lang: "fr" }, h("span", { class: `article ${card.gender}` }, parts[1]), parts[2]);
}

// A French sentence the learner can tap to hear.
export function sentence(text, className) {
  return h("button", { type: "button", class: `sentence ${className}`, lang: "fr", title: "Listen", onclick: () => speak(text) }, text);
}

// Listen, Listen slowly, and Say it (the mic check) for one card.
export function soundButtons(card) {
  const verdict = h("p", { class: "heard", "aria-live": "polite" });
  const sayIt = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    verdict.className = "heard";
    verdict.textContent = "Listening. Say it now.";
    try {
      const heard = await listen();
      if (!heard.length) {
        verdict.textContent = "Nothing was heard. Try again, a little closer to the microphone.";
      } else {
        const result = await post("/api/attempts", { card_id: card.id, heard });
        verdict.className = `heard ${result.ok ? "good" : "bad"}`;
        verdict.textContent = result.ok
          ? `Heard “${result.heard}”. That matches.`
          : `Heard “${result.heard}”. Listen slowly once more, then try again.`;
      }
    } catch (error) {
      verdict.textContent = micProblem(error);
    }
    button.disabled = false;
  };
  return h("div", { class: "sound" },
    h("div", { class: "buttons" },
      h("button", { type: "button", onclick: () => speak(card.french) }, "Listen"),
      h("button", { type: "button", onclick: () => speak(card.french, true) }, "Listen slowly"),
      canListen() && h("button", { type: "button", class: "mic", onclick: sayIt }, "Say it")),
    !canListen() && h("p", { class: "hint" }, "“Say it” needs a browser that can listen: Chrome, Edge or Safari."),
    verdict);
}

// The whole card. With `hearFirst`, only the picture and the sound show until the learner asks for the word.
export function cardView(card, { hearFirst = false } = {}) {
  const translation = h("p", { class: "translation", hidden: true },
    h("strong", {}, card.translation), card.example_translation && ` ${card.example_translation}`);
  const toggle = (event) => {
    translation.hidden = !translation.hidden;
    event.currentTarget.textContent = translation.hidden ? "Show translation" : "Hide translation";
  };
  const safePage = (card.picture_page || "").startsWith("https://") ? card.picture_page : null;
  const details = h("div", { class: "details", hidden: hearFirst },
    wordLine(card),
    h("p", { class: "ipa" }, `/${card.ipa}/`),
    soundButtons(card),
    card.say_it && h("p", { class: "say-it" }, card.say_it),
    card.definition_fr && sentence(card.definition_fr, "definition"),
    card.example_fr && sentence(card.example_fr, "example"),
    h("button", { type: "button", class: "link", onclick: toggle }, "Show translation"),
    translation,
    card.picture_credit && h("p", { class: "credit" }, "Picture: ",
      safePage ? h("a", { href: safePage, target: "_blank", rel: "noopener" }, card.picture_credit) : card.picture_credit));
  const first = hearFirst && h("div", { class: "buttons" },
    h("button", { type: "button", onclick: () => speak(card.french) }, "Listen"),
    h("button", { type: "button", onclick: () => speak(card.french, true) }, "Listen slowly"),
    h("button", { type: "button", class: "primary", onclick: () => { details.hidden = false; first.hidden = true; } }, "Show the word"));
  return h("article", { class: "card" }, pictureOf(card), first, details);
}
