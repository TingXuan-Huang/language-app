// Small text helper shared by several modules: reduce what was typed or heard to the bare word.

const ARTICLES = ["le ", "la ", "les ", "l'", "un ", "une ", "des "];

// "La Pomme!" -> "pomme", "l’arbre" -> "arbre": lowercase, no article, no punctuation.
export function bareWord(text) {
  const word = String(text ?? "").toLowerCase().replace(/’/g, "'")
    .replace(/[^\p{L}\p{M}\p{N}_\s'-]/gu, " ")
    .split(/\s+/).filter(Boolean).join(" ");
  const article = ARTICLES.find((start) => word.startsWith(start));
  return article ? word.slice(article.length).trim() : word;
}
