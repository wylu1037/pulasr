import type * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 py-1 text-base text-foreground outline-none transition-colors md:text-sm",
        "placeholder:text-muted-foreground selection:bg-accent",
        "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/15",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40",
        "aria-invalid:border-destructive aria-invalid:shadow-glow-destructive",
        "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:font-medium file:font-mono file:text-foreground file:text-xs",
        className
      )}
      data-slot="input"
      type={type}
      {...props}
    />
  );
}

export { Input };
