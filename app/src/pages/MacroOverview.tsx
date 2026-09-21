import MacroDrivers from "@/components/macro/MacroDrivers";
import MacroScenarios from "@/components/macro/MacroScenarios";
import MarketOverview from "@/components/macro/MarketOverview";
import RiskSentiment from "@/components/macro/RiskSentiment";

/**
 * Macro Pulse (`/`) — heatmap, drivers / scenarios, then Risk Sentiment
 * (CNN fear & greed). The page itself scrolls — panels size to their content
 * instead of each other clipping to a fixed viewport slice — and the heatmap
 * gets the most room since it's the primary read.
 */
export default function MacroOverview() {
  return (
    <div className="flex flex-col gap-3">
      <MarketOverview className="h-[420px] max-h-[420px] min-h-[420px] overflow-hidden lg:h-[600px] lg:max-h-[600px] lg:min-h-[600px]" />

      <div className="grid grid-cols-12 gap-3">
        <MacroDrivers className="col-span-12 min-h-[320px] lg:col-span-6" />
        <MacroScenarios className="col-span-12 min-h-[320px] lg:col-span-6" />
      </div>

      <RiskSentiment className="min-h-[260px]" />
    </div>
  );
}
