// The card-making agent. Claude writes one word's card and draws its picture, then looks at the
// drawing and draws it once more if the meaning isn't clear. It also writes the pronunciation
// coach's note.

import { ask, ClaudeError, MODEL, QUICK, sampler } from "./claude.js";
import { cleanSvg, svgToPng } from "./picture.js";
import { bareWord } from "./words.js";

const TEXT_FIELDS = ["french", "word", "kind", "gender", "ipa", "say_it", "definition_fr", "example_fr",
  "translation", "example_translation", "emoji"];
const MUST_HAVE = ["french", "word", "ipa", "definition_fr", "translation"];

export const stages = new EventTarget(); // "stage" events: {word, stage} while a card is being made
export { ClaudeError as CardError };

// A finished card for a word: text fields plus `svg` (a cleaned drawing, or null).
export async function makeCard(word, language) {
  const sample = await sampler();
  stage(word, "writing");
  const answer = await ask(() => sample.json(cardPrompt(word, language), MODEL));
  if (answer?.status === "reject") throw new ClaudeError(String(answer.reason || `“${word}” can't be made into a card.`));
  const card = tidyCard(answer, word);
  card.svg = await checkedDrawing(sample, card, cleanSvg(answer?.svg), word);
  return card;
}

// A fresh drawing for an existing card, when the learner asks for another picture.
export async function redraw(card) {
  const sample = await sampler();
  stage(card.french, "redrawing");
  const answer = await ask(() => sample.json(redrawPrompt(card, "The learner asked for a different picture: try a different idea."), { ...MODEL, cache: false }));
  const svg = cleanSvg(answer?.svg);
  if (!svg) throw new ClaudeError("Claude's new drawing couldn't be used. Try again.");
  return svg;
}

// Common French synonyms for a word, simplest first.
export async function synonymsFor(french) {
  const sample = await sampler();
  const answer = await ask(() => sample.json(`List French synonyms of "${french}" that a beginner could use: up to 4 common words or short expressions with about the same meaning, simplest first, nouns with their article. If there is none, give an empty list. Reply with only JSON: {"synonyms": ["..."]}`, QUICK));
  return (Array.isArray(answer?.synonyms) ? answer.synonyms : []).map((s) => String(s).trim()).filter(Boolean).slice(0, 6);
}

// Claude's short note on what the misheard words suggest.
export async function coachNote(misses, stats, language) {
  const sample = await sampler();
  const { text } = await ask(() => sample(coachPrompt(misses, stats, language), MODEL));
  return text.trim();
}

async function checkedDrawing(sample, card, svg, word) {
  const problem = svg ? await problemWith(sample, card, svg, word) : "The previous drawing was not valid SVG.";
  if (!problem) return svg;
  stage(word, "redrawing");
  const again = await ask(() => sample.json(redrawPrompt(card, problem), { ...MODEL, cache: false })).catch(() => null);
  return cleanSvg(again?.svg) || svg; // keep the first drawing if the second can't be used
}

// Claude looks at the drawing. Returns what is wrong with it, or "" if it is fine or can't be checked.
async function problemWith(sample, card, svg, word) {
  const limits = await sample.limits().catch(() => null);
  if (!limits?.images) return "";
  stage(word, "checking");
  try {
    const verdict = await sample.json(checkPrompt(card), { ...QUICK, images: [await svgToPng(svg)] });
    return verdict?.ok === false ? String(verdict.problem || "The drawing does not show the word clearly.") : "";
  } catch {
    return "";
  }
}

function tidyCard(answer, asked) {
  const card = Object.fromEntries(TEXT_FIELDS.map((name) => [name, String(answer?.[name] ?? "").trim()]));
  const missing = MUST_HAVE.filter((name) => !card[name]);
  if (missing.length) throw new ClaudeError(`Claude's card for “${asked}” was missing ${missing.join(", ")}. Try again.`);
  card.word = bareWord(card.word);
  card.asked = bareWord(asked);
  card.gender = ["m", "f"].includes(card.gender) ? card.gender : "";
  card.homophones = Array.isArray(answer.homophones) ? answer.homophones.map(String).slice(0, 12) : [];
  if (Array.isArray(answer.synonyms)) card.synonyms = answer.synonyms.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 6);
  return card;
}

function stage(word, name) {
  stages.dispatchEvent(new CustomEvent("stage", { detail: { word, stage: name } }));
}

// ---- What Claude is told ------------------------------------------------------------------

const DRAWING_RULES = `Drawing rules:
- The style of a children's picture-word book: flat shapes, soft dark outlines, a few clear colours, a plain pale background, the subject large and centred.
- A noun: the thing itself, alone. A verb: one simple person clearly doing the action. An adjective or an abstract word: a scene where the idea is obvious (for grand, a giraffe beside a small dog).
- viewBox "0 0 400 300". Use only these elements: svg, g, path, rect, circle, ellipse, line, polyline, polygon, defs, linearGradient, radialGradient, stop. No text, letters or numbers anywhere, no images, no style element, no scripts, no links. Keep the SVG under 8000 characters.
- An original drawing only: no logos, brands or known characters, and nothing scary or unsuitable for children.`;

