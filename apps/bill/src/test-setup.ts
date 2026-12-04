import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";
import i18n from "./i18n";

// findBy*/waitFor wait 1 s by default; the first render of a test (lazy pages, i18n) takes longer on a loaded CI runner
configure({ asyncUtilTimeout: 10_000 });

// jsdom has no matchMedia, ResizeObserver or pointer capture, which Radix and the theme provider use
if (typeof window.matchMedia !== "function") {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => undefined;
Element.prototype.releasePointerCapture ??= () => undefined;
Element.prototype.scrollIntoView ??= () => undefined;

// the tests read English labels, whatever the language of the machine
beforeEach(async () => {
  window.localStorage.clear();
  await i18n.changeLanguage("en");
});
