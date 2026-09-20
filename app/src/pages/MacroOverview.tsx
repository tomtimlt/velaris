import BrandMark from "@/components/BrandMark";
import MacroDrivers from "@/components/macro/MacroDrivers";
import MacroScenarios from "@/components/macro/MacroScenarios";
import AssetHeatmap from "@/components/macro/AssetHeatmap";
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
      <div className="flex flex-col items-start gap-3 bg-bg-panel px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5">
        <BrandMark
          variant="lockup"
          alt="Velaris"
          className="h-28 w-auto max-w-[min(100%,22rem)] object-contain object-left"
        />
        <BrandMark
          variant="wordmark"
          alt=""
          className="h-12 w-auto max-w-[min(100%,20rem)] object-contain"
        />
      </div>
      <AssetHeatmap className="min-h-[420px] flex-1 lg:min-h-[600px]" />

      <div className="grid grid-cols-12 gap-3">
        <MacroDrivers className="col-span-12 min-h-[320px] lg:col-span-6" />
        <MacroScenarios className="col-span-12 min-h-[320px] lg:col-span-6" />
      </div>

      <RiskSentiment className="min-h-[260px]" />
    </div>
  );
}
