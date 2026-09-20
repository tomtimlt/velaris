import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { BRAND_GREEN } from "@/lib/brandColors";
import Sparkline from "@/components/macro/chart/Sparkline";
import {
  IMPORTANCE_COLOR,
  RISK_COLOR,
  relTime,
  type GeoArticle,
  type PmEvent,
  type SidePanelId,
  type Zone,
} from "./shared";

export function PanelSwitcher({
  open,
  onOpen,
}: {
  open: SidePanelId | null;
  onOpen: (id: SidePanelId | null) => void;
}) {
  const items: { id: SidePanelId; label: string; wired: boolean }[] = [
    { id: "feed", label: "Feed", wired: true },
    { id: "desk", label: "Desk", wired: true },
    { id: "pm", label: "PM", wired: true },
  ];
  return (
    <div className="flex items-center gap-1">
      {items.map(it => (
        <button
          key={it.id}
          type="button"
          disabled={!it.wired}
          title={it.label}
          onClick={() => it.wired && onOpen(open === it.id ? null : it.id)}
          className={cn(
            "h-6 px-2 text-[11px] font-semibold uppercase tracking-[0.06em]",
            !it.wired && "cursor-not-allowed text-text-disabled",
            it.wired && open === it.id && "bg-bg-input text-text-primary",
            it.wired &&
              open !== it.id &&
              "text-text-secondary hover:text-text-primary"
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export default function SidePanel({
  id,
  articles,
  zones,
  events,
  selectedPmId = null,
  onSelectPm,
  pmSource,
}: {
  id: SidePanelId;
  articles: GeoArticle[];
  zones: Zone[];
  events: PmEvent[];
  selectedPmId?: string | null;
  onSelectPm?: (id: string) => void;
  pmSource?: "polymarket" | "kalshi";
}) {
  const selectedRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (id !== "pm" || !selectedPmId) return;
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [id, selectedPmId]);

  return (
    <aside className="pointer-events-auto flex h-full w-[300px] shrink-0 flex-col border-l border-border ui-glass-soft">
      <div className="flex h-9 items-center border-b border-border px-3 text-panel-title text-text-primary">
        {id === "feed"
          ? "Feed"
          : id === "desk"
            ? "Desk"
            : pmSource === "kalshi"
              ? "Kalshi"
              : "Polymarket"}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {id === "feed" &&
          articles.slice(0, 40).map(a => (
            <a
              key={a.id}
              href={a.url}
              target="_blank"
              rel="noreferrer"
              className="block border-b border-border px-3 py-2 hover:bg-bg-input"
            >
              <div className="flex gap-2">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0"
                  style={{ background: IMPORTANCE_COLOR[a.importance] }}
                />
                <div className="min-w-0">
                  <div className="line-clamp-2 text-[12px] text-text-primary">
                    {a.title}
                  </div>
                  <div className="text-[10px] text-text-disabled">
                    {a.source} · {relTime(a.ts)}
                    {a.originIso2 ? ` · ${a.originIso2}` : ""}
                  </div>
                </div>
              </div>
            </a>
          ))}
        {id === "desk" &&
          zones.map(z => (
            <div key={z.id} className="border-b border-border px-3 py-3">
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2"
                  style={{ background: RISK_COLOR[z.risk] }}
                />
                <span className="text-[11px] font-bold uppercase text-text-secondary">
                  {z.risk}
                </span>
                <span className="text-body-strong text-text-primary">
                  {z.name}
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-5 text-text-secondary">
                {z.narrative}
              </p>
              <div className="mt-1 text-[10px] text-text-disabled">
                {z.signals.length} signals · {z.radiusKm} km
              </div>
            </div>
          ))}
        {id === "pm" &&
          events.map(ev => {
            const open = ev.id === selectedPmId;
            const hist = ev.history ?? [];
            return (
              <div
                key={ev.id}
                ref={open ? selectedRef : undefined}
                className={cn("border-b border-border", open && "bg-bg-input")}
              >
                <button
                  type="button"
                  onClick={() => onSelectPm?.(ev.id)}
                  className="block w-full px-3 py-2 text-left hover:bg-bg-input"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="line-clamp-2 text-[12px] text-text-primary">
                      {ev.question}
                    </div>
                    <span className="tnum shrink-0 text-value-sm text-text-primary">
                      {Math.round(ev.probability)}%
                    </span>
                  </div>
                  <div className="text-[10px] text-text-disabled">
                    ${Math.round(ev.volume24h).toLocaleString()} vol
                    {ev.countries[0] ? ` · ${ev.countries[0].name}` : ""}
                  </div>
                </button>
                {open && (
                  <div className="px-3 pb-3">
                    {hist.length > 1 ? (
                      <Sparkline
                        data={hist.map(h => ({
                          label: h.date,
                          value: h.value,
                        }))}
                        color={BRAND_GREEN}
                        variant="step"
                        className="h-16"
                        format={v => `${Math.round(v)}%`}
                      />
                    ) : (
                      <div className="py-2 text-[11px] text-text-disabled">
                        No price history published
                      </div>
                    )}
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block text-[11px] text-accent hover:underline"
                    >
                      Open in Markets
                    </a>
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </aside>
  );
}
