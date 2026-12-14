// The Today screen: meet today's new words, then practise them together with the reviews that are due.

import { h, fill, count } from "./dom.js";
import { get, post } from "./api.js";
import { speak } from "./speech.js";
import { cardView } from "./card.js";
import { askQuestion } from "./exercises.js";

const MORE_WORDS = 3; // how many extra words "Meet more words" adds

export async function showToday(root, more = 0) {
  const today = await get(`/api/today?more=${more}`);
  const fresh = today.new.length + today.to_prepare.length;
  if (!fresh && !today.review.length) {
    fill(root,
      h("h1", {}, "Done for today"),
      h("p", { class: "lead" }, "Nothing is due. New words unlock as the ones you are learning settle in."),
      h("button", { type: "button", onclick: () => showToday(root, MORE_WORDS) }, `Meet ${MORE_WORDS} more words now`));
    return;
  }
  fill(root,
    h("h1", {}, "Today"),
    h("p", { class: "lead" }, plan(fresh, today.review.length)),
    today.streak > 0 && h("p", { class: "hint" }, `You have practised ${count(today.streak, "day")} in a row.`),
    h("button", { type: "button", class: "primary", onclick: () => runSession(root, today) }, "Start"));
}

async function runSession(root, today) {
  // Cards for starter words are made one after another in the background, while the learner studies.
  // TODO(prototype): tomorrow's cards could be made ahead of time, so a session starts without waiting.
  let chain = Promise.resolve();
  const beingMade = today.to_prepare.map((word) => {
    chain = chain.then(() => post("/api/cards", { word }).catch((error) => ({ problem: error.message, word })));
    return chain;
  });
  const fresh = [...today.new.map((card) => Promise.resolve(card)), ...beingMade];
  const met = [];
  for (const [index, pending] of fresh.entries()) {
    fill(root, h("p", { class: "hint" }, `Preparing new word ${index + 1} of ${fresh.length}. This can take half a minute.`));
    const card = await pending;
    if (card.problem) {
      await pause(root, `No card could be made for “${card.word}”. ${card.problem}`, "Continue without new words");
      break;
    }
    await meet(root, card, index + 1, fresh.length);
    met.push(await post(`/api/cards/${card.id}/met`));
  }
  await practise(root, [...met, ...today.review]);
}

// Shows one new word: picture and sound first, the written word when the learner asks for it.
function meet(root, card, number, total) {
  return new Promise((next) => {
    fill(root,
      h("p", { class: "hint" }, `New word ${number} of ${total}. Look, listen, then show the word.`),
      cardView(card, { hearFirst: true }),
      h("button", { type: "button", class: "primary next", onclick: next }, "Next word"));
    speak(card.french);
  });
}

async function practise(root, cards) {
  if (!cards.length) {
    fill(root, h("h1", {}, "Nothing to practise yet"), h("p", { class: "lead" }, "Try again once a card has been made."));
    return;
  }
  const deck = await get("/api/cards");
  const queue = [...cards];
  const seen = new Set();
  let rightFirstTime = 0;
  while (queue.length) {
    const card = queue.shift();
    const correct = await askQuestion(root, card, deck, queue.length);
    Object.assign(card, await post("/api/review", { card_id: card.id, correct }));
    if (correct && !seen.has(card.id)) rightFirstTime += 1;
    if (!correct) queue.push(card); // a missed word comes back at the end of the session
    seen.add(card.id);
  }
  fill(root,
    h("h1", {}, "Session finished"),
    h("p", { class: "lead" }, `${rightFirstTime} of ${count(seen.size, "word")} right the first time.`),
    h("p", {}, h("a", { href: "#progress" }, "See your progress")));
}

function pause(root, message, label) {
  return new Promise((go) => {
    fill(root, h("p", { class: "heard bad" }, message), h("button", { type: "button", class: "primary", onclick: go }, label));
  });
}

function plan(fresh, reviews) {
  const parts = [];
  if (fresh) parts.push(`${count(fresh, "new word")} to meet`);
  if (reviews) parts.push(`${count(reviews, "word")} to review`);
  return `${parts.join(" and ")}.`;
}
