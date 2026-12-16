// The screens ask for data by the same addresses the local app's server answers, and this file
// sends each request to the matching function in backend.js. Swapping it for the version that
// calls a real server (the local app's api.js) is all it takes to move the screens back there.

import * as backend from "./backend.js";

const ID = "([\\w.~:@+-]+)";
const ROUTES = [
  ["GET", "/api/status", () => backend.status()],
  ["GET", "/api/today", (_, query) => backend.today(Number(query.get("more")) || 0)],
  ["GET", "/api/cards", () => backend.cards()],
  ["POST", "/api/cards", (_, __, body) => backend.makeCard(body.word)],
  ["DELETE", `/api/cards/${ID}`, ([id]) => backend.deleteCard(id)],
  ["POST", `/api/cards/${ID}/met`, ([id]) => backend.markMet(id)],
  ["POST", `/api/cards/${ID}/redraw`, ([id]) => backend.redraw(id)],
  ["POST", `/api/cards/${ID}/photo`, ([id], __, body) => backend.usePhoto(id, body.file)],
  ["POST", "/api/peek", (_, __, body) => backend.peekWord(body.word)],
  ["POST", "/api/synonyms", (_, __, body) => backend.synonyms(body.french)],
  ["POST", "/api/review", (_, __, body) => backend.review(body.card_id, body.correct)],
  ["POST", "/api/attempts", (_, __, body) => backend.attempt(body.card_id, body.heard)],
  ["GET", "/api/progress", () => backend.progress()],
  ["POST", "/api/coach", () => backend.coach()],
  ["GET", "/api/sounds", () => backend.sounds()],
  ["GET", "/api/test", () => backend.testWords()],
  ["POST", `/api/test/${ID}`, ([id], __, body) => backend.testAnswer(id, body.said, body.spelled)],
  ["GET", "/api/reading", () => backend.readingOverview()],
  ["POST", "/api/reading/next", (_, __, body) => backend.nextTask(body.stage, body.kind)],
  ["GET", `/api/reading/${ID}`, ([id]) => backend.getTask(id)],
  ["POST", `/api/reading/${ID}/answers`, ([id], __, body) => backend.finishReading(id, body.answers)],
  ["POST", `/api/reading/${ID}/writing`, ([id], __, body) => backend.checkWriting(id, body.writing)],
  ["POST", "/api/books", () => backend.findBooks()],
  ["POST", `/api/books/${ID}/(\\d+)`, ([id, index]) => backend.bookPassage(id, index)],
].map(([method, path, handler]) => [method, new RegExp(`^${path}$`), handler]);

async function call(method, path, body) {
  const url = new URL(path, "https://imagier.invalid");
  for (const [verb, pattern, handler] of ROUTES) {
    const match = verb === method && url.pathname.match(pattern);
    if (match) return handler(match.slice(1), url.searchParams, body || {});
  }
  throw new Error(`Unknown request: ${method} ${url.pathname}`);
}

export const get = (path) => call("GET", path);
export const post = (path, body = {}) => call("POST", path, body);
export const remove = (path) => call("DELETE", path);
