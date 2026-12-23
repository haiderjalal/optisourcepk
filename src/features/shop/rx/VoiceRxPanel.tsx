"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  MicIcon,
  SquareIcon,
  Trash2Icon,
  WandSparklesIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import {
  rxVoiceFill,
  type RxVoiceFill,
  type VoiceCustomer,
} from "@/features/shop/rx/voiceFill";

type Lang = "en-US" | "ur-PK";

const LANGUAGES: { value: Lang; label: string }[] = [
  { value: "en-US", label: "English" },
  { value: "ur-PK", label: "اردو" },
];

const EXAMPLE =
  "patient Usman Khan, power minus 2.75 and minus 1.75, excess 250, addition plus 1, dia 70, IPD 64, lens progressive Essilor 1.67, coating blue cut, quantity 1, discount 5";

/** Hints for the error codes a browser's speech recogniser reports. */
const VOICE_ERROR_HINTS: Record<string, string> = {
  "not-allowed":
    "Chrome did not allow the microphone for this page. Click the lock icon in the address bar, set Microphone to Allow, then reload.",
  "service-not-allowed":
    "Chrome's speech service is not allowed on this page. Open the app on its https:// address and try again.",
  "audio-capture":
    "No microphone was found. Check the microphone is connected.",
  network: "Voice entry needs an internet connection. Check it and try again.",
  "language-not-supported":
    "This browser does not support the selected language. Choose English.",
};

function voiceErrorMessage(code: string): string {
  const hint = VOICE_ERROR_HINTS[code];
  const head = `Voice entry stopped (error: ${code}).`;
  return hint
    ? `${head} ${hint}`
    : `${head} Press Start speaking to try again.`;
}

// The browser speech API is not in every TypeScript DOM lib, so it is typed here.
interface SpeechResultItem {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechEvent {
  resultIndex: number;
  results: ArrayLike<SpeechResultItem>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechConstructor = new () => SpeechRecognitionLike;

const noopSubscribe = () => () => {};

function getSpeechConstructor(): SpeechConstructor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechConstructor;
    webkitSpeechRecognition?: SpeechConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function joinText(...parts: string[]): string {
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" ");
}

export function VoiceRxPanel({
  customers,
  onApply,
}: {
  customers: VoiceCustomer[];
  onApply: (fill: RxVoiceFill) => void;
}) {
  // Null on the server; the browser check runs after hydration.
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => getSpeechConstructor() !== null,
    () => null,
  );
  const [lang, setLang] = useState<Lang>("en-US");
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [filled, setFilled] = useState<
    { label: string; value: string }[] | null
  >(null);
  const [notes, setNotes] = useState<string[]>([]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // True while the user wants the mic on; browsers end a session after a pause,
  // so it is restarted while this is still true.
  const keepListening = useRef(false);

  useEffect(() => {
    return () => {
      keepListening.current = false;
      recognitionRef.current?.abort();
    };
  }, []);

  const stop = () => {
    keepListening.current = false;
    recognitionRef.current?.stop();
    setListening(false);
    // Keep the words still being recognised.
    setTranscript((t) => joinText(t, interim));
    setInterim("");
  };

  const start = () => {
    const Constructor = getSpeechConstructor();
    if (!Constructor) return;

    const recognition = new Constructor();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      if (finalText) setTranscript((t) => joinText(t, finalText));
      setInterim(interimText);
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      keepListening.current = false;
      setListening(false);
      toast.error(voiceErrorMessage(event.error || "unknown"), {
        duration: 12000,
      });
    };

    recognition.onend = () => {
      if (keepListening.current) {
        try {
          recognition.start();
          return;
        } catch {
          keepListening.current = false;
          toast.error(voiceErrorMessage("restart-failed"));
        }
      }
      keepListening.current = false;
      setListening(false);
      setInterim("");
    };

    recognitionRef.current = recognition;
    setFilled(null);
    setNotes([]);
    try {
      keepListening.current = true;
      recognition.start();
      setListening(true);
    } catch {
      keepListening.current = false;
      setListening(false);
      toast.error(voiceErrorMessage("start-failed"));
    }
  };

