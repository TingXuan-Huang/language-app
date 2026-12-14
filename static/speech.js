// Pronunciation in the browser: say French text aloud, and listen to the learner.
// Uses the browser's built-in Web Speech API: nothing to install, no key.

const SLOW_RATE = 0.6;
const NORMAL_RATE = 0.95;
const MIC_PROBLEMS = {
  "unsupported": "This browser cannot listen. Use Chrome, Edge or Safari for “Say it”.",
  "not-allowed": "The browser blocked the microphone. Allow it for this page, then try again.",
  "service-not-allowed": "The browser blocked speech recognition. Check its microphone settings.",
  "audio-capture": "No microphone was found.",
  "network": "Speech recognition needs an internet connection.",
};

function frenchVoice() {
  const voices = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  return voices.find((voice) => voice.lang === "fr-FR") || voices.find((voice) => voice.lang.startsWith("fr"));
}

// True, false, or null when the browser has not listed its voices yet.
export function hasFrenchVoice() {
  if (!window.speechSynthesis) return false;
  return speechSynthesis.getVoices().length ? Boolean(frenchVoice()) : null;
}

export function speak(text, slow = false) {
  if (!window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  utterance.rate = slow ? SLOW_RATE : NORMAL_RATE;
  const voice = frenchVoice();
  if (voice) utterance.voice = voice;
  if (speechSynthesis.speaking || speechSynthesis.pending) {
    // Stop what is playing first. Some browsers drop a word spoken in the same instant as a cancel.
    speechSynthesis.cancel();
    setTimeout(() => speechSynthesis.speak(utterance), 60);
  } else {
    speechSynthesis.speak(utterance);
  }
}

export function canListen() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

// Listens for one phrase of French. Resolves with what the recognizer thinks it heard,
// best guess first; an empty list means it heard nothing.
export function listen() {
  return new Promise((resolve, reject) => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      reject(new Error("unsupported"));
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "fr-FR";
    recognition.maxAlternatives = 5;
    let heard = [];
    recognition.onresult = (event) => {
      heard = Array.from(event.results[0], (guess) => guess.transcript.trim());
    };
    recognition.onerror = (event) => {
      if (event.error !== "no-speech") reject(new Error(event.error));
    };
    recognition.onend = () => resolve(heard);
    recognition.start();
  });
}

export function micProblem(error) {
  return MIC_PROBLEMS[error.message] || `The microphone did not work (${error.message}).`;
}
