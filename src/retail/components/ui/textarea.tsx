import * as React from "react"
import { cn } from "@/retail/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-retail-lg border border-retail-input bg-transparent px-2.5 py-2 text-base transition-colors outline-none placeholder:text-retail-muted-foreground focus-visible:border-retail-ring focus-visible:ring-3 focus-visible:ring-retail-ring/50 disabled:cursor-not-allowed disabled:bg-retail-input/50 disabled:opacity-50 aria-invalid:border-retail-destructive aria-invalid:ring-3 aria-invalid:ring-retail-destructive/20 md:text-sm dark:bg-retail-input/30 dark:disabled:bg-retail-input/80 dark:aria-invalid:border-retail-destructive/50 dark:aria-invalid:ring-retail-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
