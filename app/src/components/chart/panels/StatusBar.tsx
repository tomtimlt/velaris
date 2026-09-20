/**
 * Bottom status bar for one chart cell.
 */
import { cn } from "@/lib/utils";
import Tag from "@/components/macro/primitives/Tag";
import type { Bars, ChartState, ScaleMode } from "../types";

type Props = {
  state: ChartState;
  bars: Bars | null;
  onChange: (patch: Partial<ChartState>) => void;
};

const MODES: { value: ScaleMode; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "log", label: "Log" },
  { value: "percent", label: "%" },
  { value: "indexed100", label: "100" },
];

export default function StatusBar({ state, bars, onChange }: Props) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-2 border-t border-border bg-bg-panel px-2 text-mono-sm">
      {bars?.source === "synthetic" ? (
        <Tag
          tone="warn"
          title="Synthetic series: O/H/L are copied from the close, so this shows a line, not real candles, and carries no intraday range or volume."
        >
          Synthetic
        </Tag>
      ) : (
        <span className="text-text-secondary">{bars?.source?.toUpperCase() ?? "—"}</span>
      )}
      <span className="text-text-muted">{bars?.tz ?? state.timezone}</span>
      {bars?.stale && <Tag tone="warn">Stale</Tag>}
      <div className="flex-1" />
      {MODES.map((m) => (
        <button
          key={m.value}
          type="button"
          onClick={() => onChange({ scale: { ...state.scale, mode: m.value } })}
          className={cn(
            "rounded px-1.5 py-px transition-colors duration-100",
            state.scale.mode === m.value ? "bg-accent/15 text-accent" : "text-text-secondary hover:text-text-primary",
          )}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
