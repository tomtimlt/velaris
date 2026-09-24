import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { installQuietTvTickerShadows } from "@/components/quietTvTickerTape";
import { useHtmlTheme } from "@/components/macro/tvWidget";

const SCRIPT_SRC =
  "https://widgets.tradingview-widget.com/w/en/tv-ticker-tape.js";

let loading: Promise<void> | null = null;

function waitForScript(script: HTMLScriptElement): Promise<void> {
  if (script.getAttribute("data-tv-ready")) return Promise.resolve();
  return new Promise((resolve, reject) => {
    script.addEventListener(
      "load",
      () => {
        script.setAttribute("data-tv-ready", "1");
        resolve();
      },
      { once: true }
    );
    script.addEventListener(
      "error",
      () => reject(new Error("TradingView ticker tape failed to load")),
      { once: true }
    );
  });
}

export function ensureTvTickerTapeScript(): Promise<void> {
  if (
    typeof customElements !== "undefined" &&
    customElements.get("tv-ticker-tape")
  ) {
    return Promise.resolve();
  }
  if (loading) return loading;
  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${SCRIPT_SRC}"]`
  );
  loading = (
    existing
      ? waitForScript(existing)
      : new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.type = "module";
          script.src = SCRIPT_SRC;
          script.onload = () => {
            script.setAttribute("data-tv-ready", "1");
            resolve();
          };
          script.onerror = () =>
            reject(new Error("TradingView ticker tape failed to load"));
          document.head.appendChild(script);
        })
  ).catch(err => {
    loading = null;
    throw err;
  });
  return loading;
}

/**
 * Velaris catalogue keys → TradingView tape symbols.
 * Required names first, then a few core extras (majors / WTI / silver).
 */
export const TAPE_ENTRIES = [
  { key: "SPX", tv: "FOREXCOM:SPXUSD" },
  { key: "NDX", tv: "FOREXCOM:NSXUSD" },
  { key: "DJI", tv: "FOREXCOM:DJI" },
  { key: "EURUSD", tv: "FX:EURUSD" },
  { key: "GBPUSD", tv: "FX:GBPUSD" },
  { key: "USDJPY", tv: "FX:USDJPY" },
  { key: "BTC", tv: "BITSTAMP:BTCUSD" },
  { key: "ETH", tv: "BITSTAMP:ETHUSD" },
  { key: "GOLD", tv: "CMCMARKETS:GOLD" },
  { key: "WTI", tv: "TVC:USOIL" },
  { key: "SILVER", tv: "TVC:SILVER" },
] as const;

export const REQUIRED_TAPE_SYMBOLS = [
  "FOREXCOM:SPXUSD",
  "FOREXCOM:NSXUSD",
  "FOREXCOM:DJI",
  "FX:EURUSD",
  "BITSTAMP:BTCUSD",
  "BITSTAMP:ETHUSD",
  "CMCMARKETS:GOLD",
] as const;

export const TAPE_SYMBOLS = TAPE_ENTRIES.map(row => row.tv).join(",");

/** Regular tape row (mini charts on). Compact 48px clips the sparkline. */
export const TAPE_ITEM_SIZE = "normal" as const;

/**
 * TradingView ticker tape in the chrome, replacing the news marquee.
 * Regular row with mini charts, readable names / prices / %. Black strip
 * with white figures at night, white strip with dark figures by day;
 * brand-green ups either way. Keyed on the theme so a toggle rebuilds the
 * tape in the new TradingView theme.
 */
export default function TvTickerTape({ className }: { className?: string }) {
  const theme = useHtmlTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    installQuietTvTickerShadows();
    ensureTvTickerTapeScript().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      className={cn("tv-ticker-host", className)}
      role="region"
      aria-label="Market ticker"
    >
      {failed ? (
        <p className="px-3 text-[11px] text-black/60 dark:text-white/70">
          Ticker unavailable
        </p>
      ) : (
        <tv-ticker-tape
          key={theme}
          symbols={TAPE_SYMBOLS}
          direction="horizontal"
          item-size={TAPE_ITEM_SIZE}
          transparent
          theme={theme}
        />
      )}
    </div>
  );
}
