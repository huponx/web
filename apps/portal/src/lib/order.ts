/** The apps named in `order` first, in that order, then the rest in their own order; names that match no app are ignored. */
export function applyOrder<T extends { url: string }>(apps: T[], order: readonly string[]): T[] {
  const rank = new Map<string, number>();
  order.forEach((u) => {
    if (!rank.has(u)) rank.set(u, rank.size);
  });
  const named = apps.filter((a) => rank.has(a.url)).sort((a, b) => (rank.get(a.url) ?? 0) - (rank.get(b.url) ?? 0));
  return [...named, ...apps.filter((a) => !rank.has(a.url))];
}

/** `order` with `url` moved by `delta` places (negative: up); the same order when it cannot move that far. */
export function move(order: readonly string[], url: string, delta: number): string[] {
  const from = order.indexOf(url);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return [...order];
  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, url);
  return next;
}
