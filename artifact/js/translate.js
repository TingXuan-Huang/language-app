// Translations stay hidden until you ask: a Translate button next to the French shows or hides them.

import { h } from "./dom.js";
import { language } from "./settings.js";

const TAGS = { English: "en", "Chinese (Simplified)": "zh-Hans" }; // so screen readers read each in its own voice

// A translation, hidden until its Translate button is pressed. Nothing when there is no text.
export function hiddenTranslation(text, tag = "span") {
  return text ? h(tag, { class: "tr", hidden: true, lang: TAGS[language()] || "en" }, text) : null;
}

// One button that shows or hides all the translations given to it (a question and its options).
export function translateButton(translations) {
  const targets = translations.filter(Boolean);
  if (!targets.length) return null;
  return h("button", {
    type: "button", class: "link translate", lang: "en", "aria-expanded": "false",
    onclick: (event) => {
      const show = targets[0].hidden;
      for (const target of targets) target.hidden = !show;
      event.currentTarget.textContent = show ? "Hide translation" : "Translate";
      event.currentTarget.setAttribute("aria-expanded", String(show));
    },
  }, "Translate");
}

// What follows one piece of French: its Translate button and its hidden translation.
export function translationOf(text) {
  const translation = hiddenTranslation(text);
  return translation ? [" ", translateButton([translation]), translation] : [];
}
