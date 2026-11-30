import type { Category } from "../finance";

/** Looks up the built-in translation of a system category (`defaultCategories.<key>`) for a language; undefined when there is none. */
export type DefaultName = (systemKey: string, lang: string) => string | undefined;

/**
 * The name of a category in a language: the name a user gave for that language, else the built-in translation of a
 * system category, else the stored (default) name. The one rule for every screen.
 */
export function categoryName(c: Pick<Category, "names" | "systemKey" | "defaultName">, lang: string, builtIn: DefaultName): string {
  return c.names[lang] || (c.systemKey ? builtIn(c.systemKey, lang) : undefined) || c.defaultName;
}

/** Every name a category answers to, lowercase: the search of the picker matches any of them. */
export function categoryNames(c: Pick<Category, "names" | "defaultName" | "name">): string[] {
  return [c.name, c.defaultName, ...Object.values(c.names)].map((n) => n.toLowerCase());
}
