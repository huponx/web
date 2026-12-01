import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { useExitGhost } from "../lib/exit-ghost";
import { openFocus, PhoneFocusGuard } from "../lib/open-focus";
import { useUiMessages } from "./messages";

export interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** The width of the dialog from `md` up. */
  className?: string;
  children: ReactNode;
}

/**
 * A dialog in the middle of the screen from `md` up and a bottom sheet on a phone (slides up from the edge, keeps the
 * safe area, scrolls inside; the buttons that end a form stay in view). One piece of markup: the classes decide, so the content is not mounted twice.
 */
export function ResponsiveDialog({ open, onOpenChange, title, description, className, children }: ResponsiveDialogProps) {
  const m = useUiMessages();
  const ghost = useExitGhost<HTMLDivElement>();
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay ref={ghost} className="fixed inset-0 z-50 bg-black/50 duration-200 motion-reduce:animate-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          ref={ghost}
          onOpenAutoFocus={openFocus}
          aria-describedby={description ? undefined : undefined}
          className={cn(
            "fixed z-50 flex max-h-[92dvh] flex-col overflow-hidden border bg-popover text-popover-foreground shadow-lg outline-none duration-200 motion-reduce:animate-none",
            // phone: a sheet on the bottom edge
            "inset-x-0 bottom-0 rounded-t-2xl data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom",
            // md and up: centered
            "md:inset-x-auto md:bottom-auto md:top-1/2 md:left-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg md:data-[state=open]:zoom-in-95 md:data-[state=open]:fade-in-0 md:data-[state=closed]:fade-out-0 md:data-[state=closed]:zoom-out-95",
            className,
          )}
        >
          {/* the header stays: only the body scrolls, so the title and the close button are always in view */}
          <div aria-hidden="true" className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30 md:hidden" />
          <div className="flex shrink-0 flex-col gap-1.5 px-5 pt-4 pr-12 pb-3 md:pt-5">
            <DialogPrimitive.Title className="text-lg leading-none font-semibold">{title}</DialogPrimitive.Title>
            {description ? <DialogPrimitive.Description className="text-sm text-muted-foreground">{description}</DialogPrimitive.Description> : null}
          </div>
          <PhoneFocusGuard />
          <div className="dialog-body flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-1 pb-(--dlg-pb)">{children}</div>
          <DialogPrimitive.Close className="absolute top-3 right-3 rounded-md p-2.5 opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-4">
            <X aria-hidden="true" />
            <span className="sr-only">{m.close}</span>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
