import { cn } from "@/retail/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("shimmer rounded-retail-md bg-retail-muted", className)}
      {...props}
    />
  )
}

export { Skeleton }
