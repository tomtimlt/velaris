import { useEffect, useState } from "react";
import Panel from "./Panel";
import { ensureTvWidget, useHtmlTheme } from "./tvWidget";

const SCRIPT_SRC =
  "https://widgets.tradingview-widget.com/w/en/tv-forex-table.js";

/**
 * TradingView `tv-forex-table` web component — daily % change cross rates.
 */
export default function TvForexTable({ className }: { className?: string }) {
  const theme = useHtmlTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureTvWidget("tv-forex-table", SCRIPT_SRC).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Panel
      title="Forex Cross Rates"
      className={className}
      bodyClassName="overflow-x-auto p-0"
      error={failed}
      onRetry={() => {
        setFailed(false);
        void ensureTvWidget("tv-forex-table", SCRIPT_SRC).catch(() =>
          setFailed(true),
        );
      }}
    >
      <div className="tv-widget-host tv-forex-host min-h-[420px] flex-1">
        <tv-forex-table
          key={theme}
          displayed-value="dailyChange"
          theme={theme}
          style={{ display: "block", width: "100%", height: "100%" }}
        />
      </div>
    </Panel>
  );
}
