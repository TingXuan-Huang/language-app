// Test stand-in for Claude's artifact platform (window.claude.use), injected before the page loads.
// Options come from window.__fake = {sample, db, tts, dictation, assets} (all on by default).
// window.__answers(prompt), when set, can answer a call to Claude before the canned answers below.
// Records what the page asked for in window.__log; database documents persist in localStorage.
(() => {
  const opts = Object.assign({ sample: true, db: true, user: true, tts: true, dictation: true, assets: true }, window.__fake || {});
  const log = (window.__log = { sample: [], spoken: [], writes: 0 });
  const KEY = "fake-db";
  const docs = new Map(JSON.parse(localStorage.getItem(KEY) || "[]"));
  const persist = () => localStorage.setItem(KEY, JSON.stringify([...docs]));
  const freeze = (o) => { Object.freeze(o); for (const v of Object.values(o)) if (v && typeof v === "object") freeze(v); return o; };
  const listeners = [];

  function snapshotOf(path) {
    const depth = path.split("/").length + 1;
    const list = [...docs].filter(([p]) => p.startsWith(path + "/") && p.split("/").length === depth)
      .map(([p, body]) => ({ id: p.split("/").pop(), exists: true, data: () => freeze(structuredClone(body)), metadata: { fromCache: false, hasPendingWrites: false } }));
    return { docs: list, size: list.length, empty: !list.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function emit(path) { for (const l of listeners) if (l.path === path) setTimeout(() => l.next(snapshotOf(path)), 5); }
  function docRef(collectionPath, id) {
    const path = `${collectionPath}/${id}`;
    return {
      id, path,
      async set(body) {
        log.writes += 1;
        if (window.__failNextWrite) { window.__failNextWrite = false; throw { code: "quota_exceeded", message: "full" }; }
        if (typeof body !== "object" || Array.isArray(body)) throw { code: "invalid_argument", message: "not an object" };
        if (JSON.stringify(body).length > 256 * 1024) throw { code: "invalid_argument", message: "too big" };
        docs.set(path, structuredClone(body)); persist(); emit(collectionPath);
      },
      async delete() { docs.delete(path); persist(); emit(collectionPath); },
    };
  }
  const db = {
    collection(path) {
      if (path.split("/").length % 2 === 0) throw new TypeError("collection path needs an odd number of segments");
      let n = 0;
      return {
        path,
        doc: (id) => docRef(path, id || `doc${Date.now().toString(36)}${(n += 1)}`),
        onSnapshot(next, error) {
          const l = { path, next, error }; listeners.push(l);
          setTimeout(() => next(snapshotOf(path)), window.__dbDelay || 20);
          return () => {};
        },
      };
    },
    doc() { throw new Error("not used"); },
  };

  // ---- sample: plays Claude, using the demo cards' content and simple drawings -------------
  const COLORS = ["#e8a33d", "#6c8fd1", "#d94141", "#3fa7d6", "#8bc34a", "#c06c84", "#f6c445", "#a0522d", "#7e57c2", "#26a69a", "#ef6c00", "#5c6bc0"];
  const WORDS = { chat: ["le chat", "noun", "m", "lə ʃa", "the cat", ["chats"], "🐱"], chien: ["le chien", "noun", "m", "lə ʃjɛ̃", "the dog", ["chiens"], "🐶"],
    pomme: ["la pomme", "noun", "f", "la pɔm", "the apple", ["pommes", "paume"], "🍎"], apple: ["la pomme", "noun", "f", "la pɔm", "the apple", ["pommes", "paume"], "🍎"],
    eau: ["l'eau", "noun", "f", "lo", "the water", ["eaux", "au", "haut"], "💧"], manger: ["manger", "verb", "", "mɑ̃ʒe", "to eat", ["mangé", "mangez"], "🍽️"],
    soleil: ["le soleil", "noun", "m", "lə sɔlɛj", "the sun", ["soleils"], "☀️"], maison: ["la maison", "noun", "f", "la mɛzɔ̃", "the house", [], "🏠"],
    pain: ["le pain", "noun", "m", "lə pɛ̃", "the bread", ["pains", "pin"], "🍞"] };
  const colorOf = (word) => COLORS[Object.keys(WORDS).indexOf(word) % COLORS.length];
  // A drawing with things the page must strip out: no xmlns, a script, text, an outside link, an event handler.
  const drawing = (word, color) => `<svg viewBox="0 0 400 300" onload="alert(1)"><script>alert(2)</script><rect width="400" height="300" fill="#fbf7ea"/>`
    + `<circle cx="200" cy="150" r="95" fill="${color}" stroke="#2b2b2b" stroke-width="6"/><text x="20" y="40">${word}</text>`
    + `<a href="https://example.com/x"><rect x="10" y="10" width="20" height="20" fill="red"/></a><image href="https://example.com/p.png" width="10" height="10"/></svg>`;
  const bare = (text) => text.toLowerCase().replace(/^(le |la |les |l'|un |une )/, "").trim();

  async function sampleJson(prompt, options = {}) {
    log.sample.push({ kind: "json", prompt, options: { ...options, images: options.images ? options.images.length : 0 } });
    await new Promise((r) => setTimeout(r, window.__sampleDelay ?? 120));
    if (window.__sampleError) throw { code: window.__sampleError, message: "test" };
    const custom = window.__answers?.(prompt, options); // readme_samples.js can answer first
    if (custom !== undefined) return custom;
    const asked = prompt.match(/Word from the learner: (.*)\n/);
    if (asked) {
      const key = bare(asked[1]);
      if (key === "qzx") return { status: "reject", reason: "“qzx” is not a French or English word." };
      const w = WORDS[key];
      if (!w) return { status: "ok", french: key, word: key, kind: "noun", gender: "", ipa: "", definition_fr: "x", translation: "x", svg: drawing(key, "#999") };
      return { status: "ok", french: w[0], word: bare(w[0]), kind: w[1], gender: w[2], ipa: w[3], say_it: `say ${w[0]} like this.`,
        definition_fr: `Une définition simple de ${w[0]}.`, example_fr: `Voici ${w[0]}.`, translation: w[4], example_translation: `Here is ${w[4]}.`,
        homophones: w[5], emoji: w[6], svg: drawing(key, colorOf(bare(w[0]))) };
    }
    if (prompt.startsWith("The image is a drawing")) {
      if (!(options.images || []).length || !(options.images[0] instanceof Blob)) throw { code: "invalid_request", message: "no image" };
      log.checkedTypes = (log.checkedTypes || []).concat(options.images[0].type);
      return prompt.includes('"le chien"') ? { ok: false, problem: "The dog is too small to see." } : { ok: true, problem: "" };
    }
    const stage = Number((prompt.match(/Stage (\d) of 4/) || [])[1] || 0);
    if (prompt.startsWith("You write reading practice")) {
      log.readingMade = (log.readingMade || 0) + 1;
      const n = log.readingMade;
      if (stage >= 3) {
        const fromBook = prompt.match(/must come from "([^"]+)" by ([^.]+)\./);
        return { status: "ok", title: fromBook ? `Un passage ${n} de ${fromBook[1]}` : `La Cigale et la Fourmi ${n}`, title_tr: `The Cicada and the Ant ${n}`,
          text_fr: "La Cigale, ayant chanté\nTout l'été,\nSe trouva fort dépourvue\nQuand la bise fut venue.",
          translation: "The cicada, having sung all summer, found herself in need when the north wind came.",
          source: { title: fromBook ? fromBook[1] : "Fables", author: fromBook ? fromBook[2] : "Jean de La Fontaine", year: 1668, url: "https://fr.wikisource.org/wiki/La_Cigale_et_la_Fourmi", checked: Boolean(options.webSearch) },
          glossary: [{ fr: "chanté", base: "chanter", meaning: "sung" }, { fr: "l'été", base: "l'été", meaning: "the summer" }, { fr: "pain", base: "le pain", meaning: "bread" }],
          questions: [{ type: "choice", q: "Qu'a fait la cigale ?", q_tr: "What did the cicada do?", options: ["Elle a chanté", "Elle a dormi", "Elle a mangé"], options_tr: ["She sang", "She slept", "She ate"], answer: 0, explain: "Le texte dit « ayant chanté ».", explain_tr: "The text says she sang." },
                      { type: "open", q: "Quand la cigale est-elle dépourvue ?", q_tr: "When is the cicada in need?", model: "Quand la bise est venue." }] };
      }
      if (stage === 2) return { status: "ok", title: `Un message ${n}`, title_tr: `A message ${n}`, text_fr: "Salut Marie ! Je suis à Paris. Il fait beau. On mange au café à midi ? Paul",
        translation: "Hi Marie! I'm in Paris. The weather is nice. Shall we eat at the café at noon? Paul", source: null,
        glossary: [{ fr: "midi", base: "midi", meaning: "noon" }],
        questions: [{ type: "choice", q: "Où est Paul ?", q_tr: "Where is Paul?", options: ["À Lyon", "À Paris", "À la maison"], options_tr: ["In Lyon", "In Paris", "At home"], answer: 1, explain: "Paul dit : je suis à Paris.", explain_tr: "Paul says: I'm in Paris." },
                    { type: "choice", q: "Quel temps fait-il ?", q_tr: "What is the weather like?", options: ["Il fait beau", "Il pleut"], options_tr: ["It's nice", "It's raining"], answer: 0, explain: "Il fait beau.", explain_tr: "The weather is nice." },
                    { type: "open", q: "Où mangent-ils ?", q_tr: "Where do they eat?", model: "Au café." }] };
      return { status: "ok", title: `Le chat ${n}`, title_tr: `The cat ${n}`, text_fr: `Le chat mange la pomme ${n}.`, translation: "The cat eats the apple.", source: null,
        glossary: [{ fr: "mange", base: "manger", meaning: "eats" }],
        questions: [{ type: "choice", q: "Qui mange ?", q_tr: "Who eats?", options: ["Le chien", "Le chat", "Le pain"], options_tr: ["The dog", "The cat", "The bread"], answer: 1, explain: "Le chat mange.", explain_tr: "The cat eats." },
                    { type: "choice", q: "Le chat mange quoi ?", q_tr: "What does the cat eat?", options: ["Une pomme", "De l'eau", "Du pain"], options_tr: ["An apple", "Water", "Bread"], answer: 0, explain: "Il mange la pomme.", explain_tr: "It eats the apple." },
                    { type: "nonsense" }] };
    }
    if (prompt.startsWith("You set writing practice")) {
      log.writingMade = (log.writingMade || 0) + 1;
      return { prompt: `Écris une phrase sur ce que mange ton chat (${log.writingMade}).`, prompt_tr: `Write a sentence about what your cat eats (${log.writingMade}).`,
        use_words: ["le chat", "manger"], length: "one sentence", hint: "Le chat mange ...", hint_tr: "The cat eats ..." };
    }
    if (prompt.startsWith("You correct French writing")) {
      const learnerText = prompt.split("-----")[1].trim();
      return { score: learnerText.length > 5 ? 72 : 0, verdict: "Presque !", verdict_tr: "Almost there", corrected: "Le chat mange du pain.",
        mistakes: [{ wrong: "le pain", right: "du pain", why: "On dit du pain pour un peu de pain.", why_tr: "Use du for some bread." }],
        good: "La phrase est claire.", good_tr: "Clear sentence.", next: "Attention à du et de la.", next_tr: "Watch du / de la.",
        new_words: [{ fr: "le pain", meaning: "bread" }, { fr: "le chat", meaning: "the cat" }] };
    }
    if (prompt.startsWith("You check a French learner's answers")) {
      const given = [...prompt.matchAll(/Learner's answer: «([^»]*)»/g)].map((m) => m[1]);
      return { results: given.map((a) => (a.trim().length > 2 ? { ok: true, feedback: "Oui.", feedback_tr: "Yes." }
        : { ok: false, feedback: "Le texte dit : quand la bise est venue.", feedback_tr: "The text says when the wind came." })) };
    }
    if (prompt.startsWith("You suggest books")) {
      log.booksAsked = (log.booksAsked || 0) + 1;
      return { books: [
        { title: "Le Petit Nicolas", author: "Sempé et Goscinny", year: 1959, kind: "children's book", level: "A2", why: "Short funny stories.", public_domain: false, link: "https://example.org/nicolas" },
        { title: "Contes", author: "Charles Perrault", year: 1697, kind: "classic", level: "A2", why: "Fairy tales you may already know.", public_domain: true, link: "https://fr.wikisource.org/wiki/Contes_de_Perrault" },
        { title: "Bad link book", author: "Someone", year: 2020, kind: "graded reader", level: "A1", why: "Graded.", public_domain: false, link: "javascript:alert(1)" },
      ] };
    }
    if (prompt.startsWith("List French synonyms of")) {
      log.synonymsAsked = (log.synonymsAsked || 0) + 1;
      const word = prompt.match(/synonyms of "([^"]+)"/)[1];
      return { synonyms: bare(word) === "chat" ? ["le matou", "le minou"] : [] };
    }
    if (prompt.startsWith("You put a task from an app that teaches French")) {
      log.translatedTasks = (log.translatedTasks || 0) + 1;
      if (window.__failFrench) throw { code: "rate_limited", message: "busy" };
      if (prompt.includes("The writing task: ")) {
        const task = prompt.match(/The writing task: (.*)\n/)[1];
        return { prompt: `Écris en français : ${task}`, prompt_tr: task, hint: "J'aime ...", hint_tr: "I like ..." };
      }
      const asked = JSON.parse(prompt.match(/Its questions, as JSON: (.*)\n/)[1]);
      const title = prompt.match(/Its title: (.*)\n/)[1];
      return { title: `Le titre en français`, title_tr: title, questions: asked.map((q) => ({ q: `Question en français : ${q.q}`, q_tr: q.q,
        ...(q.options ? { options: q.options.map((o) => `${o} (fr)`), options_tr: q.options, explain: "Explication en français.", explain_tr: q.explain } : {}) })) };
    }
    if (prompt.startsWith("Draw a new picture")) {
      const french = prompt.match(/The card is for "([^"]+)"/)[1];
      return { svg: drawing(french, "#123456").replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ') };
    }
    throw { code: "invalid_json", message: "unexpected prompt" };
  }
  const sample = async (prompt, options = {}) => {
    log.sample.push({ kind: "text", prompt, options });
    await new Promise((r) => setTimeout(r, 80));
    return { text: "  Your u slides towards ou: round your lips for tu.  ", truncated: false };
  };
  sample.json = sampleJson;
  sample.limits = async () => ({ maxPromptBytes: 262144, webSearch: opts.webSearch !== false, images: { maxCount: 5, maxInputBytes: 20e6, mediaTypes: ["image/png", "image/jpeg"] } });

  // ---- voice and microphone ------------------------------------------------------------------
  const tts = { speak: async (text, o = {}) => { log.spoken.push({ text, ...o }); }, stop: () => {}, onState: () => {} };
  const handlers = {};
  window.__nextHeard = "le chat";
  const dictation = {
    start: async () => {
      if (window.__micError) throw { code: window.__micError };
      setTimeout(() => {
        const heard = window.__nextHeard;
        if (heard) { handlers.partial?.({ text: heard.slice(0, 3) }); handlers.final?.({ text: heard }); }
        else handlers.state?.({ state: "idle", reason: "stopped" });
      }, 40);
    },
    stop: async () => { setTimeout(() => handlers.state?.({ state: "idle", reason: "stopped" }), 10); },
    onPartial: (f) => { handlers.partial = f; }, onFinal: (f) => { handlers.final = f; }, onState: (f) => { handlers.state = f; },
  };
  const assets = { upload: async (file) => { log.uploaded = file.type; return { id: "asset_1", url: "/_blob/asset_1" }; } };
  const user = { id: async () => "u_test1", isOwner: async () => true };

  const table = { sample, db, user, tts, dictation, assets };
  window.claude = { use: (name) => new Promise((resolve) => setTimeout(() => resolve(opts[name] ? table[name] : null), 15)) };
})();
