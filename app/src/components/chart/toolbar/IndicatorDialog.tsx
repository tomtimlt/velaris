/**
 * Indicator catalogue dialog.
 */
import { useMemo, useState } from "react";
import { X, Eye, EyeOff, Settings2 } from "lucide-react";
import Modal from "@/components/macro/primitives/Modal";
import SearchInput from "@/components/macro/primitives/SearchInput";
import Tag from "@/components/macro/primitives/Tag";
import { INDICATOR_DEFS, indicatorByType, VOLUME_INDICATORS } from "../indicatorCatalogue";
import type { Bars, IndicatorInstance } from "../types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bars: Bars | null;
  indicators: IndicatorInstance[];
  onAdd: (type: string) => void;
  onRemove: (uid: string) => void;
  onToggle: (uid: string) => void;
  onEdit: (uid: string) => void;
};

export default function IndicatorDialog({
  open,
  onOpenChange,
  bars,
  indicators,
  onAdd,
  onRemove,
  onToggle,
  onEdit,
}: Props) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const grouped = useMemo(() => {
    const cats = new Map<string, typeof INDICATOR_DEFS>();
    for (const def of INDICATOR_DEFS) {
      if (q && !def.label.toLowerCase().includes(q) && !def.short.toLowerCase().includes(q) && !def.type.toLowerCase().includes(q)) continue;
      const list = cats.get(def.category) ?? [];
      list.push(def);
      cats.set(def.category, list);
    }
    return cats;
  }, [q]);

  const needsVolume = (type: string) => VOLUME_INDICATORS.has(type);
  const volumeMissing = !bars?.volume;

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Indicators" className="w-[min(720px,92vw)]">
      <div className="grid h-[480px] grid-cols-[1fr_260px] gap-4">
        <div className="flex min-h-0 flex-col gap-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Search indicators" />
          <div className="min-h-0 flex-1 overflow-y-auto">
            {[...grouped.entries()].map(([cat, defs]) => (
              <div key={cat}>
                <div className="sticky top-0 bg-bg-panel px-2 py-1 text-section-label uppercase text-text-secondary">{cat}</div>
                {defs.map((def) => {
                  const disabled = needsVolume(def.type) && volumeMissing;
                  return (
                    <button
                      key={def.type}
                      type="button"
                      disabled={disabled}
                      title={disabled ? "Indicator requires volume data" : undefined}
                      onClick={() => onAdd(def.type)}
                      className="flex h-8 w-full items-center gap-2 px-2 text-left text-label-sm text-text-secondary transition-colors duration-150 hover:bg-bg-input hover:text-text-primary disabled:text-text-disabled"
                    >
                      <span className="flex-1 truncate">{def.label}</span>
                      <Tag tone="neutral">{def.pane ? "Pane" : "Overlay"}</Tag>
                      {disabled && <span className="text-mono-sm text-text-disabled">Needs volume</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="flex min-h-0 flex-col border-l border-border pl-4">
          <div className="mb-2 text-section-label uppercase text-text-secondary">Active</div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {indicators.length === 0 && <div className="text-body text-text-secondary">No indicators</div>}
            {indicators.map((inst) => {
              const def = indicatorByType(inst.type);
              return (
                <div
                  key={inst.uid}
                  className="flex h-8 items-center gap-2 px-1 text-label-sm text-text-primary"
                >
                  <button type="button" onClick={() => onToggle(inst.uid)} className="text-text-secondary hover:text-text-primary">
                    {inst.visible ? <Eye size={14} strokeWidth={1.5} /> : <EyeOff size={14} strokeWidth={1.5} />}
                  </button>
                  <span className="flex-1 truncate">{def?.short ?? inst.type}</span>
                  <button type="button" onClick={() => onEdit(inst.uid)} className="text-text-secondary hover:text-text-primary">
                    <Settings2 size={14} strokeWidth={1.5} />
                  </button>
                  <button type="button" onClick={() => onRemove(inst.uid)} className="text-text-secondary hover:text-down">
                    <X size={14} strokeWidth={1.5} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
