import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent font-medium whitespace-nowrap outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40 data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    compoundVariants: [
      {
        class: "active:opacity-80",
        variant: ["default", "destructive", "outline", "primary", "signal"],
      },
    ],
    defaultVariants: { size: "default", variant: "default" },
    variants: {
      size: {
        default: "h-10 px-3.5 text-sm",
        icon: "size-9",
        "icon-sm": "size-8",
        lg: "h-11 px-5 text-sm",
        sm: "h-8 gap-1.5 px-2.5 text-xs",
      },
      variant: {
        default:
          "border-border bg-background text-foreground hover:bg-muted",
        destructive:
          "border-destructive bg-destructive/15 text-destructive hover:bg-destructive hover:text-white active:bg-destructive/70 active:text-white",
        ghost:
          "text-muted-foreground hover:bg-muted hover:text-foreground",
        link: "text-phosphor underline-offset-4 hover:underline active:text-phosphor-bright",
        outline:
          "border-border bg-background text-muted-foreground hover:border-line-strong hover:bg-muted hover:text-foreground",
        primary:
          "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
        terminal:
          "border-ring/55 bg-accent/50 text-accent-foreground hover:border-ring hover:bg-accent",
        signal:
          "bg-signal text-void shadow-signal-control hover:bg-signal-soft hover:shadow-glow-signal active:bg-signal",
      },
    },
  }
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      className={cn(buttonVariants({ className, size, variant }))}
      data-size={size}
      data-slot="button"
      data-variant={variant}
      {...props}
    />
  );
}

export { Button, buttonVariants };
