import { useNavigate } from "react-router";
import { pausedOnError } from "./hooks";
import { motion } from "framer-motion";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import Panel from "./Panel";
import Tag from "./primitives/Tag";
import Skeleton from "./Skeleton";
import { EASE, useFlash } from "./utils";

type Driver = {
  id: string;
  rank: number;
  title: string;
  weight: number;
  summary: string;
  assets: string[];
};

/** Weight bar fill per rank: accent / grey / border-strong (macro-overview.md §2). */
const BAR_COLORS = ["bg-accent", "bg-text-secondary", "bg-border-strong"];

function WeightValue({ weight }: { weight: number }) {
  const flash = useFlash(weight);
  return (
    <span
      className={cn(
        "tnum ml-auto shrink-0 px-1 text-value-md text-text-primary",
        flash && "bg-accent-dim"
      )}
    >
      {weight}%
    </span>
  );
}

function DriverBlock({ driver, index }: { driver: Driver; index: number }) {
  const navigate = useNavigate();
  return (
    <motion.article
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.06, ease: "easeOut" }}
      className="-mx-2 -my-1 px-2 py-1 hover:bg-bg-panel-raised"
    >
      {/* Row 1 — rank tag + name + weight */}
      <div className="flex items-center gap-2.5">
        <span
          className={cn(
            "tnum flex h-[22px] w-[22px] shrink-0 items-center justify-center bg-bg-input text-[12px] font-semibold",
            driver.rank === 1 ? "text-accent" : "text-text-primary"
          )}
        >
          {driver.rank}
        </span>
        <span className="min-w-0 truncate text-body-strong text-text-primary">
          {driver.title}
        </span>
        <WeightValue weight={driver.weight} />
      </div>

      {/* Row 2 — weight bar */}
      <div className="mt-2 h-2 w-full bg-bg-input">
        <motion.div
          className={cn("h-full", BAR_COLORS[index] ?? "bg-border-strong")}
          initial={{ width: 0 }}
          animate={{ width: `${driver.weight}%` }}
          transition={{ duration: 0.6, delay: 0.1 + index * 0.1, ease: EASE }}
        />
      </div>

      {/* Row 3 — description (clamped so long copy never overflows the panel) */}
      <p className="mt-2 line-clamp-2 text-body text-text-secondary">
        {driver.summary}
      </p>

      {/* Row 4 — impacted asset chips */}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {driver.assets.map(asset => (
          <button
            key={asset}
            type="button"
            title="View in Asset Overview"
            onClick={() => navigate("/asset-overview")}
            className="flex h-6 items-center bg-bg-input px-1.5 text-mono-sm text-text-secondary transition-colors duration-100 hover:bg-border-strong hover:text-text-primary"
          >
            {asset}
          </button>
        ))}
      </div>
    </motion.article>
  );
}

function DriversSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1, 2].map(i => (
        <div key={i}>
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-[22px] w-[22px]" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="ml-auto h-5 w-10" />
          </div>
          <Skeleton className="mt-2 h-2 w-full" />
          <Skeleton className="mt-2 h-4 w-full" />
          <Skeleton className="mt-1 h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}

/** MACRO DRIVERS panel — macro-overview.md §2. Data: trpc.market.editorial (15min). */
export default function MacroDrivers({ className }: { className?: string }) {
  const query = trpc.market.editorial.useQuery(undefined, {
    refetchInterval: pausedOnError(15 * 60_000),
  });
  const drivers = query.data?.drivers;

  return (
    <Panel
      title="Macro Drivers"
      meta={
        <Tag tone="neutral" title="Curated desk view, not a computed signal">
          Editorial
        </Tag>
      }
      updatedAt={query.data?.updatedAt}
      loading={query.isLoading}
      skeleton={<DriversSkeleton />}
      error={query.isError && !query.data}
      onRetry={() => query.refetch()}
      className={className}
      bare
    >
      <div className="flex flex-col gap-4">
        {drivers?.map((driver, i) => (
          <DriverBlock key={driver.id} driver={driver} index={i} />
        ))}
      </div>
    </Panel>
  );
}
