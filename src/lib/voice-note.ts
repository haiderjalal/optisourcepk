/**
 * Limits and formats for a voice message attached to a trade inquiry.
 *
 * Shared by the form (to record and check before sending) and the server (to
 * validate what arrives), so both agree on what a valid recording is.
 */

export const VOICE_NOTE_MIME_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
] as const;

export type VoiceNoteMimeType = (typeof VOICE_NOTE_MIME_TYPES)[number];

export const MAX_VOICE_NOTE_SECONDS = 90;

/** Decoded size ceiling. At 32 kbps, 90 seconds is about 360 KB, so this leaves headroom. */
export const MAX_VOICE_NOTE_BYTES = 700 * 1024;

/** Base64 grows data by 4/3, so the encoded length is the byte ceiling rounded up to a 3-byte group. */
export const MAX_VOICE_NOTE_BASE64_LENGTH =
  Math.ceil(MAX_VOICE_NOTE_BYTES / 3) * 4;

const FILE_EXTENSIONS: Record<VoiceNoteMimeType, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/ogg": "ogg",
};

export function voiceNoteExtension(mimeType: VoiceNoteMimeType): string {
  return FILE_EXTENSIONS[mimeType];
}
