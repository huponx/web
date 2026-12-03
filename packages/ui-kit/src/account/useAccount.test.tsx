import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { REFRESH_MIN_MS, rememberLanguageChoice, useAccountLocale, useAccountProfile } from "./useAccount";

function Locale({ account, current, apply }: { account?: string; current: string; apply: (c: string) => void }) {
  useAccountLocale(account, current, ["en", "vi"], apply, "lang");
  return null;
}

function Profile({ load }: { load: () => Promise<{ name: string } | undefined> }) {
  const p = useAccountProfile("u1", load);
  return <p>{p?.name ?? "none"}</p>;
}

describe("useAccountLocale", () => {
  beforeEach(() => window.localStorage.clear());

  it("applies the account language when this browser never chose", () => {
    const apply = vi.fn();
    render(<Locale account="vi" current="en" apply={apply} />);
    expect(apply).toHaveBeenCalledWith("vi");
  });

  it("keeps the browser choice while the account did not change", () => {
    rememberLanguageChoice("lang", "en");
    const apply = vi.fn();
    render(<Locale account="en" current="vi" apply={apply} />);
    expect(apply).not.toHaveBeenCalled();
  });

  it("applies a language another app saved, even over a browser choice", () => {
    rememberLanguageChoice("lang", "en");
    const apply = vi.fn();
    render(<Locale account="vi" current="en" apply={apply} />);
    expect(apply).toHaveBeenCalledWith("vi");
  });

  it("ignores a language the app does not have", () => {
    const apply = vi.fn();
    render(<Locale account="fr" current="en" apply={apply} />);
    expect(apply).not.toHaveBeenCalled();
  });
});

describe("useAccountProfile", () => {
  it("reads the profile of the user", async () => {
    const { findByText } = render(<Profile load={() => Promise.resolve({ name: "Ann" })} />);
    expect(await findByText("Ann")).toBeTruthy();
  });

  it("stays empty when the read fails", async () => {
    const load = vi.fn(() => Promise.reject(new Error("x")));
    const { getByText } = render(<Profile load={load} />);
    await waitFor(() => expect(load).toHaveBeenCalled());
    expect(getByText("none")).toBeTruthy();
  });
});

describe("useAccountProfile when the tab comes back", () => {
  afterEach(() => vi.useRealTimers());

  const visible = (state: DocumentVisibilityState) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  };

  it("reads the account again (a language saved in another app shows without a reload), at most once in a few seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let name = "Ann";
    const load = vi.fn(() => Promise.resolve({ name }));
    const { findByText } = render(<Profile load={load} />);
    expect(await findByText("Ann")).toBeTruthy();
    name = "Bob";
    // right after the first read: nothing
    act(() => visible("visible"));
    expect(load).toHaveBeenCalledTimes(1);
    // later, back from another tab: read again
    vi.setSystemTime(Date.now() + REFRESH_MIN_MS + 1000);
    act(() => visible("hidden"));
    expect(load).toHaveBeenCalledTimes(1);
    act(() => visible("visible"));
    expect(await findByText("Bob")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    // and the focus of the window counts too, with the same limit
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(load).toHaveBeenCalledTimes(2);
    vi.setSystemTime(Date.now() + REFRESH_MIN_MS + 1000);
    name = "Cy";
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(await findByText("Cy")).toBeTruthy();
  });
});