function cardPrompt(word, language) {
  return `You make picture flashcards inside an app that teaches French to an adult who is a complete beginner. The learner wants to learn the way a child does: by tying a picture and a sound directly to the French word instead of going through a translation. They cannot read French aloud yet, so everything about pronunciation has to be spelled out for them. Each card is saved and reviewed for weeks, so getting it right matters more than being fast.

Word from the learner: ${word}
The learner's language: ${language}

1. Work out which French word the card is for. The learner may type it in French (perhaps misspelled or without accents) or in their own language; in that case use the most common everyday French word for it. If the input is not a word or short expression that can become a card, reply only {"status": "reject", "reason": "one sentence for the learner, in their language"}.
2. Write the card in standard French of France. Keep definition_fr and example_fr as simple as you can: present tense, very common words, short sentences.
3. Draw the picture as SVG. The picture stands in for the meaning: a person who sees only the picture should think of this word first.

${DRAWING_RULES}

Reply with only this JSON object:
{
  "status": "ok",
  "french": "the form to learn: nouns with their definite article (le chat, la pomme, l'arbre), verbs in the infinitive, adjectives in the masculine singular",
  "word": "the same word without its article, lowercase",
  "kind": "noun | verb | adjective | adverb | phrase | other",
  "gender": "m or f for a noun, otherwise empty",
  "ipa": "IPA for exactly the text in french, article included, without slashes",
  "say_it": "one or two short sentences in the learner's language telling a beginner how to say it: a rough respelling, and which letters are silent or surprising",
  "definition_fr": "one short sentence in very simple French that explains the word without using it",
  "example_fr": "a short everyday French sentence that uses the word",
  "translation": "the word in the learner's language",
  "example_translation": "the example sentence in the learner's language",
  "homophones": ["other French spellings that sound exactly the same, which a speech recognizer may write: true homophones and forms pronounced identically (plural, feminine, verb endings); for vert: verre, vers, ver, verts; empty if none"],
  "synonyms": ["up to 4 common French words or short expressions with about the same meaning, simplest first, nouns with their article; empty if none"],
  "emoji": "one emoji that depicts the word",
  "svg": "<svg ...>...</svg>"
}`;
}

function checkPrompt(card) {
  return `The image is a drawing made for a French picture flashcard. The card is for "${card.french}", which means "${card.translation}" (${card.kind || "word"}). A beginner must recognise the meaning from the drawing alone, without any words.

Would most people looking only at this drawing think of "${card.translation}" first? A drawing fails when the subject is too small or unclear, when it looks more like something else, when a verb shows no action, or when its parts are broken or overlap badly.

Reply with only JSON: {"ok": true, "problem": ""} or {"ok": false, "problem": "one short sentence saying what is wrong"}.`;
}

function redrawPrompt(card, problem) {
  return `Draw a new picture for a French picture flashcard. The card is for "${card.french}", which means "${card.translation}" (${card.kind || "word"}). A beginner must recognise the meaning from the drawing alone. About the previous drawing: ${problem}

${DRAWING_RULES}

Reply with only JSON: {"svg": "<svg ...>...</svg>"}`;
}

function coachPrompt(misses, stats, language) {
  const lines = [
    `You are the pronunciation coach inside a flashcard app for an adult who is a complete beginner in French. Your evidence comes from a speech recognizer: for each word the learner said aloud, you get the text the recognizer wrote down. The recognizer reports words, not sounds, and nobody has measured the learner's mouth. What you can do is compare the IPA of the word they aimed at with the IPA of what was written, and name the sound that most plausibly slipped. A single mishearing can be the recognizer's fault, so rely on patterns that repeat, and say so plainly when the evidence is thin. If the recognizer seems to have written English words instead of French, say that the microphone check may not be listening in French, rather than blaming the learner.`,
    "",
    `Write to the learner, in ${language}, as plain text without Markdown symbols. Choose at most three sounds, the most important first. For each one give: the sound and the evidence for it (which word came out as which); what is probably happening in the mouth; one concrete thing to do differently; and three or four short French words to practise it with. If there is no clear pattern, say that instead of inventing one, and suggest what to practise aloud to find out more. Keep the whole note under about 180 words.`,
    "",
    "Words the recognizer got wrong, newest first:",
    ...misses.map((miss) => `- aimed at "${miss.french}" /${miss.ipa}/, recognizer wrote "${miss.heard}" (${miss.times}x)`),
    "",
    "How often words containing each sound were recognized correctly, weakest first:",
    ...stats.map((stat) => `- ${stat.name}: ${stat.ok} of ${stat.tries}`),
  ];
  return lines.join("\n");
}
