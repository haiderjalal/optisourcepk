import { LogoMark } from "@/components/shared/LogoMark";
import { cn } from "@/retail/lib/utils";

/**
 * The OptiSource PK eye mark, shown wherever the retail app shows its logo.
 * Sized by width, as the mark's artwork is; a width in `className` takes priority.
 */
export function OptiSourceMark({
  className,
  tone = "colour",
}: {
  className?: string;
  /** "inverted" for navy grounds. */
  tone?: "colour" | "inverted";
}) {
  const hasWidth = /(^|\s)w-/.test(className ?? "");
  return (
    <LogoMark tone={tone} className={cn(!hasWidth && "w-12", className)} />
  );
}
