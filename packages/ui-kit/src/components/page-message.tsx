import type { ReactNode } from "react";
import { cn } from "../lib/cn";

/** A line in the middle of the page instead of its content: "not found", "not allowed", "signing in". */
export function PageMessage({ children, compact }: { children: ReactNode; /** less air around it, smaller text */ compact?: boolean }) {
  return <p className={cn("text-center text-muted-foreground", compact ? "py-6 text-sm" : "py-12")}>{children}</p>;
}
