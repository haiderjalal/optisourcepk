import { cn } from "@/lib/utils";

const BAR_DELAYS_MS = [0, 160, 80, 240, 120];

/**
 * A row of bars that moves while someone is speaking. Motion is only applied
 * when the visitor has not asked for reduced motion; otherwise the bars stay still.
 */
export function VoiceWaveform({
  active,
  tone,
}: {
  active: boolean;
  tone: "assistant" | "visitor" | "idle";
}) {
  return (
    <div className="flex h-12 items-center justify-center gap-1.5" aria-hidden>
      {BAR_DELAYS_MS.map((delay, index) => (
        <span
          key={index}
          style={{ animationDelay: `${delay}ms` }}
          className={cn(
            "w-1.5 rounded-full transition-[height,background-color] duration-300",
            tone === "assistant" && "bg-accent-600",
            tone === "visitor" && "bg-emerald-600",
            tone === "idle" && "bg-navy-200",
            active ? "h-12 motion-safe:animate-pulse" : "h-3",
          )}
        />
      ))}
    </div>
  );
}
