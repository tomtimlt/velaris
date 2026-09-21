import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import Panel from "./Panel";
import Skeleton from "./Skeleton";
import Select from "./primitives/Select";
import SegmentedControl from "./primitives/SegmentedControl";
import { pausedOnError, useLocalState } from "./hooks";
import { formatSigned, useMeasure } from "./utils";
import {
  GROUP_HEADER,
  HEATMAP_PANELS,
  buildHeatmapGroups,
  heatFigureStyle,
  heatFill,
  heatTone,
  layoutBoardTreemap,
  type BoardClass,
  type HeatCell,
  type HeatGroup,
  type HeatQuote,
  type PlacedCell,
} from "./boardHeatmap";

type Range = "24H" | "7D" | "30D" | "1Y";
const RANGES: Range[] = ["24H", "7D", "30D", "1Y"];

type ClassFilter = "all" | BoardClass;

const QUERY_OPTS = { retry: 1 as const };

function HeatmapSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex gap-2">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-8 w-48" />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-6 grid-rows-4 gap-0.5">
        <Skeleton className="col-span-3 row-span-4" />
        <Skeleton className="col-span-2 row-span-2" />
        <Skeleton className="col-span-1 row-span-2" />
        <Skeleton className="col-span-2 row-span-2" />
        <Skeleton className="col-span-1 row-span-2" />
      </div>
    </div>
  );
}

function cellTitle(cell: HeatCell): string {
  if (cell.changePct == null || cell.last == null) {
    return `${cell.label} — no data`;
  }
  return `${cell.label} · ${cell.last.toFixed(cell.digits)} · ${formatSigned(cell.changePct)}%`;
}

function TreemapLeaf({
  cell,
  active,
  onHover,
  onOpen,
}: {
  cell: PlacedCell;
  active: boolean;
  onHover: (key: string | null) => void;
  onOpen: () => void;
}) {
  const tone = heatTone(cell.changePct);
  const figureStyle = heatFigureStyle(cell.changePct, cell.scale);
  const { w, h } = cell.rect;
  const showName = w >= 96 && h >= 52;
  const showChange = h >= 28 && w >= 40;
  return (
    <button
      type="button"
      title={cellTitle(cell)}
      onClick={onOpen}
      onMouseEnter={() => onHover(cell.key)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(cell.key)}
      onBlur={() => onHover(null)}
      className={cn(
        "absolute overflow-hidden border border-bg-app px-1.5 py-1 text-left transition-[left,top,width,height,filter,box-shadow] duration-500 ease-out",
        "hover:z-10 hover:brightness-125 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
        active && "z-10 ring-1 ring-border-strong"
      )}
      style={{
        left: cell.rect.x,
        top: cell.rect.y,
        width: cell.rect.w,
        height: cell.rect.h,
        background: cell.changePct
          ? heatFill(cell.changePct, cell.scale)
          : undefined,
      }}
    >
      <span
        className={cn(
          "block truncate text-label-sm font-semibold",
          !figureStyle && "text-text-primary"
        )}
        style={figureStyle ?? undefined}
      >
        {cell.key}
      </span>
      {showName && (
        <span
          className={cn(
            "mt-0.5 block truncate text-mono-sm",
            !figureStyle && "text-text-secondary"
          )}
          style={figureStyle ?? undefined}
        >
          {cell.label}
        </span>
      )}
      {showChange && (
        <span
          className={cn(
            "tnum mt-0.5 block text-mono-sm font-semibold",
            !figureStyle && tone === "up" && "text-up",
            !figureStyle && tone === "down" && "text-down",
            !figureStyle && tone === "neutral" && "text-text-secondary"
          )}
          style={figureStyle ?? undefined}
        >
          {cell.changePct == null ? "—" : `${formatSigned(cell.changePct)}%`}
        </span>
      )}
    </button>
  );
}

