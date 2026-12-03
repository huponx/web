import { openStream } from "./stream";
import { useAuth } from "./react";
import { useEffect, useRef } from "react";

/** Events arrive in bursts (a transfer, and the echo of the device's own write): one reload per burst. */
export const DEBOUNCE_MS = 300;

/**
 * Calls `onChange` when another device or member changed something in the workspace, so the screen reads its data
 * again. The stream (`path`, for example `/api/finance/workspaces/{id}/events`) carries no data, only a hint that
 * something changed; messages are not kept while a device is disconnected, so the first `ready` of a reconnect reloads
 * too. While the stream is down the screen still catches up when the tab becomes visible and when the network returns.
 * Pass a path that changes with the workspace: the stream reopens when it does.
 */
export function useRealtime(path: string, onChange: () => void): void {
  const { client } = useAuth();
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = false;
    let seenReady = false;
    const fire = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), DEBOUNCE_MS);
    };
    const close = openStream<{ ready?: boolean; entity?: string }>(client, path, {
      onOpen: () => {
        live = true;
      },
      onError: () => {
        live = false;
      },
      onEvent: (ev) => {
        if (ev.ready) {
          // the first one follows the load of the screen; a later one is a reconnect: what changed meanwhile was lost
          if (seenReady) fire();
          seenReady = true;
        } else if (ev.entity) {
          fire();
        }
      },
    });
    const catchUp = () => {
      if (!live) fire();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") catchUp();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", catchUp);
    return () => {
      clearTimeout(timer);
      close();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", catchUp);
    };
  }, [client, path]);
}
