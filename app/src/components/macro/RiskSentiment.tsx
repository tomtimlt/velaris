import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import Panel from "./Panel";
import Skeleton from "./Skeleton";
import Tag from "./primitives/Tag";
import { useFlash } from "./utils";
import { pausedOnError, useAnimatedNumber } from "./hooks";
import Sparkline from "./chart/Sparkline";
import { CHART } from "./chart/palette";
import { zoneOf } from "./fearZone";

type Component = { name: string; score: number; detail: string };

/** Short labels for the component strip. */
const SHORT_LABELS: Record<string, string> = {
  "Market momentum": "MOM",
  "Stock price strength": "STR",
  "Stock price breadth": "BRD",
  "Put and call options": "P/C",
  "Junk bond demand": "JUNK",
  "Market volatility": "VIX",
  "Safe haven demand": "SAFE",
  "S&P 500 momentum": "SPX",
  "VIX level": "VIX",
  "VIX change": "VIX 1D",
  "Dollar (DXY)": "DXY",
  "Yen demand": "JPY",
  "Gold demand": "GOLD",
  "Risk FX basket": "FX BASKET",
};

const ZONE_TICKS = [25, 45, 55, 75];

function ComponentStat({ component }: { component: Component }) {
  const flash = useFlash(`${component.score}:${component.detail}`);
  const zone = zoneOf(component.score, component.detail);
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1">
      <span className="text-mono-sm uppercase text-text-secondary">
        {SHORT_LABELS[component.name] ?? component.name}
      </span>
      <span
        title={component.detail}
        className={cn(
          "tnum px-1 text-value-sm",
          zone.color,
          flash &&
            (zone.color === "text-up"
              ? "bg-up-dim"
              : zone.color === "text-down"
                ? "bg-down-dim"
                : "bg-bg-input")
        )}
      >
        {component.score}
      </span>
    </div>
  );
}

function RiskSkeleton() {
  return (
    <div className="flex flex-col items-center">
      <Skeleton className="h-9 w-20" />
      <Skeleton className="mt-1 h-3.5 w-16" />
      <Skeleton className="mt-5 h-3 w-full" />
      <Skeleton className="mt-1.5 h-3.5 w-full" />
      <Skeleton className="mt-4 h-16 w-full" />
      <Skeleton className="mt-4 h-9 w-full" />
    </div>
  );
}

function sourceTag(method?: string) {
  if (method === "cnn") return <Tag tone="neutral">CNN</Tag>;
  if (method === "fx-basket") return <Tag tone="warn">FX</Tag>;
  if (method === "composite") return <Tag tone="warn">Yahoo</Tag>;
  return null;
}

/** RISK SENTIMENT panel. Data: CNN Fear & Greed via trpc.market.riskSentiment. */
export default function RiskSentiment({ className }: { className?: string }) {
  const query = trpc.market.riskSentiment.useQuery(undefined, {
    refetchInterval: pausedOnError(60_000),
  });
  const display = useAnimatedNumber(query.data?.score);
  const zone = zoneOf(display, query.data?.rating);

  return (
    <Panel
      title="Risk Sentiment"
      meta={sourceTag(query.data?.method)}
      updatedAt={query.data?.updatedAt}
      stale={query.data?.stale}
      loading={query.isLoading}
      skeleton={<RiskSkeleton />}
      error={query.isError && !query.data}
      onRetry={() => query.refetch()}
      className={className}
      bare
    >
      {/* Score readout */}
      <div className="flex flex-col items-center">
        <span
          className={cn(
            "tnum text-[32px] font-semibold leading-[36px]",
            zone.color
          )}
        >
          {display}
        </span>
        <span className={cn("mt-0.5 text-section-label uppercase", zone.color)}>
          {zone.label}
        </span>
      </div>

      {/* Gauge track — CNN fear → greed */}
      <div className="relative mt-2 h-3 w-full">
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(90deg, ${CHART.down} 0%, ${CHART.warn} 50%, ${CHART.up} 100%)`,
          }}
        />
        {ZONE_TICKS.map(t => (
          <span
            key={t}
            className="absolute -top-0.5 h-4 w-px bg-border-strong"
            style={{ left: `${t}%` }}
          />
        ))}
        <div
          className="absolute -top-1 h-5 w-1 -translate-x-1/2 border border-border-strong bg-white"
          style={{ left: `${display}%` }}
        />
      </div>

      {/* Zone scale */}
      <div className="tnum mt-1.5 flex w-full justify-between text-mono-sm text-text-secondary">
        <span>0 FEAR</span>
        <span>50 NEUTRAL</span>
        <span>100 GREED</span>
      </div>

      {/* 30d history */}
      <div className="mt-2 min-h-0 flex-1">
        <Sparkline
          data={(query.data?.spark ?? []).map(p => ({
            label: p.date,
            value: p.value,
          }))}
          baseline={50}
          format={v => v.toFixed(0)}
          className="h-full min-h-[48px]"
        />
      </div>

      {/* Component strip */}
      <div className="mt-2 flex shrink-0 pt-2">
        {query.data?.components.map(c => (
          <ComponentStat key={c.name} component={c} />
        ))}
      </div>
    </Panel>
  );
}
