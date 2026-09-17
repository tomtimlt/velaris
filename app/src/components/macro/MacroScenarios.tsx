import { useState } from "react";
import { pausedOnError } from "./hooks";
import { motion } from "framer-motion";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import Panel from "./Panel";
import Tag from "./primitives/Tag";
import Skeleton from "./Skeleton";
import { EASE, useFlash } from "./utils";

type Scenario = {
  id: "base" | "bull" | "bear";
  name: string;
  probability: number;
  description: string;
  implications: string[];
};

const CFG: Record<
  Scenario["id"],
  { chip: string; prob: string; bar: string; marker: string; flash: string }
> = {
  base: {
    chip: "bg-bg-input text-text-primary",
    prob: "text-text-primary",
    bar: "bg-text-secondary",
    marker: "bg-text-secondary",
    flash: "bg-bg-input",
  },
  bull: {
    chip: "bg-up-dim text-up",
    prob: "text-up",
    bar: "bg-up",
    marker: "bg-up",
    flash: "bg-up-dim",
  },
  bear: {
    chip: "bg-down-dim text-down",
    prob: "text-down",
    bar: "bg-down",
    marker: "bg-down",
    flash: "bg-down-dim",
  },
};

interface ScenarioRowProps {
  scenario: Scenario;
  index: number;
  dimmed: boolean;
  pinned: boolean;
  onHover: () => void;
  onLeave: () => void;
  onToggle: () => void;
}

function ScenarioRow({
  scenario: s,
  index,
  dimmed,
  pinned,
  onHover,
  onLeave,
  onToggle,
}: ScenarioRowProps) {
  const cfg = CFG[s.id] ?? CFG.base;
  const flash = useFlash(s.probability);
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.06, ease: "easeOut" }}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={e => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        onMouseEnter={onHover}
        onMouseLeave={onLeave}
        className={cn(
          "relative -mx-1 cursor-pointer px-2 py-1 transition-opacity duration-150 hover:bg-bg-panel-raised",
          dimmed && "opacity-40"
        )}
      >
        {pinned && (
          <span className="absolute left-0 top-0 h-full w-0.5 bg-border-strong" />
        )}

        {/* Label line — chip + title + probability */}
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              "flex h-[22px] shrink-0 items-center px-1.5 text-mono-sm font-bold uppercase",
              cfg.chip
            )}
          >
            {s.id}
          </span>
          <span className="min-w-0 truncate text-body-strong text-text-primary">
            {s.name}
          </span>
          <span
            className={cn(
              "tnum ml-auto shrink-0 px-1 text-value-md",
              cfg.prob,
              flash && cfg.flash
            )}
          >
            {s.probability}%
          </span>
        </div>

        {/* Probability bar */}
        <div className="mt-2 h-2 w-full bg-bg-input">
          <motion.div
            className={cn("h-full", cfg.bar)}
            initial={{ width: 0 }}
            animate={{ width: `${s.probability}%` }}
            transition={{ duration: 0.6, delay: 0.1 + index * 0.1, ease: EASE }}
          />
        </div>

        {/* Thesis — clamped so long copy never overflows the panel */}
        <p className="mt-2 line-clamp-2 text-body text-text-secondary">
          {s.description}
        </p>

        {/* Implications line — 4px square marker in scenario color, single line with ellipsis */}
        <p className="mt-1.5 flex items-baseline gap-2 overflow-hidden text-mono-sm text-text-secondary">
          <span
            className={cn("h-1 w-1 shrink-0 translate-y-[-1px]", cfg.marker)}
          />
          <span className="min-w-0 truncate whitespace-nowrap">
            Implications: {s.implications.join(" · ")}
          </span>
        </p>
      </div>
    </motion.div>
  );
}

function ScenariosSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      {[0, 1, 2].map(i => (
        <div key={i}>
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-[22px] w-12" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="ml-auto h-5 w-10" />
          </div>
          <Skeleton className="mt-2 h-2 w-full" />
          <Skeleton className="mt-2 h-4 w-full" />
          <Skeleton className="mt-1.5 h-3.5 w-2/3" />
        </div>
      ))}
    </div>
  );
}

/** MACRO SCENARIOS panel — macro-overview.md §3. Data: trpc.market.editorial (15min). */
export default function MacroScenarios({ className }: { className?: string }) {
  const query = trpc.market.editorial.useQuery(undefined, {
    refetchInterval: pausedOnError(15 * 60_000),
  });
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const focus = hovered ?? pinned;
  const scenarios = query.data?.scenarios;

  return (
    <Panel
      title="Macro Scenarios"
      meta={
        <Tag tone="neutral" title="Curated desk view, not a computed signal">
          Editorial
        </Tag>
      }
      updatedAt={query.data?.updatedAt}
      loading={query.isLoading}
      skeleton={<ScenariosSkeleton />}
      error={query.isError && !query.data}
      onRetry={() => query.refetch()}
      className={className}
      bare
    >
      <div className="flex flex-col gap-5">
        {scenarios?.map((s, i) => (
          <ScenarioRow
            key={s.id}
            scenario={s}
            index={i}
            dimmed={focus != null && focus !== s.id}
            pinned={pinned === s.id}
            onHover={() => setHovered(s.id)}
            onLeave={() => setHovered(null)}
            onToggle={() => setPinned(p => (p === s.id ? null : s.id))}
          />
        ))}
      </div>
    </Panel>
  );
}
