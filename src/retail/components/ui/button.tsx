import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/retail/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-retail-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[transform,background-color,box-shadow,color,border-color] duration-200 ease-retail-out outline-none select-none focus-visible:border-retail-ring focus-visible:ring-3 focus-visible:ring-retail-ring/50 motion-safe:active:not-aria-[haspopup]:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-retail-destructive aria-invalid:ring-3 aria-invalid:ring-retail-destructive/20 dark:aria-invalid:border-retail-destructive/50 dark:aria-invalid:ring-retail-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-retail-primary text-retail-primary-foreground hover:bg-retail-primary/90 motion-safe:hover:-translate-y-px hover:shadow-[0_12px_24px_-14px_var(--brand)]",
        outline:
          "border-retail-border bg-retail-background hover:bg-retail-muted hover:text-retail-foreground aria-expanded:bg-retail-muted aria-expanded:text-retail-foreground dark:border-retail-input dark:bg-retail-input/30 dark:hover:bg-retail-input/50",
        secondary:
          "bg-retail-secondary text-retail-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-retail-secondary aria-expanded:text-retail-secondary-foreground",
        ghost:
          "hover:bg-retail-muted hover:text-retail-foreground aria-expanded:bg-retail-muted aria-expanded:text-retail-foreground dark:hover:bg-retail-muted/50",
        destructive:
          "bg-retail-destructive/10 text-retail-destructive hover:bg-retail-destructive/20 focus-visible:border-retail-destructive/40 focus-visible:ring-retail-destructive/20 dark:bg-retail-destructive/20 dark:hover:bg-retail-destructive/30 dark:focus-visible:ring-retail-destructive/40",
        link: "text-retail-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-retail-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-retail-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-4 text-[0.95rem] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-retail-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-retail-lg",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
