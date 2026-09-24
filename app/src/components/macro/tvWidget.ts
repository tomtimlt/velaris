import { useEffect, useState } from "react";

const loading = new Map<string, Promise<void>>();

function waitForScript(script: HTMLScriptElement): Promise<void> {
  if (script.getAttribute("data-tv-ready")) return Promise.resolve();
  return new Promise((resolve, reject) => {
    script.addEventListener(
      "load",
      () => {
        script.setAttribute("data-tv-ready", "1");
        resolve();
      },
      { once: true },
    );
    script.addEventListener("error", () => reject(new Error(`Failed to load ${script.src}`)), {
      once: true,
    });
  });
}

/**
 * Load a TradingView widget module once. The custom element upgrades in place
 * after the script lands, so callers just wait then render the tag.
 */
export function ensureTvWidget(tag: string, src: string): Promise<void> {
  if (typeof customElements !== "undefined" && customElements.get(tag)) {
    return Promise.resolve();
  }
  const pending = loading.get(src);
  if (pending) return pending;
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
  const next = (
    existing
      ? waitForScript(existing)
      : new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.type = "module";
          script.src = src;
          script.onload = () => {
            script.setAttribute("data-tv-ready", "1");
            resolve();
          };
          script.onerror = () => reject(new Error(`Failed to load ${src}`));
          document.head.appendChild(script);
        })
  ).catch(err => {
    loading.delete(src);
    throw err;
  });
  loading.set(src, next);
  return next;
}

/** Follows `<html class="dark">` so TradingView widgets match the terminal. */
export function useHtmlTheme(): "light" | "dark" {
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  useEffect(() => {
    const root = document.documentElement;
    const sync = () =>
      setTheme(root.classList.contains("dark") ? "dark" : "light");
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ["class"] });
    // ThemeToggle can flip `.dark` in its own effect, after this hook's first
    // render but before the observer above is attached — re-read once.
    sync();
    return () => mo.disconnect();
  }, []);
  return theme;
}
