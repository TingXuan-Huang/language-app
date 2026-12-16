// Pronunciation on the page: say French aloud, and listen to the learner.
// Speaking uses the platform's Claude voice when this view offers it, else the browser's own
// French voice. Listening uses the platform's dictation (Chromium browsers and the desktop app).

import { use } from "./platform.js";

const SLOW_RATE = 0.7; // the slowest the Claude voice goes
const BROWSER_SLOW_RATE = 0.6;
const SETTLE_MS = 700; // after a finished phrase, wait this long for more, then stop listening
const MAX_LISTEN_MS = 7000;
const MIC_PROBLEMS = {
  unsupported: "This view can't listen. “Say it” works in Claude in Chrome or Edge, and in the Claude desktop app.",
  not_granted: "The microphone is off for this page. Everything else still works.",
  dismissed: "The microphone request was closed. Click “Say it” to try again.",
  busy: "The microphone is busy. Try again in a moment.",
};

let tts = null;
let dictation = null;
let listening = null; // the current listen() call: {finals, partial, resolve, onPartial, timer}

export async function initSpeech() {
  [tts, dictation] = await Promise.all([use("tts"), use("dictation")]);
  if (dictation) {
    dictation.onPartial(({ text }) => {
      if (!listening) return;
      listening.partial = text;
      listening.onPartial?.(text);
    });
    dictation.onFinal(({ text }) => {
      if (!listening) return;
      listening.finals.push(text);
      clearTimeout(listening.timer);
      listening.timer = setTimeout(stopListening, SETTLE_MS);
    });
    dictation.onState(({ state }) => {
      if (state === "idle") finishListening();
    });
  }
}

// True, false, or null while the browser has not listed its voices yet. Only matters without tts.
export function hasFrenchVoice() {
  if (tts) return true;
  if (!window.speechSynthesis) return false;
  const voices = speechSynthesis.getVoices();
  return voices.length ? voices.some((voice) => voice.lang.startsWith("fr")) : null;
}

export function speak(text, slow = false) {
  if (tts) {
    tts.speak(text, { language: "fr-FR", rate: slow ? SLOW_RATE : 1 }).catch((error) => {
      if (error?.code === "not_granted") {
        tts = null;
        browserSpeak(text, slow);
      }
    });
    return;
  }
  browserSpeak(text, slow);
}

export function stopSpeaking() {
  if (tts) tts.stop();
  else if (window.speechSynthesis) speechSynthesis.cancel();
}

export function canListen() {
  return Boolean(dictation);
}

// Listens for one short phrase. Must be called straight from a click. Resolves with what was
// heard (a list with one phrase), or [] if nothing was heard. `onPartial` gets live guesses.
export function listen(onPartial) {
  return new Promise((resolve, reject) => {
    if (!dictation) {
      reject(new Error("unsupported"));
      return;
    }
    stopSpeaking();
    listening = { finals: [], partial: "", resolve, onPartial, timer: setTimeout(stopListening, MAX_LISTEN_MS) };
    dictation.start().catch((error) => {
      clearTimeout(listening?.timer);
      listening = null;
      reject(new Error(error?.code || "failed"));
    });
  });
}

export function micProblem(error) {
  return MIC_PROBLEMS[error.message] || `The microphone did not work (${error.message}).`;
}

function stopListening() {
  if (dictation) dictation.stop().catch(() => {}).finally(finishListening);
}

function finishListening() {
  const done = listening;
  if (!done) return;
  listening = null;
  clearTimeout(done.timer);
  const text = (done.finals.join(" ").trim() || done.partial.trim());
  done.resolve(text ? [text] : []);
}

function browserSpeak(text, slow) {
  if (!window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  utterance.rate = slow ? BROWSER_SLOW_RATE : 0.95;
  const voices = speechSynthesis.getVoices();
  const voice = voices.find((option) => option.lang === "fr-FR") || voices.find((option) => option.lang.startsWith("fr"));
  if (voice) utterance.voice = voice;
  if (speechSynthesis.speaking || speechSynthesis.pending) {
    speechSynthesis.cancel(); // some browsers drop a word spoken in the same instant as a cancel
    setTimeout(() => speechSynthesis.speak(utterance), 60);
  } else {
    speechSynthesis.speak(utterance);
  }
}
