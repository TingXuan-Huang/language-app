// Pronunciation analytics: did the mic hear the right word, and which French sounds go wrong most.
// Speech recognition only reports which words it heard. So a sound is judged indirectly: every
// spoken try counts for each tricky sound in that word's IPA, and sounds whose words are often
// misheard float to the top.

import { bareWord } from "./words.js";

const MIN_TRIES = 3; // spoken tries needed before a sound is judged
const NASAL_MARK = "̃"; // the tilde above a nasal vowel, as in ɑ̃

// True if any phrase that was heard is the card's word, or sounds the same.
export function isMatch(card, heard) {
  const accepted = new Set([card.french, card.word, ...(card.homophones || [])].map(soundKey));
  return heard.some((phrase) => accepted.has(soundKey(phrase)));
}

// Ids of the guide's sounds that occur in an IPA string.
export function soundsIn(ipa, sounds) {
  const spoken = spaced(ipa);
  return sounds.filter((sound) => (sound.ipa || []).some((symbol) => spoken.includes(spaced(symbol))))
    .map((sound) => sound.id);
}

// Per sound: spoken tries that contained it and how many were heard right. Weakest first.
export function soundStats(attempts, sounds) {
  const stats = new Map(sounds.filter((sound) => sound.ipa)
    .map((sound) => [sound.id, { id: sound.id, name: sound.name, tries: 0, ok: 0 }]));
  for (const attempt of attempts) {
    for (const id of soundsIn(wordIpa(attempt.french, attempt.ipa), sounds)) {
      stats.get(id).tries += 1;
      if (attempt.ok) stats.get(id).ok += 1;
    }
  }
  return [...stats.values()].filter((stat) => stat.tries >= MIN_TRIES)
    .sort((a, b) => a.ok / a.tries - b.ok / b.tries);
}

// Distinct mishearings, newest first: what was aimed at, what was heard, and how many times.
export function recentMisses(attempts, limit = 12) {
  const times = new Map();
  for (const attempt of [...attempts].reverse()) {
    if (attempt.ok || !attempt.heard.length) continue;
    const key = JSON.stringify([attempt.french, attempt.ipa, attempt.heard[0]]);
    times.set(key, (times.get(key) || 0) + 1);
  }
  return [...times].slice(0, limit).map(([key, count]) => {
    const [french, ipa, heard] = JSON.parse(key);
    return { french, ipa, heard, times: count };
  });
}

// Bare word without the silent plural ending: "Les pommes" -> "pomme".
function soundKey(text) {
  const word = bareWord(text);
  return word.length > 3 && "sx".includes(word.at(-1)) ? word.slice(0, -1) : word;
}

// The IPA of the word without its article, so le and la are not counted again for every noun.
function wordIpa(french, ipa) {
  const text = String(french).toLowerCase().replace(/’/g, "'");
  const sound = String(ipa).trim();
  if (/^(le|la|les) /.test(text) && sound.includes(" ")) return sound.slice(sound.indexOf(" ") + 1);
  if (text.startsWith("l'") && sound.startsWith("l")) return sound.slice(1);
  return sound;
}

// " l ɑ̃ f ɑ̃ " for "lɑ̃fɑ̃": phonemes separated by spaces, a nasal vowel kept as one unit.
function spaced(ipa) {
  const phonemes = [];
  for (const char of String(ipa).normalize("NFD")) {
    if (char === NASAL_MARK && phonemes.length) phonemes[phonemes.length - 1] += char;
    else if (/\p{L}/u.test(char)) phonemes.push(char);
  }
  return ` ${phonemes.join(" ")} `;
}
