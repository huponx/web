import { useEffect, useRef } from "react";

/** A phone: a touch screen, or a viewport narrower than `md` where a dialog is a bottom sheet. */
export const isPhone = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;

/**
 * `onOpenAutoFocus` of a dialog: on a phone nothing inside takes the focus when the dialog opens, so the keyboard does
 * not cover the sheet and the user chooses the field to type in. The dialog itself is focused (Escape and the focus trap
 * keep working). It also drops the focus a field took by its own `autoFocus`. On a computer the first field still gets it.
 */
export function openFocus(e: Event): void {
  if (!isPhone()) return;
  e.preventDefault();
  const box = e.currentTarget;
  if (box instanceof HTMLElement) box.focus({ preventScroll: true });
}

/**
 * Put inside a dialog next to `openFocus`: a field with its own `autoFocus` is focused before Radix looks, and then Radix
 * does not send `onOpenAutoFocus` at all, so on a phone the focus is taken back here, once, when the dialog mounts.
 */
export function PhoneFocusGuard() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = ref.current?.closest<HTMLElement>("[role=dialog], [role=alertdialog]");
    const on = document.activeElement;
    if (isPhone() && box && on instanceof HTMLElement && on !== box && box.contains(on)) box.focus({ preventScroll: true });
  }, []);
  return <span ref={ref} hidden />;
}
