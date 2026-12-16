// Sample answers for the README screenshots (readme_shots.py), injected after fake_platform.js.
// They stand in for Claude: hand-made drawings and plain sample cards, a reading task and a
// writing task. In the app, Claude writes and draws all of these for each learner.
(() => {
  const INK = 'stroke="#2b2b2b" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';
  const picture = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">`
    + `<rect width="400" height="300" fill="#fbf7ea"/><g ${INK}>${body}</g></svg>`;

  const DRAWINGS = {
    chat: picture(`
      <path d="M262 245 C335 250 345 185 305 172" fill="none" stroke-width="12"/>
      <path d="M262 245 C335 250 345 185 305 172" fill="none" stroke="#e8a33d" stroke-width="5"/>
      <ellipse cx="200" cy="205" rx="74" ry="56" fill="#e8a33d"/>
      <polygon points="140,95 148,38 184,74" fill="#e8a33d"/><polygon points="260,95 252,38 216,74" fill="#e8a33d"/>
      <polygon points="152,82 155,55 172,72" fill="#f3b6b6" stroke="none"/><polygon points="248,82 245,55 228,72" fill="#f3b6b6" stroke="none"/>
      <circle cx="200" cy="118" r="62" fill="#e8a33d"/>
      <ellipse cx="178" cy="110" rx="7" ry="11" fill="#2b2b2b"/><ellipse cx="222" cy="110" rx="7" ry="11" fill="#2b2b2b"/>
      <path d="M192 130 L208 130 L200 140 Z" fill="#d9627a"/>
      <path d="M200 140 Q193 152 183 147 M200 140 Q207 152 217 147" fill="none"/>
      <path d="M168 134 L126 126 M168 143 L128 150 M232 134 L274 126 M232 143 L272 150" fill="none" stroke-width="3"/>
      <ellipse cx="172" cy="256" rx="22" ry="11" fill="#e8a33d"/><ellipse cx="228" cy="256" rx="22" ry="11" fill="#e8a33d"/>`),
    chien: picture(`
      <path d="M262 215 C300 200 312 175 300 160" fill="none" stroke-width="12"/>
      <path d="M262 215 C300 200 312 175 300 160" fill="none" stroke="#c98b4f" stroke-width="5"/>
      <ellipse cx="200" cy="215" rx="72" ry="52" fill="#c98b4f"/>
      <ellipse cx="172" cy="262" rx="20" ry="11" fill="#c98b4f"/><ellipse cx="228" cy="262" rx="20" ry="11" fill="#c98b4f"/>
      <circle cx="200" cy="122" r="64" fill="#c98b4f"/>
      <ellipse cx="140" cy="128" rx="22" ry="50" fill="#7a4a24" transform="rotate(18 140 128)"/>
      <ellipse cx="260" cy="128" rx="22" ry="50" fill="#7a4a24" transform="rotate(-18 260 128)"/>
      <ellipse cx="200" cy="150" rx="36" ry="27" fill="#f1d9b5"/>
      <path d="M190 168 Q200 196 210 168 Z" fill="#e57373"/>
      <ellipse cx="200" cy="138" rx="13" ry="9" fill="#2b2b2b"/>
      <path d="M200 147 L200 160 M200 160 Q189 170 178 163 M200 160 Q211 170 222 163" fill="none"/>
      <circle cx="177" cy="106" r="8" fill="#2b2b2b"/><circle cx="223" cy="106" r="8" fill="#2b2b2b"/>`),
    pomme: picture(`
      <path d="M200 95 C160 68 104 88 104 160 C104 226 150 266 186 255 C195 252 205 252 214 255 C250 266 296 226 296 160 C296 88 240 68 200 95 Z" fill="#d94141"/>
      <path d="M200 95 C199 76 204 60 214 46" fill="none"/>
      <path d="M210 72 C228 42 268 44 276 54 C262 80 232 84 210 72 Z" fill="#8bc34a"/>
      <path d="M140 150 C140 128 150 116 164 110" fill="none" stroke="#fbf7ea" stroke-width="9"/>`),
    eau: picture(`
      <path d="M147 125 L253 125 L243 250 L157 250 Z" fill="#7cc0ea" stroke="none"/>
      <path d="M147 125 Q173 115 200 125 Q227 135 253 125" fill="none" stroke="#3f88bf" stroke-width="4"/>
      <path d="M138 55 L262 55 L245 252 L155 252 Z" fill="none"/>
      <path d="M163 80 L158 150" fill="none" stroke="#ffffff" stroke-width="7"/>
      <path d="M318 112 C318 112 296 146 296 162 C296 176 306 185 318 185 C330 185 340 176 340 162 C340 146 318 112 318 112 Z" fill="#7cc0ea"/>
      <path d="M82 160 C82 160 66 184 66 195 C66 205 73 211 82 211 C91 211 98 205 98 195 C98 184 82 160 82 160 Z" fill="#7cc0ea"/>`),
    soleil: picture(`
      <g stroke="#e0a000" stroke-width="9">
        <line x1="200" y1="22" x2="200" y2="58"/><line x1="200" y1="242" x2="200" y2="278"/>
        <line x1="72" y1="150" x2="108" y2="150"/><line x1="292" y1="150" x2="328" y2="150"/>
        <line x1="110" y1="60" x2="134" y2="84"/><line x1="266" y1="216" x2="290" y2="240"/>
        <line x1="290" y1="60" x2="266" y2="84"/><line x1="134" y1="216" x2="110" y2="240"/>
      </g>
      <circle cx="200" cy="150" r="74" fill="#f6c445"/>
      <circle cx="176" cy="138" r="7" fill="#2b2b2b"/><circle cx="224" cy="138" r="7" fill="#2b2b2b"/>
      <path d="M170 168 Q200 194 230 168" fill="none"/>`),
    maison: picture(`
      <rect x="248" y="72" width="26" height="46" fill="#9b6b4a"/>
      <rect x="110" y="135" width="180" height="125" fill="#f4e1c1"/>
      <polygon points="92,140 200,55 308,140" fill="#c0504d"/>
      <rect x="178" y="190" width="44" height="70" fill="#6c8fd1"/><circle cx="212" cy="228" r="3" fill="#2b2b2b"/>
      <rect x="128" y="160" width="36" height="36" fill="#bfe1f6"/><path d="M146 160 L146 196 M128 178 L164 178" fill="none" stroke-width="3"/>
      <rect x="236" y="160" width="36" height="36" fill="#bfe1f6"/><path d="M254 160 L254 196 M236 178 L272 178" fill="none" stroke-width="3"/>
      <line x1="60" y1="262" x2="340" y2="262"/>`),
    pain: picture(`
      <g transform="rotate(-18 200 150)">
        <rect x="58" y="118" width="284" height="64" rx="32" fill="#d9a35a"/>
        <path d="M110 135 Q122 150 118 168 M160 132 Q172 150 168 170 M210 132 Q222 150 218 170 M260 132 Q272 150 268 170" fill="none" stroke="#8a5a26" stroke-width="5"/>
      </g>`),
    fleur: picture(`
      <path d="M200 160 C198 200 202 230 200 268" fill="none" stroke="#4f8a3a" stroke-width="7"/>
      <path d="M200 228 C170 208 140 214 132 226 C150 244 182 244 200 228 Z" fill="#8bc34a"/>
      <path d="M201 210 C230 190 260 196 268 208 C250 226 218 226 201 210 Z" fill="#8bc34a"/>
      <circle cx="200" cy="88" r="30" fill="#f48fb1"/><circle cx="240" cy="116" r="30" fill="#f48fb1"/>
      <circle cx="226" cy="160" r="30" fill="#f48fb1"/><circle cx="174" cy="160" r="30" fill="#f48fb1"/>
      <circle cx="160" cy="116" r="30" fill="#f48fb1"/>
      <circle cx="200" cy="128" r="24" fill="#f6c445"/>`),
    fraise: picture(`
      <path d="M200 92 C140 92 112 120 118 162 C126 214 172 258 200 262 C228 258 274 214 282 162 C288 120 260 92 200 92 Z" fill="#e53950"/>
      <path d="M200 100 L170 72 L186 98 L150 92 L182 108 L200 118 L218 108 L250 92 L214 98 L230 72 Z" fill="#58a83c"/>
      <path d="M200 100 L200 62" fill="none" stroke="#4f8a3a" stroke-width="6"/>
      <g fill="#f6e27a" stroke="none">
        <ellipse cx="160" cy="145" rx="4" ry="6"/><ellipse cx="200" cy="140" rx="4" ry="6"/><ellipse cx="240" cy="145" rx="4" ry="6"/>
        <ellipse cx="146" cy="180" rx="4" ry="6"/><ellipse cx="182" cy="176" rx="4" ry="6"/><ellipse cx="220" cy="176" rx="4" ry="6"/><ellipse cx="256" cy="180" rx="4" ry="6"/>
        <ellipse cx="170" cy="212" rx="4" ry="6"/><ellipse cx="206" cy="210" rx="4" ry="6"/><ellipse cx="238" cy="212" rx="4" ry="6"/>
        <ellipse cx="194" cy="240" rx="4" ry="6"/>
      </g>`),
    manger: picture(`
      <circle cx="150" cy="150" r="92" fill="#f6d2a8"/>
      <circle cx="122" cy="118" r="9" fill="#2b2b2b"/><circle cx="182" cy="118" r="9" fill="#2b2b2b"/>
      <ellipse cx="160" cy="185" rx="34" ry="26" fill="#7a2e2e"/>
      <path d="M140 198 Q160 210 180 198" fill="#e57373" stroke="none"/>
      <path d="M104 150 Q112 160 122 158 M196 150 Q200 160 210 160" fill="none" stroke="#e8968a" stroke-width="4"/>
      <path d="M352 236 L224 176" fill="none" stroke="#9aa3ad" stroke-width="10"/>
      <path d="M352 236 L224 176" fill="none" stroke="#2b2b2b" stroke-width="2"/>
      <ellipse cx="214" cy="171" rx="22" ry="13" fill="#9aa3ad" transform="rotate(25 214 171)"/>
      <circle cx="210" cy="160" r="15" fill="#d94141"/>`),
    cuisine: picture(`
      <rect x="70" y="190" width="260" height="70" fill="#e4e7ec"/>
      <circle cx="140" cy="225" r="13" fill="#9aa3ad"/><circle cx="260" cy="225" r="13" fill="#9aa3ad"/>
      <rect x="60" y="176" width="280" height="16" fill="#9aa3ad"/>
      <path d="M134 108 L266 108 L258 176 L142 176 Z" fill="#6c8fd1"/>
      <rect x="124" y="96" width="152" height="16" rx="6" fill="#4a6db5"/>
      <path d="M124 128 L104 128 M276 128 L296 128" fill="none" stroke-width="8"/>
      <path d="M168 84 C158 70 178 60 168 44 M200 84 C190 70 210 60 200 44 M232 84 C222 70 242 60 232 44" fill="none" stroke="#9aa3ad" stroke-width="5"/>`),
  };

  // card(french, kind, gender, ipa, say_it, definition_fr, example_fr, translation, example_translation, homophones)
  const CARDS = {
    chat: ["le chat", "noun", "m", "lə ʃa", "Say “luh sha”. The t at the end is silent.", "Un petit animal à quatre pattes. Il fait « miaou ».", "Le chat dort sur le lit.", "the cat", "The cat sleeps on the bed.", ["chats"]],
    chien: ["le chien", "noun", "m", "lə ʃjɛ̃", "Say “luh shyan”, with the nasal ɛ̃ as in vin.", "Un animal à quatre pattes. Il fait « ouaf ».", "Le chien joue dans le jardin.", "the dog", "The dog plays in the garden.", ["chiens"]],
    pomme: ["la pomme", "noun", "f", "la pɔm", "Say “lah pom”, with one short o.", "Un fruit rond, rouge ou vert.", "Je mange une pomme.", "the apple", "I eat an apple.", ["pommes", "paume"]],
    eau: ["l'eau", "noun", "f", "lo", "Say “lo”, like low but shorter.", "On boit de l'eau quand on a soif.", "Je bois un verre d'eau.", "the water", "I drink a glass of water.", ["eaux", "haut"]],
    soleil: ["le soleil", "noun", "m", "lə sɔlɛj", "Say “luh so-lay”, ending with a soft y.", "La grande lumière jaune dans le ciel.", "Le soleil brille.", "the sun", "The sun is shining.", ["soleils"]],
    maison: ["la maison", "noun", "f", "la mɛzɔ̃", "Say “lah may-zon”, with a nasal on at the end.", "Le bâtiment où on habite.", "Ma maison est petite.", "the house", "My house is small.", ["maisons"]],
    pain: ["le pain", "noun", "m", "lə pɛ̃", "Say “luh pan”, with the nasal ɛ̃ and no n sound.", "On le mange au petit déjeuner. La baguette est un pain.", "J'achète du pain.", "the bread", "I buy some bread.", ["pin", "pains"]],
    fleur: ["la fleur", "noun", "f", "la flœʁ", "Say “lah flur”, with rounded lips for œ.", "Une plante avec des pétales de couleur.", "La fleur est rose.", "the flower", "The flower is pink.", ["fleurs"]],
    manger: ["manger", "verb", "", "mɑ̃ʒe", "Say “mon-zhay”, with the nasal ɑ̃.", "Mettre de la nourriture dans la bouche.", "Nous mangeons à midi.", "to eat", "We eat at noon.", ["mangé", "mangez"]],
    fraise: ["la fraise", "noun", "f", "la fʁɛz", "Say “lah frez”, with a French r from the throat.", "Un petit fruit rouge et sucré.", "J'aime les fraises.", "the strawberry", "I like strawberries.", ["fraises"]],
    cuisine: ["la cuisine", "noun", "f", "la kɥizin", "Say “lah kwee-zeen”.", "La pièce de la maison où on prépare les repas.", "Papa est dans la cuisine.", "the kitchen", "Dad is in the kitchen.", ["cuisines"]],
  };
  const ALIASES = { strawberry: "fraise" };
  const bare = (text) => text.toLowerCase().replace(/^(le |la |les |l'|un |une )/, "").trim();

  // Saved cards for the screenshots: the same sample content, with a level and history.
  window.__sampleCard = (key) => {
    const [french, kind, gender, ipa, say_it, definition_fr, example_fr, translation, example_translation, homophones] = CARDS[key];
    return { french, word: bare(french), asked: bare(french), kind, gender, ipa, say_it, definition_fr, example_fr, translation,
      example_translation, homophones, emoji: "", svg: DRAWINGS[key] };
  };

  window.__answers = (prompt) => {
    const asked = prompt.match(/Word from the learner: (.*)\n/);
    if (asked) {
      const key = ALIASES[bare(asked[1])] || bare(asked[1]);
      return CARDS[key] ? { status: "ok", ...window.__sampleCard(key) } : undefined;
    }
    if (prompt.startsWith("You write reading practice")) {
      return { status: "ok", title: "Le chat a soif", title_tr: "The cat is thirsty",
        text_fr: "Le petit chat boit de l'eau dans la cuisine.", translation: "The little cat drinks water in the kitchen.", source: null,
        glossary: [{ fr: "petit", base: "petit", meaning: "little, small" }, { fr: "boit", base: "boire", meaning: "drinks" }, { fr: "cuisine", base: "la cuisine", meaning: "kitchen" }],
        questions: [
          { type: "choice", q: "Qui boit de l'eau ?", q_tr: "Who is drinking water?", options: ["Le chien", "Le petit chat", "La femme"],
            options_tr: ["The dog", "The little cat", "The woman"], answer: 1, explain: "Le texte dit : le petit chat boit.", explain_tr: "The text says: the little cat drinks." },
          { type: "choice", q: "Où est le chat ?", q_tr: "Where is the cat?", options: ["Dans le jardin", "Dans la cuisine", "Dans la rue"],
            options_tr: ["In the garden", "In the kitchen", "In the street"], answer: 1, explain: "Il est dans la cuisine.", explain_tr: "It is in the kitchen." }] };
    }
    if (prompt.startsWith("You set writing practice")) {
      return { prompt: "Écris une phrase sur ton petit déjeuner.", prompt_tr: "Write one sentence about your breakfast.",
        use_words: ["le pain", "manger", "l'eau"], length: "one sentence", hint: "Le matin, je mange ...", hint_tr: "In the morning, I eat ..." };
    }
    if (prompt.startsWith("You correct French writing")) {
      return { score: 80, verdict: "Très bien !", verdict_tr: "Very good!", corrected: "Le matin, je mange du pain et je bois de l'eau.",
        mistakes: [
          { wrong: "le pain", right: "du pain", why: "On dit « du pain » pour un peu de pain.", why_tr: "Say “du pain” for some bread." },
          { wrong: "l'eau", right: "de l'eau", why: "On dit « de l'eau » pour un peu d'eau.", why_tr: "Say “de l'eau” for some water." }],
        good: "Ta phrase est claire et simple.", good_tr: "Your sentence is clear and simple.",
        next: "Après manger ou boire, pense à du, de la, de l'.", next_tr: "After manger or boire, think of du, de la, de l'.",
        new_words: [{ fr: "le petit déjeuner", meaning: "breakfast" }, { fr: "le matin", meaning: "the morning" }] };
    }
    if (prompt.startsWith("List French synonyms of")) {
      return { synonyms: /"le chat"/.test(prompt) ? ["le matou", "le minou"] : [] };
    }
    return undefined;
  };
})();
