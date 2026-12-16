// What the page can use from Claude's artifact platform: asking Claude, the database, the voice,
// the microphone and file uploads. Each one resolves to its tools, or null when this view
// can't use it; the app then carries on without that feature.

const asked = {};

export function use(name) {
  if (!asked[name]) {
    asked[name] = window.claude?.use
      ? Promise.resolve(window.claude.use(name)).catch(() => null)
      : Promise.resolve(null);
  }
  return asked[name];
}
