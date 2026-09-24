import { useEffect, useState } from "react";
import Panel from "./Panel";
import { ensureTvWidget, useHtmlTheme } from "./tvWidget";

export const TV_ECONOMIC_MAP_SRC =
  "https://widgets.tradingview-widget.com/w/en/tv-economic-map.js";
export const TV_ECONOMIC_MAP_TAG = "tv-economic-map";

/**
 * TradingView `tv-economic-map` — world map colour-coded by a macro metric.
 *
 * Leads Macro Stats the way the world summary leads Macro Pulse: a bare
 * panel (no card, no rim), Velaris black at night and white by day, and the
 * map's colour scale recoloured through the `--tv-widget-*` tokens on its
 * host.
 */
export default function TvEconomicMap({ className }: { className?: string }) {
  const theme = useHtmlTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureTvWidget(TV_ECONOMIC_MAP_TAG, TV_ECONOMIC_MAP_SRC).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Panel
      title="Economic Map"
      className={className}
      bodyClassName="min-h-0 overflow-hidden p-0"
      bare
      error={failed}
      onRetry={() => {
        setFailed(false);
        void ensureTvWidget(TV_ECONOMIC_MAP_TAG, TV_ECONOMIC_MAP_SRC).catch(() =>
          setFailed(true),
        );
      }}
    >
      <div
        className="tv-economic-map-host"
        role="region"
        aria-label="Economic map"
      >
        <tv-economic-map
          key={theme}
          theme={theme}
          transparent
          style={{ display: "block", width: "100%", height: "100%" }}
        />
      </div>
    </Panel>
  );
}
