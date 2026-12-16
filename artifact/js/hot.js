// What the page keeps when it reloads for a new version: the word being typed in Look up, and
// writing in progress. Saved answers, cards and tasks are in the database already.

const MAX_DRAFT_CHARS = 5000;

export const kept = { lookup: "", writing: {} }; // writing: task id -> unsent text

export function keepAcrossReloads(start) {
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ lookup: kept.lookup, writing: kept.writing }));
  const begin = (data) => {
    kept.lookup = typeof data?.lookup === "string" ? data.lookup : "";
    for (const [id, text] of Object.entries(data?.writing || {})) {
      if (typeof text === "string") kept.writing[id] = text.slice(0, MAX_DRAFT_CHARS);
    }
    start();
  };
  if (hot?.ready) hot.ready(begin);
  else begin(hot?.data ?? {});
}
