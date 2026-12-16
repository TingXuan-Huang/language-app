// What the local app's server did, done inside the page: today's session, making cards, recording
// answers, spoken tries and tests, reading and writing tasks, and the progress report. The first
// functions follow server.py's routes, so the two versions stay easy to compare.

import * as agent from "./agent.js";
import * as tutor from "./tutor.js";
import { claudeAvailable } from "./claude.js";
import { stageReport } from "./levels.js";
import * as store from "./store.js";
import { DEMO_CARDS, SOUNDS, STARTER_WORDS } from "./data.js";
import { canUploadPhotos, uploadPhoto } from "./picture.js";
import { isMatch, recentMisses, soundStats } from "./pronunciation.js";
import { addDays, dayString, levelName, newWordSlots, nextReview, pickSession, streak } from "./schedule.js";
import { initSpeech } from "./speech.js";
import { language } from "./settings.js";
import { summarize } from "./tracker.js";
import { bareWord } from "./words.js";

export function start() {
  return Promise.all([store.openStore(), initSpeech()]);
}

export async function status() {
  return {
    demo: !(await claudeAvailable()),
    saving: store.state.saving,
    slow: store.state.slow,
    problem: store.state.problem,
    can_upload: await canUploadPhotos(),
    language: language(),
  };
}

// Today's session: reviews that are due, new cards to meet, and starter words still to be made into cards.
export function today(more = 0) {
  const day = dayString();
  const cards = store.listCards();
  const slots = newWordSlots(cards, day) + more;
  const session = pickSession(cards, day, slots);
  const known = new Set(cards.flatMap((card) => [card.word, card.asked]));
  const toPrepare = STARTER_WORDS.filter((word) => !known.has(bareWord(word)))
    .slice(0, Math.max(0, slots - session.new.length));
  const practiceDays = store.listReviews().map((review) => review.day);
  return { ...session, to_prepare: toPrepare, streak: streak(practiceDays, day) };
}

export function cards() {
  return store.listCards().map(withLevel);
}

// Look up a word: its card, made first (by Claude, or from the demo set) if it is new.
export async function makeCard(word) {
  const asked = String(word ?? "").trim();
  if (!asked) throw new Error("Type a word first.");
  const known = store.findCard(bareWord(asked));
  if (known) return withLevel(known);
  const key = bareWord(asked);
  const made = peeks.has(key) ? await peeks.get(key)
    : (await claudeAvailable()) ? await agent.makeCard(asked, language()) : demoCard(asked);
  peeks.delete(key);
  const same = store.findCard(made.word); // "apple" and "pomme" lead to the same card
  return withLevel(same || await store.addCard(made));
}

const peeks = new Map(); // bare word -> a card made for a tapped word, not saved until it is added

// A tapped word's card: the saved one if it is among your words, else one made now and kept
// unsaved, so adding it later needs no second call to Claude.
export async function peekWord(word) {
  const asked = String(word ?? "").trim();
  if (!asked) throw new Error("No word was chosen.");
  const known = store.findCard(bareWord(asked));
  if (known) return { ...withLevel(known), saved: true };
  const key = bareWord(asked);
  if (!peeks.has(key)) {
    const made = (async () => ((await claudeAvailable()) ? agent.makeCard(asked, language()) : demoCard(asked)))();
    made.catch(() => peeks.delete(key));
    peeks.set(key, made);
  }
  const card = await peeks.get(key);
  const same = store.findCard(card.word);
  return same ? { ...withLevel(same), saved: true } : { ...card, saved: false };
}

// Synonyms for a word, kept on its card once found.
export async function synonyms(french) {
  const card = store.findCard(bareWord(french));
  if (Array.isArray(card?.synonyms)) return card.synonyms;
  if (!(await claudeAvailable())) throw new Error("Synonyms need Claude, which this view can't use.");
  const list = await agent.synonymsFor(String(french ?? ""));
  if (card) await store.updateCard(card.id, { synonyms: list });
  return list;
}

export async function deleteCard(id) {
  await store.deleteCard(id);
  return { deleted: id };
}

// The learner has just been shown this new word: it enters box 1 and is practised today.
export async function markMet(id) {
  const day = dayString();
  return withLevel(await store.updateCard(id, { box: 1, due: day, first_seen: day }));
}

export async function redraw(id) {
  const card = needCard(id);
  if (!(await claudeAvailable())) throw new Error("Claude can't draw from this view.");
  return withLevel(await store.updateCard(id, { svg: await agent.redraw(card), photo_id: null }));
}

export async function usePhoto(id, file) {
  needCard(id);
  return withLevel(await store.updateCard(id, { photo_id: await uploadPhoto(file) }));
}

