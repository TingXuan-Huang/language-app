// The Sounds screen: French sounds from zero, each with words to tap and hear.

import { h, fill } from "./dom.js";
import { get } from "./api.js";
import { speak } from "./speech.js";

export async function showSounds(root) {
  const sounds = await get("/api/sounds");
  const slow = h("input", { type: "checkbox", id: "slow" });
  const entry = (sound) => h("section", { class: "sound-entry", id: `sound-${sound.id}` },
    h("h3", {}, sound.name, sound.spelled && h("span", { class: "spelled" }, ` written ${sound.spelled}`)),
    h("p", {}, sound.how),
    sound.note && h("p", { class: "say-it" }, sound.note),
    h("div", { class: "examples" }, ...sound.examples.map((example) =>
      h("button", { type: "button", class: "example-word", onclick: () => speak(example.french, slow.checked) },
        h("span", { class: "fr", lang: "fr" }, example.french),
        h("span", { class: "ipa" }, `/${example.ipa}/`),
        h("span", { class: "gloss" }, example.english)))));
  const groups = [...new Set(sounds.map((sound) => sound.group))];
  fill(root,
    h("h1", {}, "French sounds"),
    h("p", { class: "lead" }, "Tap a word to hear it. Start here before your first words, and come back whenever a sound gives you trouble."),
    h("p", {}, slow, h("label", { for: "slow" }, " Play slowly")),
    ...groups.flatMap((group) => [h("h2", {}, group), ...sounds.filter((sound) => sound.group === group).map(entry)]));
}
