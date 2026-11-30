import {
  Baby, Banknote, BookOpen, Briefcase, Bus, Car, Coffee, Droplets, Dumbbell, Film, Fuel, Gamepad2, Gift, GraduationCap, HandCoins, HeartPulse, House,
  Landmark, Music, PawPrint, Percent, Phone, PiggyBank, Plane, Receipt, Shirt, ShoppingBag, ShoppingCart, Sparkles, Tag, TrendingUp, Utensils, Wallet, Wifi, Wrench, Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

/** The icons a category can choose, by the key stored in `finance_categories.icon` (a free key to the server: only these are drawn). */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  utensils: Utensils, bus: Bus, house: House, receipt: Receipt, "heart-pulse": HeartPulse, "graduation-cap": GraduationCap, "gamepad-2": Gamepad2,
  landmark: Landmark, "hand-coins": HandCoins, wallet: Wallet, banknote: Banknote, "shopping-cart": ShoppingCart, "shopping-bag": ShoppingBag,
  coffee: Coffee, car: Car, fuel: Fuel, plane: Plane, phone: Phone, wifi: Wifi, zap: Zap, droplets: Droplets, shirt: Shirt, gift: Gift, baby: Baby,
  "paw-print": PawPrint, dumbbell: Dumbbell, film: Film, music: Music, "book-open": BookOpen, briefcase: Briefcase, "piggy-bank": PiggyBank,
  "trending-up": TrendingUp, percent: Percent, wrench: Wrench, sparkles: Sparkles, tag: Tag,
};

/** The icon of each category every workspace starts with, by `system_key`. */
export const SYSTEM_ICON: Record<string, string> = {
  food: "utensils", transport: "bus", home: "house", bills: "receipt", health: "heart-pulse", education: "graduation-cap", fun: "gamepad-2",
  transfer_fee: "landmark", loan_interest: "percent", loan_fee: "hand-coins", other: "tag",
  salary: "briefcase", interest_received: "trending-up", fees_received: "hand-coins", other_income: "wallet",
};

/** The tones a category can choose: static class pairs so Tailwind sees them; "" is the primary colour of the app. */
export const CATEGORY_COLOURS: Record<string, string> = {
  "": "bg-primary/15 text-primary",
  slate: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  red: "bg-red-500/15 text-red-700 dark:text-red-300",
  orange: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  green: "bg-green-500/15 text-green-700 dark:text-green-300",
  teal: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  violet: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  pink: "bg-pink-500/15 text-pink-700 dark:text-pink-300",
};

/** The same tones for a line of a chart: static classes too, so Tailwind sees them. */
export const CATEGORY_LINES: Record<string, { line: string; dot: string; swatch: string }> = {
  "": { line: "stroke-primary", dot: "fill-primary", swatch: "bg-primary" },
  slate: { line: "stroke-slate-500 dark:stroke-slate-400", dot: "fill-slate-500 dark:fill-slate-400", swatch: "bg-slate-500 dark:bg-slate-400" },
  red: { line: "stroke-red-500 dark:stroke-red-400", dot: "fill-red-500 dark:fill-red-400", swatch: "bg-red-500 dark:bg-red-400" },
  orange: { line: "stroke-orange-500 dark:stroke-orange-400", dot: "fill-orange-500 dark:fill-orange-400", swatch: "bg-orange-500 dark:bg-orange-400" },
  amber: { line: "stroke-amber-500 dark:stroke-amber-400", dot: "fill-amber-500 dark:fill-amber-400", swatch: "bg-amber-500 dark:bg-amber-400" },
  green: { line: "stroke-green-500 dark:stroke-green-400", dot: "fill-green-500 dark:fill-green-400", swatch: "bg-green-500 dark:bg-green-400" },
  teal: { line: "stroke-teal-500 dark:stroke-teal-400", dot: "fill-teal-500 dark:fill-teal-400", swatch: "bg-teal-500 dark:bg-teal-400" },
  blue: { line: "stroke-blue-500 dark:stroke-blue-400", dot: "fill-blue-500 dark:fill-blue-400", swatch: "bg-blue-500 dark:bg-blue-400" },
  violet: { line: "stroke-violet-500 dark:stroke-violet-400", dot: "fill-violet-500 dark:fill-violet-400", swatch: "bg-violet-500 dark:bg-violet-400" },
  pink: { line: "stroke-pink-500 dark:stroke-pink-400", dot: "fill-pink-500 dark:fill-pink-400", swatch: "bg-pink-500 dark:bg-pink-400" },
};

export const SYSTEM_COLOUR: Record<string, string> = {
  food: "orange", transport: "blue", home: "teal", bills: "amber", health: "red", education: "violet", fun: "pink",
  transfer_fee: "slate", loan_interest: "slate", loan_fee: "slate", other: "slate",
  salary: "green", interest_received: "teal", fees_received: "teal", other_income: "green",
};

type Styled = { icon: string; colour: string; systemKey: string };

const known = <T,>(registry: Record<string, T>, key: string | undefined): key is string => !!key && Object.hasOwn(registry, key);

/** Own icon, else the built-in one of a system category, else a tag. An unknown stored key falls back, so a newer client never breaks an older one. */
export function iconOf(c: Partial<Styled>): LucideIcon {
  if (known(CATEGORY_ICONS, c.icon)) return CATEGORY_ICONS[c.icon]!;
  const d = c.systemKey ? SYSTEM_ICON[c.systemKey] : undefined;
  return (known(CATEGORY_ICONS, d) && CATEGORY_ICONS[d]) || Tag;
}

/** Own colour, else the built-in one of a system category, else the primary colour ("" is the key of that one). */
export function colourKey(c: Partial<Styled>): string {
  if (c.colour && known(CATEGORY_COLOURS, c.colour)) return c.colour;
  const d = c.systemKey ? SYSTEM_COLOUR[c.systemKey] : undefined;
  return known(CATEGORY_COLOURS, d) ? d : "";
}

export const colourClasses = (c: Partial<Styled>): string => CATEGORY_COLOURS[colourKey(c)]!;

/** The classes of the line, the dots and the legend of a category in a chart: the colour of its icon. */
export const lineClasses = (c: Partial<Styled>) => CATEGORY_LINES[colourKey(c)]!;
