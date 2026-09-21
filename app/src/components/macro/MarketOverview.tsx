import AssetHeatmap from "./AssetHeatmap";
import TvWorldMarketSummary from "./TvWorldMarketSummary";
import SegmentedControl from "./primitives/SegmentedControl";
import { useLocalState } from "./hooks";

/** Same `macro:heatmap:*` family as range / class filters. */
export const MARKET_OVERVIEW_VIEW_KEY = "macro:heatmap:view";
export const MARKET_OVERVIEW_VIEWS = ["heatmap", "summary"] as const;
export type MarketOverviewView = (typeof MARKET_OVERVIEW_VIEWS)[number];

export function parseMarketOverviewView(raw: unknown): MarketOverviewView {
  return raw === "summary" ? "summary" : "heatmap";
}

const VIEW_OPTIONS: {
  value: MarketOverviewView;
  label: string;
  title: string;
}[] = [
  { value: "heatmap", label: "Heatmap", title: "Asset heatmap" },
  { value: "summary", label: "World", title: "World market summary" },
];

/**
 * Macro Pulse Market Overview slot — persisted toggle between the asset
 * heatmap and TradingView's world market summary, same footprint.
 */
export default function MarketOverview({ className }: { className?: string }) {
  const [stored, setView] = useLocalState<string>(
    MARKET_OVERVIEW_VIEW_KEY,
    "heatmap"
  );
  const view = parseMarketOverviewView(stored);
  const switcher = (
    <div role="group" aria-label="Market overview view">
      <SegmentedControl
        options={VIEW_OPTIONS}
        value={view}
        onChange={value => setView(value)}
      />
    </div>
  );

  if (view === "summary") {
    return <TvWorldMarketSummary className={className} meta={switcher} />;
  }
  return <AssetHeatmap className={className} meta={switcher} />;
}
