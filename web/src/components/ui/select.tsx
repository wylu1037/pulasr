"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import { IconCheck as CheckIcon, IconChevronDown as ChevronDownIcon } from "@tabler/icons-react";

import { cn } from "@/lib/utils";
import { ScrollBar } from "@/components/ui/scroll-area";

function Select({ ...props }: SelectPrimitive.Root.Props<string>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}

function SelectGroup({ ...props }: SelectPrimitive.Group.Props) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

function SelectValue({ ...props }: SelectPrimitive.Value.Props) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & { size?: "sm" | "default" }) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        "flex w-fit items-center justify-between gap-3 whitespace-nowrap rounded-none border border-transparent bg-panel px-3 py-2 font-mono text-foreground text-sm outline-none transition data-[size=default]:h-10 data-[size=sm]:h-8",
        "focus-visible:border-line-strong focus-visible:shadow-glow",
        "data-disabled:cursor-not-allowed data-disabled:opacity-40",
        "aria-invalid:border-destructive",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      data-size={size}
      data-slot="select-trigger"
      {...props}
    >
      {children}
      <SelectPrimitive.Icon
        data-slot="select-icon"
        className="text-phosphor-dim"
        render={<ChevronDownIcon />}
      />
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  align = "center",
  ...props
}: SelectPrimitive.Popup.Props & Pick<SelectPrimitive.Positioner.Props, "align">) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        alignItemWithTrigger={false}
        align={align}
        className="isolate z-50"
        sideOffset={4}
      >
        <SelectPrimitive.Popup
          className={cn(
            "max-h-[min(var(--available-height),320px)] min-w-(--anchor-width) overflow-hidden rounded-none border border-line bg-popover p-1.5 text-popover-foreground shadow-panel outline-none motion-reduce:!animate-none",
            "data-[side=bottom]:data-open:animate-select-fold-in-down data-[side=top]:data-open:animate-select-fold-in-up",
            "data-[side=bottom]:data-closed:animate-select-fold-out-up data-[side=top]:data-closed:animate-select-fold-out-down",
            className
          )}
          data-slot="select-content"
          {...props}
        >
          <ScrollAreaPrimitive.Root className="relative" data-slot="scroll-area">
            <SelectPrimitive.List render={<ScrollAreaPrimitive.Viewport data-slot="scroll-area-viewport" />} className="max-h-[min(300px,calc(var(--available-height)-0.75rem))] overscroll-contain outline-none">
              <ScrollAreaPrimitive.Content style={{ minWidth: 0 }}>{children}</ScrollAreaPrimitive.Content>
            </SelectPrimitive.List>
            <ScrollBar />
          </ScrollAreaPrimitive.Root>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      className={cn(
        "px-2 py-1.5 font-bold font-mono text-3xs text-phosphor-dim uppercase tracking-terminal-xl",
        className
      )}
      data-slot="select-label"
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      className={cn(
        "relative flex min-h-9 w-full cursor-default select-none items-center gap-2 rounded-none py-2 pr-8 pl-2 font-mono text-sm outline-none",
        "data-highlighted:bg-phosphor/10 data-highlighted:text-phosphor-bright",
        "data-disabled:pointer-events-none data-disabled:opacity-40",
        "data-selected:text-phosphor-bright data-selected:shadow-[inset_2px_0_0_var(--phosphor)]",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      data-slot="select-item"
      {...props}
    >
      <SelectPrimitive.ItemText data-slot="select-item-text">{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2 flex size-3.5 items-center justify-center">
        <CheckIcon className="size-3.5 text-phosphor" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props) {
  return (
    <SelectPrimitive.Separator
      className={cn("-mx-1 pointer-events-none my-1 h-px bg-line", className)}
      data-slot="select-separator"
      {...props}
    />
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
