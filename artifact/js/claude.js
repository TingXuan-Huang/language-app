// Asking Claude from the page: the model, whether Claude and web search can be used here, and
// one place that turns Claude's errors into messages for the learner. Calls run on the viewer's
// own Claude account, so no API key is needed.

import { use } from "./platform.js";

export const MODEL = { model: "claude-sonnet-5-5", modelTier: "default" }; // the model you chose for the agent
export const QUICK = { modelTier: "quick" }; // a fast model for small yes/no checks

const BLOCKING = ["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"];
let blocked = false; // the viewer or their organization turned Claude off for this page

export class ClaudeError extends Error {}

export async function claudeAvailable() {
  return !blocked && Boolean(await use("sample"));
}

export async function sampler() {
  return use("sample");
}

// True when this view lets Claude search the web.
export async function canSearch() {
  const sample = await use("sample");
  const limits = sample ? await sample.limits().catch(() => null) : null;
  return Boolean(limits?.webSearch);
}

// Runs one call to Claude; any failure becomes a ClaudeError with a message for the learner.
export async function ask(call) {
  try {
    return await call();
  } catch (error) {
    throw new ClaudeError(explain(error));
  }
}

function explain(error) {
  const code = error?.code;
  if (BLOCKING.includes(code)) {
    blocked = true;
    return "Claude isn't allowed for this page, so this needs Claude and can't run. The ten demo words still work.";
  }
  if (code === "rate_limited") return "You've reached a Claude usage limit for now. Try again later.";
  if (code === "session_expired") return "Sign in to Claude again, then try again.";
  if (code === "invalid_json") return "Claude's answer couldn't be read. Try again.";
  if (code === "refused") return "Claude declined this one. Try something different.";
  if (code === "cancelled") return "Stopped.";
  return "Couldn't reach Claude. Check your connection and try again.";
}
