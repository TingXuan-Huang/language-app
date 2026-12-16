// The Read & write screen: four stages, from single sentences to open writing. Each task is made
// by Claude when you ask for it (or got ready after your last one), and kept in your storage.
// Everything Claude writes here is in French first: every word can be tapped for its card, and
// each translation stays hidden behind a Translate button.

import { h, fill, count } from "./dom.js";
import { get, post } from "./api.js";
import { steps } from "./tutor.js";
import { kept } from "./hot.js";
import { speak } from "./speech.js";
import { bareWord } from "./words.js";
import { frenchText, wordButton } from "./peek.js";
import { hiddenTranslation, translateButton, translationOf } from "./translate.js";

const ACCENTS = ["é", "è", "ê", "à", "â", "ç", "î", "ô", "ù", "û", "œ", "«", "»"];
const LETTERS = ["a", "b", "c", "d", "e"];
const TAP_HINT = "Tap any word to see its picture, its French definition and synonyms, and to add it to your words.";
let chosenStage = null; // the stage the learner picked this visit; otherwise the recommended one

export async function showReading(root) {
  const overview = await get("/api/reading");
  const stage = overview.stages.find((s) => s.id === (chosenStage || overview.level));
  const panel = h("div", { class: "stage-panel" });
  const tabs = overview.stages.map((s) => h("button", {
    type: "button", class: "stage-tab", "aria-pressed": String(s.id === stage.id),
    onclick: () => { chosenStage = s.id; showReading(root); },
  }, h("strong", {}, `${s.id}. ${s.name}`),
  h("span", { class: "hint" }, s.done ? `${count(s.done, "task")}, ${s.average}%` : s.recommended ? "for you now" : "later")));
  fill(root,
    h("h1", {}, "Read & write"),
    h("p", { class: "lead" }, `Stage ${overview.level} suits you now: ${overview.stages[overview.level - 1].name.toLowerCase()}. You have met ${count(overview.met, "word")}.`),
    h("div", { class: "stage-tabs" }, ...tabs),
    panel);
  showStage(panel, stage, overview);
}

function showStage(panel, stage, overview) {
  const next = overview.stages[stage.id];
  fill(panel,
    !stage.recommended && h("p", { class: "notice-inline" }, "This stage is meant for later, but you can try it now."),
    h("div", { class: "task-choices" },
      choice("Read", stage.read, () => openTask(panel, stage.id, "read")),
      choice("Write", stage.write, () => openTask(panel, stage.id, "write")),
      stage.books && choice("Book suggestions", "Books in French for your level, found by Claude.", () => openBooks(panel, overview))),
    next && h("p", { class: "hint" }, unlockText(stage, next, overview.met)),
    overview.history.length > 0 && h("div", {},
      h("h2", {}, "Done lately"),
      h("ul", { class: "history" }, ...overview.history.map((task) => h("li", {},
        `${task.kind === "read" ? "Read" : "Write"}, stage ${task.stage}: ${(task.title || task.prompt || "task").slice(0, 80)} `,
        h("span", { class: "hint" }, `${task.score}%`))))));
}

function choice(title, about, onclick) {
  return h("button", { type: "button", class: "task-choice", onclick }, h("strong", {}, title), h("span", {}, about));
}

function unlockText(stage, next, met) {
  const need = next.needs;
  return `${next.name} are suggested once you have met ${need.words} words and done ${need.tasks} tasks here averaging ${need.score}% or more. `
    + `So far: ${count(met, "word")}, ${count(stage.done, "task")}${stage.average === null ? "" : `, ${stage.average}%`}.`;
}

// Shows the next task of a kind, waiting for Claude to make it if none is ready.
async function openTask(panel, stage, kind) {
  const status = h("p", { class: "hint", "aria-live": "polite" }, kind === "read" ? "Getting a text ready." : "Getting a task ready.");
  fill(panel, status);
  const follow = (event) => { status.textContent = event.detail.text; };
  steps.addEventListener("step", follow);
  try {
    const task = await post("/api/reading/next", { stage, kind });
    if (kind === "read") await showReadingTask(panel, task);
    else showWritingTask(panel, task);
  } catch (error) {
    fill(panel, h("p", { class: "heard bad" }, error.message), backButton(panel));
  } finally {
    steps.removeEventListener("step", follow);
  }
}

