/**
 * /chart — full-frame trading workspace.
 *
 * The page owns the multi-cell layout and persistence; each cell is rendered
 * by ChartWorkspace.
 */
import { useCallback, useMemo } from "react";
import { useLocalState } from "@/components/macro/hooks";
import ChartWorkspace from "@/components/chart/ChartWorkspace";
import ChartLayoutGrid from "@/components/chart/ChartLayoutGrid";
import type {
  ChartState,
  LayoutMode,
  WorkspaceLayout,
} from "@/components/chart/types";
import {
  defaultChartState,
  sanitizeChartState,
} from "@/components/chart/types";

const MODE_TO_CELLS: Record<LayoutMode, number> = {
  "1": 1,
  "2v": 2,
  "2h": 2,
  "3": 3,
  "4": 4,
};

const DEFAULT_WORKSPACE: WorkspaceLayout = {
  mode: "1",
  sync: { symbol: false, timeframe: false, crosshair: false },
  sizes: [],
};

export default function Chart() {
  const [layout, setLayout] = useLocalState<WorkspaceLayout>(
    "macro:chart:layout",
    DEFAULT_WORKSPACE
  );
  const [cells, setCells] = useLocalState<ChartState[]>("macro:chart:cells", [
    defaultChartState(),
  ]);

  const cellCount = MODE_TO_CELLS[layout.mode];

  const ensureCells = useCallback(
    (count: number) => {
      setCells(prev => {
        if (prev.length >= count) return prev.slice(0, count);
        const next = [...prev];
        while (next.length < count) next.push(defaultChartState());
        return next;
      });
    },
    [setCells]
  );

  // Deriving the visible cells rather than calling setCells during render:
  // the latter updated this component while ChartWorkspace was rendering,
  // which React refuses to guarantee. The store is reconciled on layout change.
  const visibleCells = useMemo(() => {
    const out = cells.slice(0, cellCount);
    while (out.length < cellCount) out.push(defaultChartState());
    return out.map(sanitizeChartState);
  }, [cells, cellCount]);

  const handleLayoutChange = useCallback(
    (mode: LayoutMode) => {
      setLayout(prev => ({ ...prev, mode }));
      ensureCells(MODE_TO_CELLS[mode]);
    },
    [ensureCells, setLayout]
  );

  const updateCell = useCallback(
    (index: number, state: ChartState) => {
      setCells(prev => {
        const next = [...prev];
        next[index] = state;
        return next;
      });
    },
    [setCells]
  );

  const children = useMemo(
    () =>
      Array.from({ length: cellCount }, (_, i) => (
        <ChartWorkspace
          key={i}
          cellId={`cell-${i}`}
          initial={visibleCells[i]}
          onStateChange={s => updateCell(i, s)}
          showLayout={i === 0}
          onLayoutChange={handleLayoutChange}
        />
      )),
    [cellCount, visibleCells, updateCell, handleLayoutChange]
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ChartLayoutGrid
        mode={layout.mode}
        sizes={layout.sizes}
        onLayout={sizes => setLayout(p => ({ ...p, sizes }))}
      >
        {children}
      </ChartLayoutGrid>
    </div>
  );
}
