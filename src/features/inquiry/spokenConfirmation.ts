/**
 * The spoken reply after a successful submission.
 *
 * Kept short and in plain words so it is clear through a phone speaker. The
 * reference is spelled out letter by letter, so it can be read back or written down.
 */
export function submissionSpeech(reference: string | undefined): string {
  const opening = "Thank you. Your query has been submitted.";
  if (!reference) return opening;
  const spelled = reference.replace(/-/g, ", ").split("").join(" ");
  return `${opening} Your reference number is ${spelled}.`;
}

/**
 * Speaks text aloud at full volume. Returns false where the browser has no
 * speech synthesis, so callers can rely on the on-screen message instead.
 */
export function speakAloud(text: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window))
    return false;

  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  const englishVoice = synth
    .getVoices()
    .find((voice) => voice.lang.startsWith("en"));
  if (englishVoice) utterance.voice = englishVoice;
  utterance.lang = englishVoice?.lang ?? "en-US";
  utterance.volume = 1;
  utterance.rate = 0.95;
  synth.speak(utterance);
  return true;
}
