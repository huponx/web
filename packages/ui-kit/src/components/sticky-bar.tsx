import type { ReactNode } from "react";
import { cn } from "../lib/cn";

/**
 * A bar that stays at the top of the page while the rest scrolls: the month and the filters of a list. The offsets cancel the
 * padding of the page (`p-4`, `md:p-6`) so it reaches the edges; the layout inside is the caller's (`className`).
 */
export function StickyBar({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("sticky -top-4 z-20 -mx-4 -mt-4 bg-background/90 px-4 py-2 backdrop-blur-md md:-top-6 md:-mx-6 md:px-6", className)}>{children}</div>;
}
