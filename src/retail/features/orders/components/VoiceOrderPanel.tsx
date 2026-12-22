"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { UseFormReturn } from "react-hook-form";
import {
  MicIcon,
  SquareIcon,
  Trash2Icon,
  WandSparklesIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Segmented } from "@/retail/components/shared/Segmented";
import { Button } from "@/retail/components/ui/button";
import { Textarea } from "@/retail/components/ui/textarea";
import { EMPTY_LINE } from "@/retail/features/orders/components/ItemLines";
import {
  parseOrderSpeech,
  type VoiceFillEntry,
} from "@/retail/features/orders/voice/parseOrderSpeech";
import { cn } from "@/retail/lib/utils";
import type {
  OrderFormValues,
  OrderInput,
} from "@/retail/lib/validations/order.schema";

type Form = UseFormReturn<OrderFormValues, unknown, OrderInput>;
type Lang = "en-US" | "ur-PK";

const LANGUAGES: { value: Lang; label: string }[] = [
  { value: "en-US", label: "English" },
  { value: "ur-PK", label: "اردو" },
];

const EXAMPLE =
  "power minus 2.75 and minus 1.75, excess 250, addition plus 1, prescribed by Dr Ahmed, checked by Ali, delivery 3 days, lens stock";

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

/** The message shown for a recogniser error; always includes the code so it can be reported. */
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

/** Chrome and Edge expose `webkitSpeechRecognition`; Safari does too. */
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

/** Writes the parsed values into the form, adding item lines if a value needs one. */
function applyEntries(form: Form, entries: VoiceFillEntry[]) {
  const itemIndexes = entries.flatMap((e) => {
    const m = /^items\.(\d+)\./.exec(e.path);
    return m ? [Number(m[1])] : [];
  });
  const items = form.getValues("items");
  const needed = Math.max(0, ...itemIndexes.map((i) => i + 1));
  if (needed > items.length) {
    form.setValue("items", [
      ...items,
      ...Array.from({ length: needed - items.length }, () => ({
        ...EMPTY_LINE,
      })),
    ]);
  }

  const validate = form.formState.isSubmitted;
  for (const entry of entries) {
    form.setValue(
      entry.path as Parameters<Form["setValue"]>[0],
      entry.value as never,
      { shouldDirty: true, shouldValidate: validate },
    );
  }

  const touchesRx = entries.some((e) => e.path.startsWith("rx."));
  if (touchesRx && form.getValues("rx_source") === "none") {
    form.setValue("rx_source", "own");
  }
}

/**
 * Fill the order by speaking it. The browser turns speech into text, the
 * parser reads the fields, and the form is filled. The user checks the form
 * and saves as usual; nothing is saved by voice alone.
 */
export function VoiceOrderPanel({
  form,
  today,
}: {
  form: Form;
  today: string;
}) {
  // Null on the server, so the first render matches and the browser check runs after hydration.
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => getSpeechConstructor() !== null,
    () => null,
  );
  const [lang, setLang] = useState<Lang>("en-US");
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [filled, setFilled] = useState<VoiceFillEntry[] | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // True while the user wants the mic on. Browsers end a session after a
  // pause, so the session is restarted while this is still true.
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
    // Keep the words still being recognised, so they are not lost on stop.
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
      // Silence and cancelling are normal, not errors worth showing.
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
    const result = parseOrderSpeech(spoken, today);
    setNotes(result.notes);
    setFilled(result.entries);
    if (result.entries.length === 0) {
      toast.error(result.notes[0] ?? "Nothing was recognised.");
      return;
    }
    applyEntries(form, result.entries);
    form.setFocus("name");
    toast.success(
      `${result.entries.length} field${result.entries.length === 1 ? "" : "s"} filled in. Check them before saving.`,
    );
  };

  const clear = () => {
    setTranscript("");
    setInterim("");
    setNotes([]);
    setFilled(null);
  };

  const shown = joinText(transcript, interim);

  return (
    <section aria-labelledby="voice-title" className="card-surface p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="voice-title"
            className="flex items-center gap-2 text-lg font-semibold"
          >
            <WandSparklesIcon className="text-retail-coat-violet size-5" />
            Fill by voice
          </h2>
          <p className="text-retail-muted-foreground text-sm">
            Speak the order, then check the fields before saving.
          </p>
        </div>
        <Segmented
          label="Speaking language"
          value={lang}
          onChange={changeLang}
          options={LANGUAGES}
          className="w-full sm:w-auto sm:min-w-[14rem]"
        />
      </div>

      {supported === false && (
        <p className="text-retail-muted-foreground rounded-retail-lg bg-retail-muted px-4 py-3 text-sm">
          Voice entry needs Chrome, Edge or Safari. You can still type the order
          in the form.
        </p>
      )}

      {supported !== false && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="lg"
              variant={listening ? "destructive" : "default"}
              onClick={toggle}
              aria-pressed={listening}
              className="rounded-retail-xl"
              disabled={supported === null}
            >
              {listening ? <SquareIcon /> : <MicIcon />}
              {listening ? "Stop listening" : "Start speaking"}
            </Button>
            {listening && (
              <span
                className="text-retail-success flex items-center gap-2 text-sm font-semibold"
                role="status"
              >
                <span className="bg-retail-success size-2 animate-pulse rounded-full" />
                Listening… {lang === "ur-PK" ? "(Urdu)" : "(English)"}
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <Textarea
              aria-label="What was said"
              placeholder={`For example: ${EXAMPLE}`}
              value={shown}
              readOnly={listening}
              onChange={(e) => {
                setTranscript(e.target.value);
                setInterim("");
              }}
              rows={3}
              className={cn(
                "min-h-24",
                listening && "text-retail-muted-foreground",
              )}
            />
            <p className="text-retail-muted-foreground text-xs">
              Speech is not always heard right. Fix any words here, then press
              Fill form.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={fill}
              disabled={!shown}
              className="rounded-retail-xl"
            >
              <WandSparklesIcon /> Fill form
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={clear}
              disabled={!shown && !filled}
              className="text-retail-muted-foreground"
            >
              <Trash2Icon /> Clear
            </Button>
          </div>

          {filled && filled.length > 0 && (
            <div className="space-y-2 border-t pt-4">
              <p className="text-sm font-semibold">Filled in</p>
              <ul className="flex flex-wrap gap-1.5">
                {filled.map((e) => (
                  <li
                    key={e.path}
                    className="bg-retail-accent text-retail-accent-foreground rounded-full px-2.5 py-1 text-xs font-medium"
                  >
                    {e.label}:{" "}
                    <span className="font-retail-mono">{e.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {notes.length > 0 && (
            <ul
              className="text-retail-destructive space-y-1 text-sm"
              role="status"
            >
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