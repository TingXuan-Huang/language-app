// Starts the page: loads your words, switches between the five screens and shows notices.

import { h, fill } from "./dom.js";
import { get } from "./api.js";
import * as backend from "./backend.js";
import { events as storeEvents } from "./store.js";
import { hasFrenchVoice, stopSpeaking } from "./speech.js";
import { LANGUAGES, language, setLanguage } from "./settings.js";
import { keepAcrossReloads } from "./hot.js";
import { showToday } from "./session.js";
import { showTest } from "./quiz.js";
import { showReading } from "./reading.js";
import { showLookup } from "./lookup.js";
import { showWords } from "./deck.js";
import { showSounds } from "./sounds.js";
import { showProgress } from "./progress.js";
import { closePeek } from "./peek.js";

const SCREENS = { today: showToday, test: showTest, reading: showReading, lookup: showLookup, words: showWords, sounds: showSounds, progress: showProgress };
const PROBLEMS = {
  not_available: "Your words aren't being saved in this view, so they will be gone when the page closes. Open the artifact signed in to Claude to keep them.",
  quota_exceeded: "The artifact's database is full, so new changes can't be saved.",
};
const tabs = [...document.querySelectorAll("#tabs button")];
let started = false;

async function open(name) {
  const screen = SCREENS[name] ? name : "today";
  for (const tab of tabs) tab.setAttribute("aria-current", tab.dataset.screen === screen ? "page" : "false");
  if (!started) return;
  stopSpeaking();
  closePeek();
  // Each visit gets its own container, so a screen left half-way cannot draw over the next one.
  const root = h("div", {});
  document.getElementById("screen").replaceChildren(root);
  root.append(h("p", { class: "hint" }, "Loading."));
  try {
    await SCREENS[screen](root);
  } catch (error) {
    fill(root, h("p", { class: "heard bad" }, error?.message || "Something went wrong on this screen."));
  }
}

async function showNotices() {
  const status = await get("/api/status");
  const notes = [];
  if (status.slow) notes.push("Your saved words haven't loaded yet: the database isn't answering. Still trying.");
  if (status.problem) notes.push(PROBLEMS[status.problem] || "A change couldn't be saved. It will be tried again with your next answer.");
  if (status.demo) notes.push("Claude can't be used from this view, so this is demo mode: ten ready-made words with emoji pictures.");
  if (hasFrenchVoice() === false) notes.push("No French voice is available here, so words may be read with the wrong accent.");
  const notice = document.getElementById("notice");
  notice.textContent = notes.join(" ");
  notice.hidden = !notes.length;
}

function languagePicker() {
  const select = h("select", { id: "language", "aria-label": "Language for translations and tips" },
    ...LANGUAGES.map((option) => h("option", { value: option.value }, option.label)));
  select.value = language();
  select.addEventListener("change", () => setLanguage(select.value));
  return h("label", { class: "language", for: "language" }, "Translations ", select);
}

function boot() {
  document.getElementById("tabs").append(languagePicker());
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      if (location.hash === `#${tab.dataset.screen}`) open(tab.dataset.screen);
      else location.hash = tab.dataset.screen;
    });
  }
  window.addEventListener("hashchange", () => open(location.hash.slice(1)));
  storeEvents.addEventListener("change", showNotices);
  open(location.hash.slice(1));
  backend.start().catch(() => {}).then(() => {
    started = true;
    open(location.hash.slice(1));
    showNotices();
    setTimeout(showNotices, 2000); // the browser's voices can arrive late
  });
}

keepAcrossReloads(boot);