// Record an exercise answer and reschedule the card.
export async function review(id, correct) {
  const card = needCard(id);
  const day = dayString();
  const { box, due } = nextReview(card.box, Boolean(correct), day);
  return withLevel(await store.updateCard(id, { box, due, ...store.withReview(card, Boolean(correct), day) }));
}

// Judge what the mic heard for a card, and keep it for the pronunciation analysis.
export async function attempt(id, heard) {
  const card = needCard(id);
  const phrases = (heard || []).map(String).filter((phrase) => phrase.trim());
  if (!phrases.length) return { ok: false, heard: "" };
  const ok = isMatch(card, phrases);
  await store.updateCard(id, store.withAttempt(card, phrases, ok, dayString()));
  return { ok, heard: phrases[0] };
}

export function progress() {
  const attempts = store.listAttempts();
  const cards = store.listCards();
  return {
    ...summarize(cards, store.listReviews(), dayString()),
    spoken: attempts.length,
    sounds: soundStats(attempts, SOUNDS),
    misses: recentMisses(attempts),
    tests: testSummary(store.listTests()),
    reading: stageReport(cards.filter((card) => card.box >= 1).length, store.listReading()),
  };
}

// Claude's reading of the recent mishearings.
export async function coach() {
  const attempts = store.listAttempts();
  const misses = recentMisses(attempts);
  if (!misses.length) return { note: "Nothing has been misheard yet. Use “Say it” on a few words first." };
  if (!(await claudeAvailable())) return { note: "The coach needs Claude, which this view can't use." };
  return { note: await agent.coachNote(misses, soundStats(attempts, SOUNDS), language()) };
}

export function sounds() {
  return SOUNDS;
}

function needCard(id) {
  const card = store.getCard(id);
  if (!card) throw new Error("That word is no longer saved.");
  return card;
}

function withLevel(card) {
  return { ...card, level: levelName(card.box) };
}

function demoCard(word) {
  const wanted = bareWord(word);
  const card = DEMO_CARDS.find((option) => bareWord(option.french) === wanted);
  if (!card) {
    const known = DEMO_CARDS.map((option) => option.french).join(", ");
    throw new Error(`Without Claude, only these demo words work: ${known}.`);
  }
  return { ...card, word: bareWord(card.french), asked: wanted, svg: null };
}

// ---- Test: say the word, then spell it ---------------------------------------------------------

const TEST_SIZE = 10;
const MISSPELLED_COUNT = 5;

// Up to ten words already met: those missed last time first, then never tested, then the rest.
export function testWords() {
  const rank = (card) => {
    const last = (card.tests || []).at(-1);
    if (!last) return 1;
    return !last.spelled || last.said === false ? 0 : 2;
  };
  return store.listCards().filter((card) => card.box >= 1)
    .sort((a, b) => rank(a) - rank(b) || a.box - b.box)
    .slice(0, TEST_SIZE).map(withLevel);
}

// Record one test word: said is true, false, or null when it couldn't be checked. A word spelled
// wrong comes back in tomorrow's session.
export async function testAnswer(id, said, spelled) {
  const card = needCard(id);
  const day = dayString();
  const tomorrow = addDays(day, 1);
  const changes = store.withTest(card, said === null || said === undefined ? null : Boolean(said), Boolean(spelled), day);
  if (!spelled && (!card.due || card.due > tomorrow)) changes.due = tomorrow;
  return withLevel(await store.updateCard(id, changes));
}

function testSummary(tests) {
  if (!tests.length) return null;
  const day = tests.at(-1).day;
  const last = tests.filter((test) => test.day === day);
  const misses = new Map();
  for (const test of tests) if (!test.spelled) misses.set(test.french, (misses.get(test.french) || 0) + 1);
  return {
    day,
    words: last.length,
    said: last.filter((test) => test.said === true).length,
    said_checked: last.filter((test) => test.said !== null).length,
    spelled: last.filter((test) => test.spelled).length,
    misspelled: [...misses].sort((a, b) => b[1] - a[1]).slice(0, MISSPELLED_COUNT).map(([french, count]) => ({ french, count })),
  };
}

// ---- Read & write: one task at a time, made by Claude when needed -----------------------------

const RECENT_TASKS = 8; // earlier tasks shown to Claude so it doesn't repeat itself
const making = new Map(); // "stage:kind" -> the task Claude is making now, so it is never made twice
const translating = new Map(); // task id -> its French version being made, so it is asked for once

export function readingOverview() {
  const items = store.listReading();
  const met = store.listCards().filter((card) => card.box >= 1).length;
  return {
    ...stageReport(met, items),
    met,
    book_lists: items.filter((item) => item.kind === "books").reverse(),
    history: items.filter((item) => item.done && item.kind !== "books").slice(-10).reverse(),
  };
}

