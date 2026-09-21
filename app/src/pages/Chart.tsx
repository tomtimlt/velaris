/**
 * /chart — full-bleed TradingView Advanced Chart.
 *
 * Fills the route under command chrome (Layout already bleeds this path).
 * Not a card, not the old Highcharts workspace.
 */
import TvAdvancedChart from "@/components/TvAdvancedChart";

export default function Chart() {
  return (
    <div className="relative h-full min-h-0 w-full flex-1 bg-[#000000]">
      <TvAdvancedChart />
    </div>
  );
}