async function showReadingTask(panel, task) {
  const known = await knownWords();
  const bases = Object.fromEntries(task.glossary.map((g) => [g.fr.toLowerCase(), g.base]));
  const translation = hiddenTranslation(task.translation, "p");
  const answers = task.questions.map((q, index) => question(q, index, bases));
  const check = h("button", { type: "submit", class: "primary" }, "Check my answers");
  const outcome = h("div", { "aria-live": "polite" });
  const form = h("form", { class: "questions" }, h("h2", {}, "Questions"), ...answers, check, outcome);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const given = task.questions.map((q, index) => (q.type === "choice"
      ? form.querySelector(`input[name="q${index}"]:checked`)?.value ?? ""
      : form.querySelector(`#q${index}`).value));
    check.disabled = true;
    fill(outcome, h("p", { class: "hint" }, "Checking."));
    try {
      showResults(answers, outcome, await post(`/api/reading/${task.id}/answers`, { answers: given }), panel, bases);
    } catch (error) {
      fill(outcome, h("p", { class: "heard bad" }, error.message));
      check.disabled = false;
    }
  });
  fill(panel,
    task.title ? french("h2", {}, task.title, task.title_tr, bases) : h("h2", {}, "Read"),
    sourceLine(task),
    task.note && h("p", { class: "notice-inline" }, task.note),
    h("p", { class: "hint" }, TAP_HINT),
    h("div", { class: "text-fr", lang: "fr" }, ...frenchText(task.text_fr, bases)),
    h("div", { class: "buttons" },
      h("button", { type: "button", onclick: () => speak(task.text_fr) }, "Listen"),
      h("button", { type: "button", onclick: () => speak(task.text_fr, true) }, "Listen slowly"),
      translateButton([translation])),
    translation,
    task.glossary.length > 0 && wordList("Words", task.glossary, known),
    form);
}

// One question in French. Its Translate button shows the question's and its options' translations.
// An option is chosen with its letter, so the words of the option stay free to tap.
function question(q, index, bases) {
  const id = `q${index}`;
  const questionTr = hiddenTranslation(q.q_tr, "p");
  const optionTrs = (q.options || []).map((_, n) => hiddenTranslation(q.options_tr?.[n]));
  const button = translateButton([questionTr, ...optionTrs]);
  const line = [`${index + 1}. `, ...frenchText(q.q, bases), button && " ", button];
  if (q.type !== "choice") {
    return h("div", { class: "question" }, h("p", { class: "q-line", lang: "fr" }, ...line), questionTr,
      h("input", { type: "text", id, lang: "fr", autocomplete: "off", "aria-label": `Answer ${index + 1}` }));
  }
  return h("fieldset", { class: "question" }, h("legend", { lang: "fr" }, ...line), questionTr,
    ...q.options.map((option, n) => {
      const radio = h("input", { type: "radio", name: id, value: String(n), id: `${id}-${n}`, "aria-label": option });
      const row = h("div", { class: "option", lang: "fr" },
        h("label", { class: "pick", for: `${id}-${n}`, title: "Choose this answer" }, radio, h("span", { "aria-hidden": "true" }, LETTERS[n])),
        h("span", {}, ...frenchText(option, bases), optionTrs[n]));
      row.addEventListener("click", (event) => { // a click beside the words chooses the option too
        if (!event.target.closest("button, label, input") && !radio.disabled) radio.checked = true;
      });
      return row;
    }));
}

// French with every word tappable, then its Translate button and hidden translation.
function french(tag, props, fr, tr, bases) {
  return h(tag, { ...props, lang: "fr" }, ...frenchText(fr, bases), ...translationOf(tr));
}

function sourceLine(task) {
  if (!task.source) return h("p", { class: "hint" }, "Written by Claude for your level.");
  const { title, author, year, url, checked } = task.source;
  return h("p", { class: "hint" },
    `From “${title}” by ${author}${year ? ` (${year})` : ""}, in the public domain. `,
    checked ? "Wording checked against the full text." : "Quoted from memory, so the wording may differ slightly from the book.",
    url && " ", url && h("a", { href: url, target: "_blank", rel: "noopener" }, "Full text"));
}

