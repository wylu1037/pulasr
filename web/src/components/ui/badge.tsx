import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-none border px-0 font-mono text-xs leading-none transition [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    defaultVariants: { variant: "default" },
    variants: {
      variant: {
        amber: "border-amber/60 bg-amber/10 text-amber",
        azure: "border-azure/60 bg-azure/10 text-azure",
        default: "border-transparent text-phosphor",
        destructive: "border-transparent text-destructive",
        info: "border-info/60 bg-info/10 text-info",
        platformNewApi: "h-5 rounded-sm border-transparent bg-platform-green-bg px-1.5 text-platform-green",
        platformSub2Api: "h-5 rounded-sm border-transparent bg-platform-violet-bg px-1.5 text-platform-violet",
        outline: "border-transparent text-muted-foreground",
        signal: "border-signal bg-signal/12 text-signal",
        solid: "border-phosphor bg-phosphor text-void",
        violet: "border-violet/60 bg-violet/10 text-violet",
        warning: "border-transparent text-warning",
      },
    },
  }
);

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      { className: cn(badgeVariants({ variant }), className) },
      props
    ),
    render,

    state: { slot: "badge", variant },
  });
}

export { Badge, badgeVariants };
