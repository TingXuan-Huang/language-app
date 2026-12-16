// Where your things live: your word cards, and your reading and writing tasks, each kept as one
// document in this artifact's database under your own private folder (nobody else who opens the
// artifact can read it, the owner included). Each card also carries its recent answers, spoken
// tries and test results. When the database can't be used in this view, everything lives in
// memory only and is gone when the page closes.

import { use } from "./platform.js";
import { syncedList } from "./synced.js";

const MAX_REVIEWS = 60; // answers kept per card
const MAX_ATTEMPTS = 30; // spoken tries kept per card
const MAX_TESTS = 20; // test results kept per card
const SLOW_MS = 10000; // after this long without an answer, say the words haven't loaded yet

export const state = { saving: false, slow: false, problem: "" };
export const events = new EventTarget(); // "change" when something about saving changes

let cards = syncedList(null, reportProblem);
let reading = syncedList(null, reportProblem);

// Connect to the database and wait for the first confirmed lists.
export async function openStore() {
  const [db, user] = await Promise.all([use("db"), use("user")]);
  const id = user ? await user.id() : null;
  let cardsRef = null;
  let readingRef = null;
  try {
    cardsRef = db && id ? db.collection(`data/users/${id}`) : null;
    readingRef = db && id ? db.collection(`data/users/${id}/reading/items`) : null;
  } catch {
    cardsRef = null;
  }
  if (!cardsRef || !readingRef) {
    changed({ problem: "not_available" });
    return;
  }
  cards = syncedList(cardsRef, reportProblem);
  reading = syncedList(readingRef, reportProblem);
  const timer = setTimeout(() => changed({ slow: true }), SLOW_MS);
  await Promise.all([cards.ready, reading.ready]);
  clearTimeout(timer);
  changed({ saving: !state.problem, slow: false });
}

// ---- Word cards ------------------------------------------------------------------------------

export function listCards() {
  return cards.list().filter((card) => card.french);
}

export function getCard(id) {
  return cards.get(id);
}

// Find a card by its bare word, or by the word that was originally asked for.
export function findCard(word) {
  return listCards().find((card) => card.word === word || card.asked === word) || null;
}

export function addCard(fields) {
  return cards.add({ box: 0, due: null, first_seen: null, homophones: [], reviews: [], attempts: [], tests: [], ...fields });
}

export function updateCard(id, changes) {
  return cards.update(id, changes);
}

export function deleteCard(id) {
  return cards.remove(id);
}

// The changes that add one answer, one spoken try or one test result to a card's history.
export function withReview(card, correct, day) {
  return { reviews: [...(card.reviews || []), { day, ok: correct }].slice(-MAX_REVIEWS) };
}

export function withAttempt(card, heard, ok, day) {
  return { attempts: [...(card.attempts || []), { day, heard, ok, at: Date.now() }].slice(-MAX_ATTEMPTS) };
}

export function withTest(card, said, spelled, day) {
  return { tests: [...(card.tests || []), { day, said, spelled, at: Date.now() }].slice(-MAX_TESTS) };
}

// Every answer given, as {card_id, correct, day}.
export function listReviews() {
  return listCards().flatMap((card) => (card.reviews || []).map((review) => ({ card_id: card.id, correct: review.ok, day: review.day })));
}

// Every spoken try, oldest first, with the card's French and IPA attached.
export function listAttempts() {
  return listCards()
    .flatMap((card) => (card.attempts || []).map((attempt) => ({ ...attempt, card_id: card.id, french: card.french, ipa: card.ipa || "" })))
    .sort((a, b) => a.at - b.at);
}

// Every test result, oldest first, with the card's French attached.
export function listTests() {
  return listCards()
    .flatMap((card) => (card.tests || []).map((test) => ({ ...test, card_id: card.id, french: card.french })))
    .sort((a, b) => a.at - b.at);
}

// ---- Reading and writing tasks ---------------------------------------------------------------

export function listReading() {
  return reading.list();
}

export function getReading(id) {
  return reading.get(id);
}

export function addReading(fields) {
  return reading.add({ done: false, ...fields });
}

export function updateReading(id, changes) {
  return reading.update(id, changes);
}

function reportProblem(code) {
  changed({ problem: code || "write_failed" });
}

function changed(update) {
  Object.assign(state, update);
  events.dispatchEvent(new Event("change"));
}
