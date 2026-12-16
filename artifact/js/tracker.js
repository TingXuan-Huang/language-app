// The tracker: turns the cards and the answers given into a picture of how well the words are known.

import { addDays, levelName, newWordSlots, streak, LEARNING_LIMIT, NEW_PER_DAY } from "./schedule.js";

const RECENT_DAYS = 7; // window for accuracy and "hardest words"
const HARDEST_COUNT = 5;

export function summarize(cards, reviews, today) {
  const levels = { new: 0, learning: 0, familiar: 0, known: 0 };
  for (const card of cards) levels[levelName(card.box)] += 1;
  const since = addDays(today, -(RECENT_DAYS - 1));
  const recent = reviews.filter((review) => review.day >= since);
  return {
    levels,
    words_met: cards.length - levels.new,
    accuracy: recent.length ? recent.filter((review) => review.correct).length / recent.length : null,
    streak: streak(reviews.map((review) => review.day), today),
    hardest: hardest(cards, recent),
    new_slots_today: newWordSlots(cards, today),
    new_per_day: NEW_PER_DAY,
    learning_limit: LEARNING_LIMIT,
  };
}

// The words answered wrong most often in the given reviews.
function hardest(cards, reviews) {
  const misses = new Map();
  for (const review of reviews) {
    if (!review.correct) misses.set(review.card_id, (misses.get(review.card_id) || 0) + 1);
  }
  const french = new Map(cards.map((card) => [card.id, card.french]));
  return [...misses].filter(([id]) => french.has(id)).sort((a, b) => b[1] - a[1]).slice(0, HARDEST_COUNT)
    .map(([id, count]) => ({ id, french: french.get(id), misses: count }));
}
