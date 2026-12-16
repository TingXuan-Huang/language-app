// The four reading-and-writing stages, and which one suits the learner now.
// A stage is recommended once enough words are met and the stage before it is going well.
// Every stage stays open to try; the recommendation only picks where the screen starts.

export const STAGES = [
  { id: 1, name: "Sentences", read: "Read one short sentence and answer questions about it.", write: "Write one sentence of your own." },
  { id: 2, name: "Paragraphs", read: "Short texts like the reading part of a beginner's French exam (DELF A1).", write: "Write a short message of a few sentences." },
  { id: 3, name: "Books", read: "Passages from classic French books that are free to read, with a word list.", write: "Write a few sentences about what you read.", books: true },
  { id: 4, name: "Open writing", read: "Longer passages from classic French books.", write: "Write freely on a topic, then Claude corrects and explains." },
];

// What it takes for each stage after the first to be recommended.
export const NEEDS = {
  2: { words: 40, tasks: 6, score: 70 },
  3: { words: 120, tasks: 6, score: 70 },
  4: { words: 250, tasks: 6, score: 70 },
};

// Per stage: tasks done and their average score; plus the stage recommended now.
export function stageReport(wordsMet, items) {
  const stages = STAGES.map((stage) => {
    const done = items.filter((item) => item.stage === stage.id && item.done && item.kind !== "books");
    const average = done.length ? Math.round(done.reduce((sum, item) => sum + (item.score ?? 0), 0) / done.length) : null;
    return { ...stage, done: done.length, average, needs: NEEDS[stage.id] || null };
  });
  let level = 1;
  for (const stage of stages.slice(1)) {
    const before = stages[stage.id - 2];
    const need = stage.needs;
    if (wordsMet >= need.words && before.done >= need.tasks && (before.average ?? 0) >= need.score) level = stage.id;
    else break;
  }
  return { level, stages: stages.map((stage) => ({ ...stage, recommended: stage.id <= level })) };
}
