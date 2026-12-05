import * as PopoverPrimitive from "@radix-ui/react-popover";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { cn } from "../../lib/cn";

// the close of the popover that is open: opening another one calls it, so two are never open together
let closeOpen: (() => void) | undefined;
// whether the popover around is closed for another one: giving the focus back to its trigger then would count as a focus outside the new one and close it
const Replaced = createContext<{ current: boolean }>({ current: false });

/** A popover that closes the one open elsewhere when it opens. */
export function Popover({ open: controlled, defaultOpen = false, onOpenChange, ...props }: ComponentProps<typeof PopoverPrimitive.Root>) {
  const [own, setOwn] = useState(defaultOpen);
  const open = controlled ?? own;
  const close = useRef<() => void>(() => {});
  const replaced = useRef(false);
  close.current = () => {
    replaced.current = true;
    setOwn(false);
    onOpenChange?.(false);
  };
  const change = useCallback(
    (next: boolean) => {
      if (next) {
        if (closeOpen && closeOpen !== close.current) {
          closeOpen();
        }
        closeOpen = close.current;
        replaced.current = false;
      } else if (closeOpen === close.current) closeOpen = undefined;
      setOwn(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );
  useEffect(
    () => () => {
      if (closeOpen === close.current) closeOpen = undefined;
    },
    [],
  );
  return (
    <Replaced.Provider value={replaced}>
      <PopoverPrimitive.Root open={open} onOpenChange={change} {...props} />
    </Replaced.Provider>
  );
}
export const PopoverTrigger = PopoverPrimitive.Trigger;

export function PopoverContent({ className, align = "end", sideOffset = 8, collisionPadding = 16, onCloseAutoFocus, ...props }: ComponentProps<typeof PopoverPrimitive.Content>) {
  const replaced = useContext(Replaced);
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        align={align}
        sideOffset={sideOffset}
        // the width is the viewport minus 2rem, the padding of the page (`p-4`): on a phone it lines up with the panels below
        collisionPadding={collisionPadding}
        onCloseAutoFocus={(e) => {
          if (replaced.current) e.preventDefault();
          onCloseAutoFocus?.(e);
        }}
        className={cn(
          "z-50 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md outline-hidden data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
