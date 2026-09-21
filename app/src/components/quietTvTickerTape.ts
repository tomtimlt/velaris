/**
 * The TradingView `tv-ticker-tape` web component has no hide-logo attribute
 * (iframe embeds expose `showSymbolLogo`; this WC does not). Compact items
 * are 48px with 24px carnival logos. Closed shadow DOM blocks page CSS.
 *
 * We wrap `attachShadow` so we can adopt a calming stylesheet into shadows
 * that belong to the chrome tape: hide logos, shrink type, drop padding.
 */

export const TAPE_STRIP_PX = 24;

export const QUIET_TV_TICKER_CSS = `
tv-symbol-logo {
  display: none !important;
}
tv-market-status-text,
tv-symbol-status {
  display: none !important;
}
.ticker-item {
  padding: 0 12px !important;
  margin: 0 !important;
  border-radius: 0 !important;
  block-size: ${TAPE_STRIP_PX}px !important;
}
.ticker-item:hover {
  background-color: transparent !important;
}
.horizontal .ticker-item {
  margin: 0 !important;
}
tv-infinite-ticker.horizontal {
  margin-block: 0 !important;
}
.desc {
  font-size: 11px !important;
  font-weight: 500 !important;
  line-height: 16px !important;
}
.change,
.price[data-size="small"] {
  font-size: 11px !important;
  font-weight: 500 !important;
  line-height: 16px !important;
}
#info {
  padding-block-start: 0 !important;
  gap: 8px !important;
}
.row.gap-4,
.gap-4 {
  gap: 8px !important;
}
.border {
  padding: 0 !important;
  border: none !important;
  border-radius: 0 !important;
}
.bottom-link {
  display: none !important;
}
`.trim();

let patched = false;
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
      return;
    } catch {
      /* style-tag fallback */
    }
  }
  if (root.querySelector("style[data-velaris-quiet-tape]")) return;
  const style = document.createElement("style");
  style.setAttribute("data-velaris-quiet-tape", "");
  style.textContent = QUIET_TV_TICKER_CSS;
  root.appendChild(style);
}

function whenInTape(el: Element, root: ShadowRoot): void {
  let done = false;
  const apply = (): boolean => {
    if (done) return true;
    if (!inTapeTree(el)) return false;
    adoptQuietSheet(root);
    done = true;
    return true;
  };
  if (apply()) return;
  let frames = 0;
  const tick = () => {
    if (apply() || ++frames > 60) return;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function installQuietTvTickerShadows(): void {
  if (patched) return;
  if (typeof Element === "undefined" || !Element.prototype.attachShadow) {
    return;
  }
  patched = true;
  if (typeof CSSStyleSheet !== "undefined") {
    try {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(QUIET_TV_TICKER_CSS);
    } catch {
      sheet = null;
    }
  }
  const orig = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function patchedAttachShadow(
    this: Element,
    init?: ShadowRootInit
  ) {
    const root = orig.call(this, init ?? { mode: "open" });
    whenInTape(this, root);
    return root;
  };
}
