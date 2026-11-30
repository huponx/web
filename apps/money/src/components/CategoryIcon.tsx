import { cn } from "@huponx/ui-kit";
import { Tag } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Category } from "../finance";
import { colourClasses, iconOf } from "../lib/categoryIcon";

const SIZE = { sm: ["size-6 rounded-md", "size-3.5"], md: ["size-9 rounded-lg", "size-5"] } as const;

/** The icon of a category in a small tile tinted with its colour; decorative, the name is always written beside it. */
export function CategoryIcon({ category, icon, size = "sm", className }: { category?: Pick<Category, "icon" | "colour" | "systemKey">; icon?: LucideIcon; size?: "sm" | "md"; className?: string }) {
  const [tile, glyph] = SIZE[size];
  const Icon = icon ?? (category ? iconOf(category) : Tag);
  return (
    <span aria-hidden="true" className={cn("inline-flex shrink-0 items-center justify-center", tile, category ? colourClasses(category) : "bg-muted text-muted-foreground", className)}>
      <Icon className={glyph} />
    </span>
  );
}
