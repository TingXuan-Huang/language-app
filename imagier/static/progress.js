// The Progress screen: how well the words are known, and which sounds the mic keeps mishearing.

import { h, fill, count } from "./dom.js";
import { get, post } from "./api.js";

const WEAK = 0.6; // a sound heard right less often than this gets its tip shown
const LEVELS = ["learning", "familiar", "known"];

export async function showProgress(root) {
  const [report, guide] = await Promise.all([get("/api/progress"), get("/api/sounds")]);
  const accuracy = report.accuracy == null ? "" : ` ${Math.round(report.accuracy * 100)}% of your answers were right over the last 7 days.`;
  fill(root,
    h("h1", {}, "Progress"),
    h("p", { class: "lead" }, `${count(report.words_met, "word")} met, ${report.levels.known} known. ${count(report.streak, "day")} in a row.${accuracy}`),
    levelBar(report.levels),
    h("p", {}, `New words left for today: ${report.new_slots_today}. You get up to ${report.new_per_day} a day, fewer while many words are still in “learning”, and none once ${report.learning_limit} are.`),
    report.hardest.length > 0 && h("p", {}, "Words that slipped most this week: ",
      report.hardest.map((word) => `${word.french} (${word.misses})`).join(", "), "."),
    h("h2", {}, "Pronunciation"),
    ...pronunciation(report, guide));
}

function levelBar(levels) {
  const met = LEVELS.reduce((sum, level) => sum + levels[level], 0);
  if (!met) return h("p", { class: "hint" }, "Your words will show up here after your first session.");
  return h("div", {},
    h("div", { class: "level-bar", role: "img", "aria-label": LEVELS.map((level) => `${levels[level]} ${level}`).join(", ") },
      ...LEVELS.filter((level) => levels[level]).map((level) => h("span", { class: level, style: `flex-grow: ${levels[level]}` }, String(levels[level])))),
    h("p", { class: "hint" }, LEVELS.map((level) => `${levels[level]} ${level}`).join(", "), levels.new ? `, ${levels.new} waiting to be met` : ""));
}

function pronunciation(report, guide) {
  if (!report.spoken) {
    return [h("p", {}, "Use “Say it” on your cards. This page then shows which sounds are heard wrong most often.")];
  }
  const tips = Object.fromEntries(guide.map((sound) => [sound.id, sound.how]));
  const rows = report.sounds.map((sound) => {
    const weak = sound.ok / sound.tries < WEAK;
    return h("tr", { class: weak ? "weak" : "" },
      h("td", {}, h("a", { href: "#sounds" }, sound.name), weak && h("p", { class: "say-it" }, tips[sound.id])),
      h("td", {}, `${sound.ok} of ${sound.tries}`));
  });
  const note = h("p", { class: "coach-note" });
  const askCoach = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    note.textContent = "The coach is reading your results.";
    try {
      note.textContent = (await post("/api/coach")).note;
    } catch (error) {
      note.textContent = error.message;
    }
    button.disabled = false;
  };
  return [
    h("p", { class: "hint" }, `${report.spoken} spoken ${report.spoken === 1 ? "try" : "tries"} so far. The browser reports which words it understood, not how each sound was made, so read this as a pointer to what to practise.`),
    rows.length > 0
      ? h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Sound, weakest first"), h("th", {}, "Words heard right"))), h("tbody", {}, ...rows))
      : h("p", {}, "Not enough tries yet to judge single sounds. A sound needs three spoken tries."),
    report.misses.length > 0 && h("div", {},
      h("h3", {}, "Recently misheard"),
      h("ul", { class: "misses" }, ...report.misses.map((miss) =>
        h("li", {}, h("span", { lang: "fr" }, miss.french), " was heard as ", h("span", { lang: "fr" }, `“${miss.heard}”`),
          miss.times > 1 && ` (${miss.times} times)`)))),
    h("button", { type: "button", onclick: askCoach }, "Ask the coach what is going wrong"),
    note,
  ];
}
