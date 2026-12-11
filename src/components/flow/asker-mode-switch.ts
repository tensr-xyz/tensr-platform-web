/**
 * TEN-205 C3 / L7: detect Plan/Agent mode-switch invites and internal prompt leaks
 * so Can ask never sees those chips or "Corrected sentence:" text.
 */

/** Matches slash forms ("Plan/Agent") and "switch the chat to Agent mode". */
export const ASKER_MODE_SWITCH_RE =
  /\b(?:switch\s+(?:the\s+chat\s+to\s+|(?:to\s+)?)(?:plan|agent)(?:\s*\/\s*(?:plan|agent))?\s*mode|proceed\s+in\s+(?:plan|agent)(?:\s*\/\s*(?:plan|agent))?\s*mode|plan\s*\/\s*agent\s*mode|plan\s+mode\s+or\s+agent\s+mode|this\s+chat\s+is\s+in\s+ask\s+mode|would\s+you\s+like\s+me\s+to\s+proceed)/i;

export const CORRECTED_SENTENCE_RE = /^\s*corrected\s+sentence\s*:\s*/im;

export function offersAskerModeSwitch(text: string): boolean {
  return ASKER_MODE_SWITCH_RE.test(String(text || ''));
}

export function clarificationOffersAskerModeSwitch(options: string[]): boolean {
  return (options || []).some(option => offersAskerModeSwitch(option));
}
