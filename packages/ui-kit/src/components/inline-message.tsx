import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { useRef } from "react";
import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn";
import { useReveal } from "../lib/reveal";

const inlineMessageVariants = cva("", {
  variants: {
    tone: {
      error: "text-destructive",
      success: "text-emerald-700 dark:text-emerald-400",
      muted: "text-muted-foreground",
    },
    size: { xs: "text-xs", sm: "text-sm" },
  },
  defaultVariants: { tone: "muted", size: "xs" },
});

export interface InlineMessageProps extends Omit<HTMLAttributes<HTMLParagraphElement>, "role">, VariantProps<typeof inlineMessageVariants> {}

/**
 * A short line next to a field or a button: a validation error, the result of a test, "uploading...". An error is
 * announced at once (`role="alert"`), the others politely (`role="status"`). For a notice of the page use `Alert`.
 */
export function InlineMessage({ tone = "muted", size = "xs", className, ...props }: InlineMessageProps) {
  const ref = useRef<HTMLParagraphElement>(null);
  // an error is brought into view (it may be under the fold of a dialog); a new text is brought again
  useReveal(ref, tone === "error", props.children);
  return <p ref={ref} role={tone === "error" ? "alert" : "status"} className={cn(inlineMessageVariants({ tone, size }), className)} {...props} />;
}