function TreemapFrame({
  groups,
  hoverKey,
  onHover,
  onOpen,
}: {
  groups: HeatGroup[];
  hoverKey: string | null;
  onHover: (key: string | null) => void;
  onOpen: () => void;
}) {
  const [frameRef, size] = useMeasure<HTMLDivElement>();
  const layout = useMemo(
    () => layoutBoardTreemap(groups, size.width, size.height, 2),
    [groups, size.width, size.height]
  );

  return (
    <div ref={frameRef} className="relative min-h-[200px] flex-1 lg:min-h-0">
      {layout.groups.map(group => (
        <div
          key={group.klass}
          className="pointer-events-none absolute flex items-center px-2 text-section-label uppercase text-text-secondary"
          style={{
            left: group.rect.x,
            top: group.rect.y,
            width: group.rect.w,
            height: GROUP_HEADER,
          }}
        >
          <span className="truncate">{group.title}</span>
          <span className="tnum ml-auto text-mono-sm text-text-disabled">
            {groups.find(g => g.klass === group.klass)?.cells.length ?? 0}
          </span>
        </div>
      ))}
      {layout.cells.map(cell => (
        <TreemapLeaf
          key={cell.key}
          cell={cell}
          active={hoverKey === cell.key}
          onHover={onHover}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}

/** Figma Market Overview / Heat Map — squarified treemap of the Asset Board universe. */
export default function AssetHeatmap({
  className,
  meta,
}: {
  className?: string;
  meta?: ReactNode;
}) {
  const navigate = useNavigate();
  const [storedRange, setRange] = useLocalState<string>(
    "macro:heatmap:range:v2",
    "24H"
  );
  const range: Range = RANGES.includes(storedRange as Range)
    ? (storedRange as Range)
    : "24H";
  const [klass, setKlass] = useLocalState<ClassFilter>(
    "macro:heatmap:klass",
    "all"
  );
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const queryOpts = {
    ...QUERY_OPTS,
    refetchInterval: pausedOnError(range === "24H" ? 3 * 60_000 : 10 * 60_000),
  };

  const forex = trpc.assets.overview.useQuery(
    { klass: "forex", range },
    queryOpts
  );
  const equities = trpc.assets.overview.useQuery(
    { klass: "equities", range },
    queryOpts
  );
  const commodities = trpc.assets.overview.useQuery(
    { klass: "commodities", range },
    queryOpts
  );
  const crypto = trpc.assets.overview.useQuery(
    { klass: "crypto", range },
    queryOpts
  );
  const companies = trpc.assets.overview.useQuery(
    { klass: "companies", range },
    queryOpts
  );

  const byClass: Record<BoardClass, typeof forex> = {
    forex,
    equities,
    commodities,
    crypto,
    companies,
  };

  const queries = HEATMAP_PANELS.map(p => byClass[p.klass]);
  const loading = queries.every(q => q.isLoading && !q.data);
  const error = queries.every(q => q.isError && !q.data);
  const stale = queries.some(q => q.data?.stale);
  const updatedAt = queries.reduce<string | number | null>((latest, q) => {
    const at = q.data?.updatedAt;
    if (at == null) return latest;
    if (latest == null) return at;
    return new Date(at).getTime() > new Date(latest).getTime() ? at : latest;
  }, null);

  const groups = useMemo(() => {
    const quotes: Partial<
      Record<
        BoardClass,
        { series: HeatQuote[]; unavailable: { key: string; label: string }[] }
      >
    > = {};
    for (const panel of HEATMAP_PANELS) {
      const data = byClass[panel.klass].data;
      if (!data) continue;
      quotes[panel.klass] = {
        series: data.series.map(s => ({
          key: s.key,
          label: s.label,
          changePct: s.changePct,
          last: s.last,
          digits: s.digits,
        })),
        unavailable: data.unavailable,
      };
    }
    const all = buildHeatmapGroups(quotes);
    return klass === "all" ? all : all.filter(g => g.klass === klass);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    forex.data,
    equities.data,
    commodities.data,
    crypto.data,
    companies.data,
    klass,
  ]);

  const classOptions: { value: ClassFilter; label: string }[] = [
    { value: "all", label: "All classes" },
    ...HEATMAP_PANELS.map(p => ({ value: p.klass, label: p.title })),
  ];

  return (
    <Panel
      title="Market Overview"
      meta={meta}
      updatedAt={updatedAt}
      stale={stale}
      loading={loading}
      skeleton={<HeatmapSkeleton />}
      error={error}
      onRetry={() => queries.forEach(q => q.refetch())}
      className={className}
      bare
    >
      <div
        className="flex min-h-0 flex-1 flex-col gap-2"
        data-overview-view="heatmap"
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-section-label uppercase text-text-secondary">
              Industries
            </span>
            <Select
              options={classOptions}
              value={klass}
              onChange={setKlass}
              width={148}
            />
          </label>
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-section-label uppercase text-text-secondary">
              Time frame
            </span>
            <SegmentedControl
              options={RANGES.map(r => ({ value: r, label: r }))}
              value={range}
              onChange={setRange}
            />
          </div>
        </div>

        <TreemapFrame
          groups={groups}
          hoverKey={hoverKey}
          onHover={setHoverKey}
          onOpen={() => navigate("/asset-overview")}
        />
      </div>
    </Panel>
  );
}
