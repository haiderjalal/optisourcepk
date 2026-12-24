import {
  VOICE_NOTE_MIME_TYPES,
  type VoiceNoteMimeType,
} from "@/lib/voice-note";

/** Preferred recording containers, in order. Chrome and Firefox use WebM, Safari uses MP4. */
const PREFERRED_TYPES: readonly VoiceNoteMimeType[] = VOICE_NOTE_MIME_TYPES;

/** The first container this browser can record, or null when it cannot record at all. */
export function pickRecordingMimeType(): VoiceNoteMimeType | null {
  if (typeof MediaRecorder === "undefined") return null;
  return (
    PREFERRED_TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null
  );
}

/** Reads a blob as base64 without the `data:` prefix, the form the server expects. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      if (comma < 0) {
        reject(new Error("The recording could not be read."));
        return;
      }
      resolve(result.slice(comma + 1));
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error("The recording could not be read."));
    reader.readAsDataURL(blob);
  });
}
