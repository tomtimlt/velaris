/**
 * The TradingView `tv-ticker-tape` web component has no hide-logo attribute.
 * Regular items are 74px with names, prices, and a mini chart; we do not
 * shrink that row. Closed shadow DOM blocks page CSS, so we adopt a sheet
 * that only hides exchange logos — figures and charts stay at the widget size.
 */

export const TAPE_STRIP_PX = 82;

export const QUIET_TV_TICKER_CSS = `
tv-symbol-logo {
  display: none !important;
}
tv-market-status-text,
tv-symbol-status {
  display: none !important;
}
.bottom-link {
  display: none !important;
}
`.trim();

declare global {
  interface Window {
    __velarisQuietTapePatched?: boolean | "css";
    __velarisAttachShadowOrig?: typeof Element.prototype.attachShadow;
    __velarisTapeShadows?: Array<{ el: Element; root: ShadowRoot }>;
  }
}

let sheet: CSSStyleSheet | null = null;

function inTapeTree(el: Element): boolean {
  let node: Node | null = el;
  while (node) {
    if (node instanceof Element && node.localName === "tv-ticker-tape") {
      return true;
    }
    if (node instanceof Element && node.parentElement) {
      node = node.parentElement;
      continue;
    }
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return false;
}

function adoptQuietSheet(root: ShadowRoot): void {
  if (sheet && "adoptedStyleSheets" in root) {
    try {
      if (!root.adoptedStyleSheets.includes(sheet)) {
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      }
    } catch {
      /* style-tag fallback below */
    }
  }
  if (!root.querySelector("style[data-velaris-quiet-tape]")) {
    const style = document.createElement("style");
    style.setAttribute("data-velaris-quiet-tape", "");
    style.textContent = QUIET_TV_TICKER_CSS;
    root.appendChild(style);
  }
}

function scheduleAdopt(el: Element, root: ShadowRoot): void {
  const apply = () => {
    if (inTapeTree(el)) adoptQuietSheet(root);
  };
  apply();
  queueMicrotask(apply);
  setTimeout(apply, 0);
  setTimeout(apply, 100);
  setTimeout(apply, 400);
}

export function installQuietTvTickerShadows(): void {
  if (typeof window === "undefined" || typeof Element === "undefined") return;
  if (window.__velarisQuietTapePatched === "css") return;
  if (!Element.prototype.attachShadow) return;

  if (typeof CSSStyleSheet !== "undefined") {
    try {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(QUIET_TV_TICKER_CSS);
    } catch {
      sheet = null;
    }
  }

  const orig =
    window.__velarisAttachShadowOrig ?? Element.prototype.attachShadow;
  window.__velarisAttachShadowOrig = orig;
  Element.prototype.attachShadow = function patchedAttachShadow(
    this: Element,
    init?: ShadowRootInit
  ) {
    const root = orig.call(this, init ?? { mode: "open" });
    (window.__velarisTapeShadows ??= []).push({ el: this, root });
    scheduleAdopt(this, root);
    return root;
  };
  window.__velarisQuietTapePatched = "css";

  for (const item of window.__velarisTapeShadows ?? []) {
    scheduleAdopt(item.el, item.root);
  }
}

installQuietTvTickerShadows();
