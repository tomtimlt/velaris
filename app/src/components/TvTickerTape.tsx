import { useEffect, useState } from "react";
import { TICKER_TAPE_SYMBOLS } from "@/lib/tickerTape";
import { cn } from "@/lib/utils";
import { ensureTvWidget, useHtmlTheme } from "@/components/macro/tvWidget";

const SCRIPT_SRC =
  "https://widgets.tradingview-widget.com/w/en/tv-ticker-tape.js";

/**
 * TradingView ticker tape in the command chrome. Symbols follow the
 * instruments the terminal actually tracks; CSS variables restyle the
 * closed shadow DOM onto the app tokens.
 */
export default function TvTickerTape({ className }: { className?: string }) {
  const theme = useHtmlTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureTvWidget("tv-ticker-tape", SCRIPT_SRC).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      className={cn(
        "tv-widget-host tv-ticker-host flex h-[56px] shrink-0 items-center overflow-hidden border-b border-border",
        className,
      )}
    >
      {failed ? (
        <div className="flex flex-1 items-center px-3 text-[11px] text-text-muted">
          Tape unavailable
          <button
            type="button"
            className="ml-3 text-text-secondary underline decoration-border underline-offset-2 hover:text-text-primary"
            onClick={() => {
              setFailed(false);
              void ensureTvWidget("tv-ticker-tape", SCRIPT_SRC).catch(() =>
                setFailed(true),
              );
            }}
          >
            Retry
          </button>
        </div>
      ) : (
        <tv-ticker-tape
          key={`${theme}:${TICKER_TAPE_SYMBOLS}`}
          symbols={TICKER_TAPE_SYMBOLS}
          item-size="compact"
          line-chart-type="Area"
          theme={theme}
          transparent
          style={{ display: "block", width: "100%", height: "100%" }}
        />
      )}
    </div>
  );
}
