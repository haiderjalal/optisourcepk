import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/retail/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-retail-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-retail-ring focus-visible:ring-[3px] focus-visible:ring-retail-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-retail-destructive aria-invalid:ring-retail-destructive/20 dark:aria-invalid:ring-retail-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-retail-primary text-retail-primary-foreground [a]:hover:bg-retail-primary/80",
        secondary:
          "bg-retail-secondary text-retail-secondary-foreground [a]:hover:bg-retail-secondary/80",
        destructive:
          "bg-retail-destructive/10 text-retail-destructive focus-visible:ring-retail-destructive/20 dark:bg-retail-destructive/20 dark:focus-visible:ring-retail-destructive/40 [a]:hover:bg-retail-destructive/20",
        outline:
          "border-retail-border text-retail-foreground [a]:hover:bg-retail-muted [a]:hover:text-retail-muted-foreground",
        ghost:
          "hover:bg-retail-muted hover:text-retail-muted-foreground dark:hover:bg-retail-muted/50",
        link: "text-retail-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
