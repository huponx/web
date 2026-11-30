import { Archive, Bell, BellOff, CheckCheck, CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../components/ui/tooltip";
import { relativeTime } from "../components/sessions-panel";
import { cn } from "../lib/cn";
import type { ShellLink } from "./types";

/** One notification of the list; the same shape `useNotifications` of auth-client returns (the kit does not depend on it). */
export interface BellItem {
  id: string;
  title: string;
  body: string;
  /** A path of the app ("/users/1": client side navigation) or a URL (another app: a plain link); empty: nothing to open. */
  link: string;
  severity: "info" | "warning" | "critical";
  read: boolean;
  /** Unix seconds. */
  createdAt: number;
}

export interface NotificationBellLabels {
  /** The trigger and the title of the popover ("Notifications"). */
  title: string;
  /** Accessible name of the trigger with the count ("3 unread notifications"). */
  unread: (n: number) => string;
  empty: string;
  markAllRead: string;
  archive: string;
  loadMore: string;
  failed: string;
  retry: string;
}

/**
 * What the bell needs to know and do: exactly what `useNotifications` of auth-client returns (the kit does not depend on
 * it, so the shape is declared here and any source of it fits).
 */
export interface BellState {
  items: BellItem[];
  unread: number;
  loading: boolean;
  failed: boolean;
  hasMore: boolean;
  loadMore: () => Promise<void> | void;
  /** Reads the list again: when the popover opens, and the "try again" of a failure. */
  refresh: () => Promise<void> | void;
  markRead: (ids: string[]) => Promise<void> | void;
  markAllRead: () => Promise<void> | void;
  archive: (id: string) => Promise<void> | void;
}

export interface NotificationBellProps {
  state: BellState;
  labels: NotificationBellLabels;
  /** Language of the relative times ("5 minutes ago"). */
  language: string;
  /** The link component of the app, for a link that is a path of the app. */
  link: ShellLink;
  /** The current time in ms (tests). */
  now?: number;
}

/** The labels of the bell from the translator of an app, with the keys every app uses under `notifications.`. */
export function bellLabels(
  // loose on purpose, like Translator: the overloads of i18next's own `t` are not assignable to a narrower signature
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  t: (...args: any[]) => unknown,
): NotificationBellLabels {
  const text = (key: string, options?: { count: number }) => String(t(key, options));
  return {
    title: text("notifications.title"),
    unread: (count) => text("notifications.unread", { count }),
    empty: text("notifications.empty"),
    markAllRead: text("notifications.markAllRead"),
    archive: text("notifications.archive"),
    loadMore: text("notifications.loadMore"),
    failed: text("notifications.failed"),
    retry: text("notifications.retry"),
  };
}

/** The icon and the tint of an unread notification, by severity (a read one is grey whatever its severity). */
const severity: Record<BellItem["severity"], { icon: LucideIcon; tone: string }> = {
  info: { icon: Info, tone: "bg-sky-500/15 text-sky-700 dark:text-sky-400" },
  warning: { icon: TriangleAlert, tone: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  critical: { icon: CircleAlert, tone: "bg-destructive/10 text-destructive" },
};

/** A path of this app: starts with one slash (not "//host"). Anything else is a URL for a plain anchor. */
function isAppPath(link: string): boolean {
  return link.startsWith("/") && !link.startsWith("//") && !link.startsWith("/\\");
}

/**
 * What a notification may open: a path of the app or an http(s) URL. courier checks this when it accepts the event;
 * this is the second check, so a link such as "javascript:..." is never an href of the page, whatever the data holds.
 */
export function safeLink(link: string): string {
  if (isAppPath(link)) return link;
  try {
    const u = new URL(link);
    return u.protocol === "https:" || u.protocol === "http:" ? link : "";
  } catch {
    return "";
  }
}

/**
 * The bell of the header: a badge with the unread count and a popover with the list. It knows nothing of the gateway:
 * the app gives it the state of `useNotifications` and the labels, so every app shows the same bell.
 */
export function NotificationBell({ state, labels, language, link: Link, now }: NotificationBellProps) {
  const { items, unread, loading, failed, hasMore } = state;
  const [open, setOpen] = useState(false);
  // the list is cut by its own height: a fade at the bottom says there is more below, and goes at the end of the list
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  useEffect(() => {
    if (!scroller) return;
    const measure = () => setMoreBelow(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 4);
    measure();
    scroller.addEventListener("scroll", measure, { passive: true });
    return () => scroller.removeEventListener("scroll", measure);
  }, [scroller, items.length, hasMore, failed, loading]);
  const at = now ?? Date.now();
  const badge = unread > 99 ? "99+" : String(unread);

  function change(next: boolean) {
    setOpen(next);
    if (next) void state.refresh();
  }

  function row(it: BellItem) {
    const { icon: Icon, tone } = severity[it.severity];
    const content = (
      <>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full [&>svg]:size-4", it.read ? "bg-muted text-muted-foreground" : tone)} aria-hidden="true">
          <Icon />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className={cn("truncate text-sm", it.read ? "text-foreground/80" : "font-semibold")}>{it.title}</span>
            {it.read ? null : <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />}
          </span>
          {it.body ? <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{it.body}</span> : null}
          <span className="mt-1 block text-xs text-muted-foreground">{relativeTime(it.createdAt, at, language)}</span>
        </span>
      </>
    );
    // the right padding keeps the text clear of the archive button
    const cls =
      "flex min-w-0 flex-1 gap-3 px-4 py-3 pr-12 text-left outline-none transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50";
    const opened = () => {
      if (!it.read) void state.markRead([it.id]);
      setOpen(false);
    };
    const href = safeLink(it.link);
    if (!href) {
      return (
        <button type="button" className={cls} onClick={() => !it.read && void state.markRead([it.id])}>
          {content}
        </button>
      );
    }
    return isAppPath(href) ? (
      <Link to={href} className={cls} onClick={opened}>
        {content}
      </Link>
    ) : (
      <a href={href} className={cls} onClick={opened} rel="noopener noreferrer">
        {content}
      </a>
    );
  }

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread > 0 ? labels.unread(unread) : labels.title} data-testid="notifications">
          <Bell aria-hidden="true" />
          {unread > 0 ? (
            <span
              className="absolute top-0.5 right-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white"
              data-testid="notifications-badge"
              aria-hidden="true"
            >
              {badge}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        tabIndex={-1}
        // focus the popover, not its first row: a row with focus shows its archive button
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus({ preventScroll: true });
        }}
      >
        <TooltipProvider>
          <div className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              {labels.title}
              {unread > 0 ? (
                <span className="rounded-full bg-primary/10 px-1.5 text-xs leading-5 font-medium text-primary-ink" aria-hidden="true">
                  {badge}
                </span>
              ) : null}
            </h2>
            <Button variant="ghost" size="sm" disabled={unread === 0} onClick={() => void state.markAllRead()} data-testid="notifications-read-all">
              <CheckCheck aria-hidden="true" />
              {labels.markAllRead}
            </Button>
          </div>
          <div
            ref={setScroller}
            className={cn(
              "max-h-96 overflow-y-auto",
              moreBelow && "[-webkit-mask-image:linear-gradient(to_bottom,#000_calc(100%-2.5rem),transparent)] [mask-image:linear-gradient(to_bottom,#000_calc(100%-2.5rem),transparent)]",
            )}
            data-testid="notifications-list"
          >
            {failed ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                {labels.failed}{" "}
                <button type="button" className="underline" onClick={() => void state.refresh()}>
                  {labels.retry}
                </button>
              </p>
            ) : items.length === 0 && !loading ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
                <BellOff className="size-6" aria-hidden="true" />
                <p>{labels.empty}</p>
              </div>
            ) : (
              <ul>
                {items.map((it) => (
                  <li
                    key={it.id}
                    className="group relative flex items-start border-b last:border-b-0 data-[read=false]:bg-primary/5"
                    data-testid="notification"
                    data-read={it.read}
                  >
                    {row(it)}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="absolute top-2 right-2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 max-sm:opacity-100"
                          aria-label={`${labels.archive}: ${it.title}`}
                          onClick={() => void state.archive(it.id)}
                        >
                          <Archive aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{labels.archive}</TooltipContent>
                    </Tooltip>
                  </li>
                ))}
              </ul>
            )}
            {hasMore ? (
              <div className="border-t p-1.5">
                <Button variant="ghost" size="sm" className="w-full" disabled={loading} onClick={() => void state.loadMore()}>
                  {labels.loadMore}
                </Button>
              </div>
            ) : null}
          </div>
        </TooltipProvider>
      </PopoverContent>
    </Popover>
  );
}
