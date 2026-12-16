// Starts the page: switches between the five screens and shows setup notices.

import { h, fill } from "./dom.js";
import { get } from "./api.js";
import { hasFrenchVoice } from "./speech.js";
import { showToday } from "./session.js";
import { showLookup } from "./lookup.js";
import { showWords } from "./deck.js";
import { showSounds } from "./sounds.js";
import { showProgress } from "./progress.js";

const SCREENS = { today: showToday, lookup: showLookup, words: showWords, sounds: showSounds, progress: showProgress };
const tabs = [...document.querySelectorAll("#tabs button")];

async function open(name) {
  const screen = SCREENS[name] ? name : "today";
  for (const tab of tabs) tab.setAttribute("aria-current", tab.dataset.screen === screen ? "page" : "false");
  if (window.speechSynthesis) speechSynthesis.cancel();
  // Each visit gets its own container, so a screen left half-way cannot draw over the next one.
  const root = h("div", {});
  document.getElementById("screen").replaceChildren(root);
  root.append(h("p", { class: "hint" }, "Loading."));
  try {
    await SCREENS[screen](root);
  } catch (error) {
    fill(root, h("p", { class: "heard bad" }, error.message));
  }
}

async function showNotices() {
  const status = await get("/api/status");
  const notes = [];
  if (status.demo) notes.push("Demo mode: ten ready-made words without photos. Set your Claude API key and restart the server to get real cards.");
  else if (status.contact_missing) notes.push("Put your email in settings.py (CONTACT) and restart, so the Wikimedia picture library accepts the searches.");
  if (hasFrenchVoice() === false) notes.push("This computer has no French voice installed, so words may be read with the wrong accent. Add one in your system's speech settings.");
  const notice = document.getElementById("notice");
  notice.textContent = notes.join(" ");
  notice.hidden = !notes.length;
}

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    if (location.hash === `#${tab.dataset.screen}`) open(tab.dataset.screen);
    else location.hash = tab.dataset.screen;
  });
}
window.addEventListener("hashchange", () => open(location.hash.slice(1)));
if (window.speechSynthesis) speechSynthesis.addEventListener("voiceschanged", showNotices);
open(location.hash.slice(1));
showNotices();
setTimeout(showNotices, 2000); // voices can arrive late; check once more