  const toggle = () => (listening ? stop() : start());

  const changeLang = (next: Lang) => {
    if (listening) stop();
    setLang(next);
  };

  const fill = () => {
    if (listening) stop();
    const spoken = joinText(transcript, interim);
    const today = new Date().toISOString().slice(0, 10);
    const result = rxVoiceFill(spoken, today, customers);
    setNotes(result.notes);
    setFilled(result.filled);
    if (result.filled.length === 0) {
      toast.error(
        result.notes[0] ??
          "Nothing was recognised. Try again or type the order.",
      );
      return;
    }
    onApply(result.fill);
    toast.success(
      `${result.filled.length} field${result.filled.length === 1 ? "" : "s"} filled in. Check them before saving.`,
    );
  };

  const clear = () => {
    setTranscript("");
    setInterim("");
    setFilled(null);
    setNotes([]);
  };

  const shown = joinText(transcript, interim);

  return (
    <section
      aria-labelledby="rx-voice-title"
      className="shadow-lift rounded-2xl bg-white p-5 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="rx-voice-title"
            className="flex items-center gap-2 text-base font-semibold"
          >
            <WandSparklesIcon className="text-accent-600 size-5" aria-hidden />
            Fill by voice
          </h2>
          <p className="text-navy-500 text-sm">
            Speak the RX order, then check the fields before booking.
          </p>
        </div>
        <div
          role="radiogroup"
          aria-label="Speaking language"
          className="flex gap-1 rounded-lg bg-mist-100 p-1"
        >
          {LANGUAGES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={lang === option.value}
              onClick={() => changeLang(option.value)}
              className={
                lang === option.value
                  ? "text-navy-800 rounded-md bg-white px-3 py-1.5 text-sm font-semibold shadow-sm"
                  : "text-navy-500 hover:text-navy-700 rounded-md px-3 py-1.5 text-sm font-medium"
              }
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {supported === false && (
        <p className="text-navy-500 rounded-lg bg-mist-100 px-4 py-3 text-sm">
          Voice entry needs Chrome, Edge or Safari. You can still type the order
          below.
        </p>
      )}

      {supported !== false && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="lg"
              variant={listening ? "outline" : "primary"}
              onClick={toggle}
              aria-pressed={listening}
              disabled={supported === null}
            >
              {listening ? (
                <SquareIcon className="size-4" aria-hidden />
              ) : (
                <MicIcon className="size-4" aria-hidden />
              )}
              {listening ? "Stop listening" : "Start speaking"}
            </Button>
            {listening && (
              <span
                className="flex items-center gap-2 text-sm font-semibold text-emerald-700"
                role="status"
              >
                <span
                  className="size-2 animate-pulse rounded-full bg-emerald-600"
                  aria-hidden
                />
                Listening… {lang === "ur-PK" ? "(Urdu)" : "(English)"}
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <textarea
              aria-label="What was said"
              placeholder={`For example: ${EXAMPLE}`}
              value={shown}
              readOnly={listening}
              onChange={(e) => {
                setTranscript(e.target.value);
                setInterim("");
              }}
              rows={3}
              className={`${inputClass} min-h-24 resize-y`}
            />
            <p className="text-navy-400 text-xs">
              Speech is not always heard right. Fix any words here, then press
              Fill form.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={fill} disabled={!shown}>
              <WandSparklesIcon className="size-4" aria-hidden />
              Fill form
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={clear}
              disabled={!shown && !filled}
            >
              <Trash2Icon className="size-4" aria-hidden />
              Clear
            </Button>
          </div>

          {filled && filled.length > 0 && (
            <div className="space-y-2 border-t border-mist-200 pt-4">
              <p className="text-navy-700 text-sm font-semibold">Filled in</p>
              <ul className="flex flex-wrap gap-1.5">
                {filled.map((f) => (
                  <li
                    key={`${f.label}-${f.value}`}
                    className="bg-accent-50 text-accent-800 rounded-full px-2.5 py-1 text-xs font-medium"
                  >
                    {f.label}: <span className="font-mono">{f.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {notes.length > 0 && (
            <ul className="space-y-1 text-sm text-amber-700" role="status">
              {notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
