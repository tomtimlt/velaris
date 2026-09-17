/**
 * Top toolbar for one chart cell.
 */
import {
  BellPlus,
  Camera,
  LineChart,
  Maximize2,
  Rewind,
  Save,
  Settings,
  TrendingDown,
  TrendingUp,
  Undo2,
  Redo2,
} from "lucide-react";
import type { ChartState, LayoutMode } from "../types";
import { sanitizeTimeframe, type Timeframe } from "@/lib/chartTimeframes";
import Dropdown, {
  DropdownItem,
  DropdownLabel,
} from "@/components/macro/primitives/Dropdown";
import { useLocalState } from "@/components/macro/hooks";

export type ToolbarAction =
  | { type: "symbol" }
  | { type: "indicator" }
  | { type: "long" }
  | { type: "short" }
  | { type: "alert" }
  | { type: "replay" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "layout"; mode: LayoutMode }
  | { type: "settings" }
  | { type: "screenshot" }
  | { type: "save" }
  | { type: "fullscreen" };

type Props = {
  state: ChartState;
  onChange: (patch: Partial<ChartState>) => void;
  onAction: (a: ToolbarAction) => void;
  canUndo: boolean;
  canRedo: boolean;
  showLayout: boolean;
};

const TF_SECTIONS: { label: string; items: Timeframe[] }[] = [
  { label: "Minutes", items: ["5m", "15m", "30m"] },
  { label: "Hours", items: ["1h", "4h"] },
  { label: "Days", items: ["1D", "1W", "1M"] },
];

const CHART_TYPES = [
  { value: "candlestick", label: "Candles" },
  { value: "hollowcandlestick", label: "Hollow" },
  { value: "heikinashi", label: "Heikin" },
  { value: "ohlc", label: "OHLC" },
  { value: "line", label: "Line" },
  { value: "area", label: "Area" },
] as { value: ChartState["chartType"]; label: string }[];

export default function TopToolbar({
  state,
  onChange,
  onAction,
  canUndo,
  canRedo,
  showLayout,
}: Props) {
  const [favTf] = useLocalState<Timeframe[]>("macro:chart:fav-tf", [
    "15m",
    "1h",
    "1D",
  ]);
  const favs = [...new Set(favTf.map(tf => sanitizeTimeframe(tf)))];

  return (
    <div className="flex h-10 shrink-0 items-center gap-1 border-b border-border bg-bg-panel px-2">
      <button
        type="button"
        onClick={() => onAction({ type: "symbol" })}
        className="flex h-7 items-center rounded-md border border-border-strong bg-bg-input px-2 font-mono text-[13px] font-semibold text-text-primary hover:bg-bg-panel-raised"
      >
        {state.symbol}
      </button>

      <Dropdown label={state.timeframe} width={72}>
        {TF_SECTIONS.map(section => (
          <div key={section.label}>
            <DropdownLabel>{section.label}</DropdownLabel>
            {section.items.map(tf => (
              <DropdownItem
                key={tf}
                active={state.timeframe === tf}
                onSelect={() => onChange({ timeframe: tf })}
              >
                {tf}
              </DropdownItem>
            ))}
          </div>
        ))}
      </Dropdown>

      {favs.map(tf => (
        <button
          key={tf}
          type="button"
          onClick={() => onChange({ timeframe: tf })}
          className={`flex h-7 items-center rounded-md px-2 text-[12px] font-medium ${
            state.timeframe === tf
              ? "bg-accent/15 text-accent"
              : "text-text-secondary hover:bg-bg-input hover:text-text-primary"
          }`}
        >
          {tf}
        </button>
      ))}

      <span className="mx-1 h-5 w-px bg-border" />

      <Dropdown
        label={
          CHART_TYPES.find(t => t.value === state.chartType)?.label ?? "Candles"
        }
        width={110}
      >
        {CHART_TYPES.map(t => (
          <DropdownItem
            key={t.value}
            active={state.chartType === t.value}
            onSelect={() => onChange({ chartType: t.value })}
          >
            {t.label}
          </DropdownItem>
        ))}
      </Dropdown>

      <button
        type="button"
        onClick={() => onAction({ type: "indicator" })}
        className="flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-text-secondary hover:bg-bg-input hover:text-text-primary"
      >
        <LineChart size={14} strokeWidth={1.5} />
        Indicators
      </button>

      <button
        type="button"
        onClick={() => onAction({ type: "long" })}
        className="flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-semibold text-up hover:bg-bg-input"
        title="Place a long position (entry, SL, TP)"
      >
        <TrendingUp size={14} strokeWidth={2} />
        Long
      </button>
      <button
        type="button"
        onClick={() => onAction({ type: "short" })}
        className="flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-semibold text-down hover:bg-bg-input"
        title="Place a short position (entry, SL, TP)"
      >
        <TrendingDown size={14} strokeWidth={2} />
        Short
      </button>

      <button
        type="button"
        onClick={() => onAction({ type: "alert" })}
        className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-bg-input hover:text-text-primary"
        title="Add alert"
      >
        <BellPlus size={14} strokeWidth={1.5} />
      </button>

      <button
        type="button"
        onClick={() => onAction({ type: "replay" })}
        className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-bg-input hover:text-text-primary"
        title="Bar replay"
      >
        <Rewind size={14} strokeWidth={1.5} />
      </button>

      <div className="flex-1" />

      <button
        type="button"
        disabled={!canUndo}
        onClick={() => onAction({ type: "undo" })}
        title="Undo"
        className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-bg-input hover:text-text-primary disabled:text-text-disabled"
      >
        <Undo2 size={14} strokeWidth={1.5} />
      </button>
      <button
        type="button"
        disabled={!canRedo}
        onClick={() => onAction({ type: "redo" })}
        title="Redo"
        className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-bg-input hover:text-text-primary disabled:text-text-disabled"
      >
        <Redo2 size={14} strokeWidth={1.5} />
      </button>

      {showLayout && (
        <Dropdown label="Layout" width={90}>
          {[
            { value: "1", label: "1" },
            { value: "2v", label: "2 Vertical" },
            { value: "2h", label: "2 Horizontal" },
            { value: "3", label: "3" },
            { value: "4", label: "4" },
          ].map(m => (
            <DropdownItem
              key={m.value}
              onSelect={() =>
                onAction({ type: "layout", mode: m.value as LayoutMode })
              }
            >
              {m.label}
            </DropdownItem>
          ))}
        </Dropdown>
      )}

      <button
        type="button"
        onClick={() => onAction({ type: "settings" })}
        className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-bg-input hover:text-text-primary"
        title="Settings"
      >
        <Settings size={14} strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={() => onAction({ type: "screenshot" })}
        className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-bg-input hover:text-text-primary"
        title="Screenshot"
      >
        <Camera size={14} strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={() => onAction({ type: "save" })}
        className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-bg-input hover:text-text-primary"
        title="Save workspace"
      >
        <Save size={14} strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={() => onAction({ type: "fullscreen" })}
        className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-bg-input hover:text-text-primary"
        title="Fullscreen"
      >
        <Maximize2 size={14} strokeWidth={1.5} />
      </button>
    </div>
  );
}
