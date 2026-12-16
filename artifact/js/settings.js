// The one setting you can change on the page: the language of translations and tips.
// Kept in this browser only; new cards use it, existing cards keep theirs.

const KEY = "imagier-language";
export const LANGUAGES = [
  { value: "English", label: "English" },
  { value: "Chinese (Simplified)", label: "中文" },
];

let chosen = null; // this visit's choice, in case the browser blocks storage

export function language() {
  if (chosen) return chosen;
  try {
    const saved = localStorage.getItem(KEY);
    if (LANGUAGES.some((option) => option.value === saved)) return saved;
  } catch {
    // Storage blocked: use the default.
  }
  return LANGUAGES[0].value;
}

export function setLanguage(value) {
  chosen = value;
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
}