function showResults(answers, outcome, done, panel, bases) {
  done.results.forEach((result, index) => {
    const box = answers[index];
    box.classList.add(result.ok ? "right" : "wrong");
    for (const input of box.querySelectorAll("input")) input.disabled = true;
    box.append(h("p", { class: result.ok ? "heard good" : "heard bad" }, result.ok ? "Right." : "Not quite."),
      result.feedback && french("p", { class: "hint" }, result.feedback, result.feedback_tr, bases));
  });
  fill(outcome,
    h("p", { class: "lead" }, `${done.score}% right.`),
    h("div", { class: "buttons" },
      h("button", { type: "button", class: "primary", onclick: () => openTask(panel, done.stage, "read") }, "Next text"),
      backButton(panel)));
}

function showWritingTask(panel, task) {
  const area = h("textarea", { id: `writing-${task.id}`, lang: "fr", rows: "6", spellcheck: "false", "aria-label": "Your French text" });
  area.value = kept.writing[task.id] ?? task.writing ?? "";
  area.addEventListener("input", () => { kept.writing[task.id] = area.value; });
  const addLetter = (letter) => () => {
    const at = area.selectionStart ?? area.value.length;
    area.setRangeText(letter, at, area.selectionEnd ?? at, "end");
    area.dispatchEvent(new Event("input"));
    area.focus();
  };
  const check = h("button", { type: "submit", class: "primary" }, "Check my writing");
  const outcome = h("div", { "aria-live": "polite" });
  const form = h("form", { class: "writing" }, area,
    h("div", { class: "accents" }, ...ACCENTS.map((letter) => h("button", { type: "button", onclick: addLetter(letter) }, letter))),
    check);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    check.disabled = true;
    fill(outcome, h("p", { class: "hint" }, "Claude is reading what you wrote."));
    try {
      const done = await post(`/api/reading/${task.id}/writing`, { writing: area.value });
      delete kept.writing[task.id];
      await showFeedback(outcome, done, panel);
      check.textContent = "Check again";
    } catch (error) {
      fill(outcome, h("p", { class: "heard bad" }, error.message));
    }
    check.disabled = false;
  });
  fill(panel,
    h("h2", {}, "Write"),
    task.note && h("p", { class: "notice-inline" }, task.note),
    french("p", { class: "lead" }, task.prompt, task.prompt_tr),
    h("p", { class: "hint" }, TAP_HINT),
    task.length && h("p", { class: "hint" }, `Length: ${task.length}.`),
    task.use_words.length > 0 && h("p", {}, "Words to use: ",
      ...task.use_words.flatMap((word, n) => [n ? ", " : "", wordButton(word)])),
    task.hint && french("p", { class: "say-it" }, task.hint, task.hint_tr),
    form, outcome);
  area.focus();
}

async function showFeedback(outcome, done, panel) {
  const feedback = done.feedback;
  const known = await knownWords();
  fill(outcome,
    h("p", { class: "lead" }, `${feedback.score}%: `, feedback.verdict && french("span", {}, feedback.verdict, feedback.verdict_tr)),
    feedback.corrected && h("div", {},
      h("h3", {}, "Corrected"),
      h("div", { class: "text-fr", lang: "fr" }, ...frenchText(feedback.corrected)),
      h("button", { type: "button", onclick: () => speak(feedback.corrected) }, "Listen")),
    feedback.mistakes.length > 0 && h("div", {},
      h("h3", {}, "What changed"),
      h("ul", { class: "mistakes" }, ...feedback.mistakes.map((m) => h("li", {},
        h("s", { lang: "fr" }, m.wrong), " → ", h("strong", { lang: "fr" }, m.right),
        m.why && " ", m.why && french("span", { class: "hint" }, m.why, m.why_tr))))),
    feedback.good && h("p", {}, h("strong", {}, "Good: "), french("span", {}, feedback.good, feedback.good_tr)),
    feedback.next && h("p", {}, h("strong", {}, "Next time: "), french("span", {}, feedback.next, feedback.next_tr)),
    feedback.new_words.length > 0 && wordList("Useful words", feedback.new_words, known),
    h("div", { class: "buttons" },
      h("button", { type: "button", class: "primary", onclick: () => openTask(panel, done.stage, "write") }, "Next writing task"),
      backButton(panel)));
}

