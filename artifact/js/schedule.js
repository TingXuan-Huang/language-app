// Spaced-repetition rules: when a word comes back, and how many new words today can take.
// A card's box says how well it is known: 0 = not met yet, 1-2 = learning, 3-4 = familiar,
// 5 = known. A right answer moves it up a box and pushes the next review further away;
// a wrong answer sends it back to box 1, due tomorrow.

export const INTERVAL_DAYS = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 }; // box -> days until the next review
export const TOP_BOX = 5;
export const NEW_PER_DAY = 5; // new words met per day, at most
export const LEARNING_LIMIT = 10; // new words pause while this many are still in "learning"
export const REVIEW_LIMIT = 30; // reviews in one session, at most

// "2026-12-16" for the viewer's own date (never toISOString, which is UTC).
export function dayString(date = new Date()) {
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(day, days) {
  const [year, month, date] = day.split("-").map(Number);
  return dayString(new Date(year, month - 1, date + days));
}

export function levelName(box) {
  if (box === 0) return "new";
  if (box <= 2) return "learning";
  if (box <= 4) return "familiar";
  return "known";
}

// After an answer: the new box and the day the word is due again.
export function nextReview(box, correct, day) {
  if (!correct) return { box: 1, due: addDays(day, 1) };
  const from = Math.max(box, 1);
  return { box: Math.min(from + 1, TOP_BOX), due: addDays(day, INTERVAL_DAYS[from]) };
}

// How many new words may be met today: fewer while many words are still shaky.
export function newWordSlots(cards, day, newPerDay = NEW_PER_DAY, learningLimit = LEARNING_LIMIT) {
  const metToday = cards.filter((card) => card.first_seen === day).length;
  const learning = cards.filter((card) => levelName(card.box) === "learning").length;
  return Math.max(0, Math.min(newPerDay - metToday, learningLimit - learning));
}

// Today's work: reviews that are due (most overdue first) and up to `slots` unmet cards.
export function pickSession(cards, day, slots) {
  const due = cards.filter((card) => card.box >= 1 && card.due <= day)
    .sort((a, b) => a.due.localeCompare(b.due) || a.box - b.box);
  const unmet = cards.filter((card) => card.box === 0);
  return { review: due.slice(0, REVIEW_LIMIT), new: unmet.slice(0, Math.max(0, slots)) };
}

// Days in a row with practice, ending today (or yesterday if today has none yet).
export function streak(practiceDays, today) {
  const days = new Set(practiceDays);
  let day = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(day)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}
