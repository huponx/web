// The icon and the tint of a category, as the money app draws them (apps/money/src/lib/categoryIcon.ts): the quick add of the home page shows the same.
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
function colourKey(c: Partial<Styled>): string {
  if (c.colour && known(CATEGORY_COLOURS, c.colour)) return c.colour;
  const d = c.systemKey ? SYSTEM_COLOUR[c.systemKey] : undefined;
  return known(CATEGORY_COLOURS, d) ? d : "";
}

export const colourClasses = (c: Partial<Styled>): string => CATEGORY_COLOURS[colourKey(c)]!;