// French words, each tappable, with its meaning behind Translate; any not yet among your words
// can be added as a card.
function wordList(title, words, known) {
  return h("div", { class: "glossary" }, h("h3", {}, title), h("ul", {}, ...words.map((word) => {
    const base = word.base || word.fr;
    const have = known.has(bareWord(base)) || known.has(bareWord(word.fr));
    const add = h("button", { type: "button", class: "small", disabled: have }, have ? "In my words" : "Add to my words");
    add.addEventListener("click", async () => {
      add.disabled = true;
      add.textContent = "Adding…";
      try {
        await post("/api/cards", { word: base });
        add.textContent = "Added";
        known.add(bareWord(base));
      } catch (error) {
        add.textContent = "Couldn't add";
        add.title = error.message;
        add.disabled = false;
      }
    });
    const meaning = hiddenTranslation(word.meaning);
    return h("li", {},
      wordButton(word.fr, base),
      base !== word.fr && h("span", { class: "hint", lang: "fr" }, ` (${base})`),
      " ", translateButton([meaning]), " ", add, meaning);
  })));
}

async function openBooks(panel, overview) {
  const find = h("button", { type: "button", class: "primary" }, overview.book_lists.length ? "Find more books" : "Find books for my level");
  const status = h("p", { class: "hint", "aria-live": "polite" });
  find.addEventListener("click", async () => {
    find.disabled = true;
    status.textContent = "Claude is choosing books.";
    const follow = (event) => { status.textContent = event.detail.text; };
    steps.addEventListener("step", follow);
    try {
      await post("/api/books");
      openBooks(panel, await get("/api/reading"));
    } catch (error) {
      status.textContent = error.message;
      find.disabled = false;
    } finally {
      steps.removeEventListener("step", follow);
    }
  });
  fill(panel,
    h("h2", {}, "Book suggestions"),
    h("p", {}, "Claude suggests books for your level. Books in the public domain also offer passages to read here, with a word list and questions."),
    h("div", { class: "buttons" }, find, backButton(panel)),
    status,
    ...overview.book_lists.map((list) => h("section", { class: "book-list" },
      h("h3", {}, `Suggested ${new Date(list.created).toLocaleDateString()}`),
      !list.searched && h("p", { class: "hint" }, "Chosen without a web search, so check the links before relying on them."),
      h("ul", {}, ...list.books.map((book, index) => h("li", { class: "book" },
        h("strong", {}, book.title), ` by ${book.author}${book.year ? ` (${book.year})` : ""}`,
        h("span", { class: "hint" }, ` ${[book.kind, book.level].filter(Boolean).join(", ")}`),
        book.why && h("p", {}, book.why),
        h("div", { class: "buttons" },
          book.public_domain && h("button", { type: "button", onclick: () => readFromBook(panel, list.id, index) }, "Read a passage"),
          book.link && h("a", { href: book.link, target: "_blank", rel: "noopener", class: "button-link" }, "Find it"))))))));
}

async function readFromBook(panel, listId, index) {
  const status = h("p", { class: "hint", "aria-live": "polite" }, "Claude is choosing a passage.");
  fill(panel, status);
  const follow = (event) => { status.textContent = event.detail.text; };
  steps.addEventListener("step", follow);
  try {
    await showReadingTask(panel, await post(`/api/books/${listId}/${index}`));
  } catch (error) {
    fill(panel, h("p", { class: "heard bad" }, error.message), backButton(panel));
  } finally {
    steps.removeEventListener("step", follow);
  }
}

function backButton(panel) {
  return h("button", { type: "button", onclick: () => showReading(panel.closest("#screen > div") || panel.parentElement) }, "Back to the stages");
}

async function knownWords() {
  const cards = await get("/api/cards");
  return new Set(cards.flatMap((card) => [card.word, card.asked]));
}
