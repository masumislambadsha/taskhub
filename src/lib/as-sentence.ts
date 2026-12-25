/** A text that a person typed, for the middle of one of ours: it ends like a sentence, so that ours can go on after it. */
export function asSentence(text: string): string {
  if (!text || /[.!?।]$/.test(text)) return text;
  return `${text}${/[\u0980-\u09ff]/.test(text) ? "।" : "."}`;
}
