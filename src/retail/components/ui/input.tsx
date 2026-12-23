import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/retail/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-retail-lg border border-retail-input bg-retail-card px-3 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-retail-foreground placeholder:text-retail-muted-foreground focus-visible:border-retail-ring focus-visible:ring-3 focus-visible:ring-retail-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-retail-input/50 disabled:opacity-50 aria-invalid:border-retail-destructive aria-invalid:ring-3 aria-invalid:ring-retail-destructive/20 md:text-sm dark:bg-retail-input/30 dark:disabled:bg-retail-input/80 dark:aria-invalid:border-retail-destructive/50 dark:aria-invalid:ring-retail-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