// The next task of a kind ("read" or "write") for a stage: one already waiting, else a new one.
export async function nextTask(stage, kind) {
  const waiting = waitingTask(Number(stage), kind);
  if (waiting) return inFrench(waiting);
  await needClaude();
  return makeTask(Number(stage), kind);
}

export async function getTask(id) {
  const task = store.getReading(id);
  if (!task) throw new Error("That task is no longer saved.");
  return task;
}

// Check the answers to a reading task. Multiple choice is checked here; Claude judges open answers.
export async function finishReading(id, answers) {
  const task = await getTask(id);
  const given = task.questions.map((_, index) => String(answers?.[index] ?? ""));
  const results = task.questions.map((q, index) => (q.type === "choice"
    ? { index, ok: Number(given[index]) === q.answer && given[index] !== "", feedback: q.explain, feedback_tr: q.explain_tr } : null));
  if (task.questions.some((q) => q.type === "open")) {
    await needClaude();
    for (const graded of await tutor.gradeOpenAnswers(task, given, learner(task.stage))) results[graded.index] = graded;
  }
  const score = Math.round((100 * results.filter((result) => result.ok).length) / results.length);
  const saved = await store.updateReading(id, { done: true, answers: given, results, score, finished: Date.now() });
  prepareNext(task.stage, "read");
  return saved;
}

// Claude's correction of a writing task. Writing again replaces the earlier correction.
export async function checkWriting(id, writing) {
  const task = await getTask(id);
  const text = String(writing ?? "").trim();
  if (!text) throw new Error("Write something first.");
  await needClaude();
  const feedback = await tutor.gradeWriting(task, text, learner(task.stage));
  const saved = await store.updateReading(id, { done: true, writing: text, feedback, score: feedback.score, finished: Date.now() });
  prepareNext(task.stage, "write");
  return saved;
}

export async function findBooks() {
  await needClaude();
  const { books, searched } = await tutor.suggestBooks(learner(3));
  return store.addReading({ kind: "books", stage: 3, books, searched, done: true });
}

// A passage from one of the suggested books (only books in the public domain offer this).
export async function bookPassage(listId, index) {
  const book = (await getTask(listId)).books?.[Number(index)];
  if (!book) throw new Error("That book is no longer in the list.");
  await needClaude();
  const made = await tutor.makeReading(3, learner(3), book);
  return store.addReading({ kind: "read", stage: 3, ...made });
}

// A task made before tasks came in French gets its French version the first time it is opened,
// saved over the old wording. If Claude can't do it now, the task shows as it is, with a note.
async function inFrench(task) {
  if (task.french || !(await claudeAvailable())) return task;
  if (!translating.has(task.id)) {
    const made = tutor.inFrench(task, learner(task.stage)).then((fields) => store.updateReading(task.id, fields));
    translating.set(task.id, made.finally(() => translating.delete(task.id)));
  }
  try {
    return await translating.get(task.id);
  } catch (error) {
    return { ...task, note: `This task was made before tasks came in French, and Claude couldn't change it just now, so parts may be in English. ${error.message}` };
  }
}

function waitingTask(stage, kind) {
  return store.listReading().find((item) => item.stage === stage && item.kind === kind && !item.done) || null;
}

function makeTask(stage, kind) {
  const key = `${stage}:${kind}`;
  if (!making.has(key)) {
    const made = kind === "read" ? tutor.makeReading(stage, learner(stage)) : tutor.makeWriting(stage, learner(stage));
    making.set(key, made.then((fields) => store.addReading({ kind, stage, ...fields })).finally(() => making.delete(key)));
  }
  return making.get(key);
}

// After a task is finished, quietly prepare the next one of the same kind, so it is ready next time.
function prepareNext(stage, kind) {
  if (waitingTask(stage, kind) || making.has(`${stage}:${kind}`)) return;
  claudeAvailable().then((ok) => ok && makeTask(stage, kind).catch(() => {}));
}

async function needClaude() {
  if (!(await claudeAvailable())) throw new Error("Reading and writing need Claude, which this view can't use.");
}

// What Claude is told about the learner: their language, their words, and what came before.
function learner(stage) {
  const cards = store.listCards();
  const items = store.listReading();
  return {
    language: language(),
    met: cards.filter((card) => card.box >= 1).length,
    known: cards.filter((card) => card.box >= 3).map((card) => card.french).slice(-150),
    learning: cards.filter((card) => card.box >= 1 && card.box < 3).map((card) => card.french).slice(-80),
    recent: items.filter((item) => item.stage === stage && item.kind !== "books").slice(-RECENT_TASKS)
      .map((item) => item.title || (item.text_fr || item.prompt || "").slice(0, 60)),
    books: items.filter((item) => item.kind === "books").flatMap((item) => item.books.map((book) => `${book.title} (${book.author})`)),
  };
}
