// A list of documents kept in step with one collection of the artifact's database: read live,
// written one change at a time per document. Given no collection, it lives in memory only.
// store.js keeps two of these: your word cards, and your reading and writing tasks.

export function syncedList(collection, onProblem) {
  let items = new Map();
  let localCount = 0;
  const writing = new Map(); // document id -> its last write

  const ready = !collection ? Promise.resolve() : new Promise((resolve) => {
    collection.onSnapshot((snap) => {
      items = new Map(snap.docs.filter((doc) => doc.exists)
        .map((doc) => [doc.id, { ...structuredClone(doc.data()), id: doc.id }]));
      if (!snap.metadata.fromCache) resolve();
    }, (error) => {
      collection = null; // keep working in memory with what was loaded
      onProblem(error.code);
      resolve();
    });
  });

  const copy = (item) => (item ? structuredClone(item) : null);

  function list() {
    return [...items.values()].sort((a, b) => (a.created ?? 0) - (b.created ?? 0)).map(copy);
  }

  function get(id) {
    return copy(items.get(id));
  }

  async function add(fields) {
    const id = collection ? collection.doc().id : `local-${(localCount += 1)}`;
    items.set(id, { created: Date.now(), ...fields, id });
    await save(id, true);
    return get(id);
  }

  async function update(id, changes) {
    const item = items.get(id);
    if (!item) throw new Error("That item is no longer saved.");
    items.set(id, { ...item, ...changes });
    await save(id, false);
    return get(id);
  }

  async function remove(id) {
    items.delete(id);
    if (collection) await inTurn(id, () => collection.doc(id).delete()).catch((error) => onProblem(error?.code));
  }

  // A new item that can't be saved is worth stopping for; a failed update is reported and the app carries on.
  function save(id, mustSucceed) {
    if (!collection) return Promise.resolve();
    const write = inTurn(id, () => {
      const item = items.get(id);
      if (!item) return undefined;
      const { id: _, ...body } = item;
      return collection.doc(id).set(body);
    });
    if (!mustSucceed) return write.catch((error) => onProblem(error?.code || "write_failed"));
    return write.catch((error) => {
      items.delete(id);
      onProblem(error?.code || "write_failed");
      throw new Error(error?.code === "quota_exceeded"
        ? "Your storage in this artifact is full, so this couldn't be saved."
        : "That couldn't be saved. Try again.");
    });
  }

  function inTurn(id, write) {
    const next = (writing.get(id) || Promise.resolve()).catch(() => {}).then(write);
    writing.set(id, next);
    return next;
  }

  return { ready, list, get, add, update, remove };
}
