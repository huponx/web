import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn";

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
  return <p role={tone === "error" ? "alert" : "status"} className={cn(inlineMessageVariants({ tone, size }), className)} {...props} />;
}
