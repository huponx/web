import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMediaQuery, useNarrow } from "./useMediaQuery";

function stub(matches: boolean) {
  const listeners = new Set<() => void>();
  const mq = { matches, addEventListener: (_: string, l: () => void) => listeners.add(l), removeEventListener: (_: string, l: () => void) => listeners.delete(l) };
  vi.stubGlobal("matchMedia", () => mq);
  return {
    set: (v: boolean) => {
      mq.matches = v;
      listeners.forEach((l) => l());
    },
    listeners,
  };
}

describe("useMediaQuery", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is false where the browser cannot tell", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(renderHook(() => useMediaQuery("(max-width: 1px)")).result.current).toBe(false);
  });

  it("follows the query and stops listening on unmount", () => {
    const m = stub(false);
    const { result, unmount } = renderHook(() => useNarrow());
    expect(result.current).toBe(false);
    act(() => m.set(true));
    expect(result.current).toBe(true);
    unmount();
    expect(m.listeners.size).toBe(0);
  });
});
