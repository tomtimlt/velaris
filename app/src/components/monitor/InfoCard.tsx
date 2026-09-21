import { BRAND_GREEN, BRAND_GREEN_MID } from "@/lib/brandColors";
import {
  IMPORTANCE_COLOR,
  QUAKE_COLOR,
  RISK_COLOR,
  MIL_COLOR,
  flagClass,
  relTime,
  formatUsd,
} from "./shared";
import type {
  GeoArticle,
  MilFlight,
  NewsArc,
  PmEvent,
  Quake,
  Zone,
} from "./shared";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import Sparkline from "@/components/macro/chart/Sparkline";

function Shell({
  children,
  onClose,
  glass = false,
}: {
  children: ReactNode;
  onClose: () => void;
  glass?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative",
        glass
          ? "w-[340px] ui-glass"
          : "w-[300px] border border-border bg-bg-panel/94 shadow-[-4px_0_16px_rgba(0,0,0,0.45)] backdrop-blur-md"
      )}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-2 top-1.5 text-text-secondary hover:text-text-primary"
        aria-label="Close"
      >
        ×
      </button>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 px-3 py-1 text-[11px]">
      <span className="uppercase tracking-[0.06em] text-text-secondary">
        {k}
      </span>
      <span className="tnum text-text-primary">{v}</span>
    </div>
  );
}

export function QuakeCard({ q, onClose }: { q: Quake; onClose: () => void }) {
  return (
    <Shell onClose={onClose}>
      <div className="flex items-baseline justify-between gap-2 border-b border-border px-3 py-2 pr-7">
        <span
          className="text-[11px] font-bold uppercase"
          style={{ color: QUAKE_COLOR[q.band] }}
        >
          {q.band}
        </span>
        <span className="tnum text-value-md text-text-primary">
          M{q.mag.toFixed(1)}
        </span>
      </div>
      <p className="px-3 py-2 text-[12px] text-text-primary">{q.place}</p>
      <Row k="Depth" v={`${Math.round(q.depthKm)} km · ${q.depthClass}`} />
      <Row k="Coords" v={`${q.lat.toFixed(3)}, ${q.lon.toFixed(3)}`} />
      <Row k="Time" v={`${q.time.replace("T", " ").slice(0, 19)} UTC`} />
      <Row k="USGS" v={q.id} />
      <div className="px-3 pb-2 text-[10px] text-text-disabled">
        {relTime(q.time)}
      </div>
    </Shell>
  );
}

export function MilCard({ f, onClose }: { f: MilFlight; onClose: () => void }) {
  const color = MIL_COLOR[f.klass] ?? "#9A9AA8";
  return (
    <Shell onClose={onClose}>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 pr-7">
        <span className="h-2 w-2" style={{ background: color }} />
        <span className="text-[11px] font-bold uppercase text-text-primary">
          {f.klass}
        </span>
        <span className="ml-auto text-[11px] text-text-secondary">
          {f.type ?? "—"} · {f.onGround ? "GND" : "AIR"}
        </span>
      </div>
      <div className="px-3 py-2 text-body-strong text-text-primary">
        {f.callsign} {f.registration ? `(${f.registration})` : ""}
      </div>
      <Row
        k="Alt"
        v={f.altFl != null ? `FL${String(f.altFl).padStart(3, "0")}` : "N/A"}
      />
      <Row
        k="Spd / Trk"
        v={`${f.speedKt ?? "N/A"} kn · ${f.track ?? "N/A"}°`}
      />
      <Row k="Squawk" v={f.squawk ?? "—"} />
      <Row k="ICAO" v={f.hex.toUpperCase()} />
      <div className="px-3 pb-2 text-[10px] text-text-disabled">
        {relTime(f.seenAt)}
      </div>
    </Shell>
  );
}

export function ArcCard({
  arc,
  onClose,
}: {
  arc: NewsArc;
  onClose: () => void;
}) {
  const shown = arc.articles.slice(0, 5);
  const more = arc.articles.length - shown.length;
  return (
    <Shell onClose={onClose}>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 pr-7">
        <span className={cn(flagClass(arc.from), "shrink-0")} />
        <span className="text-[12px] text-text-primary">
          {arc.fromName} → {arc.toName}
        </span>
        <span className={cn(flagClass(arc.to), "shrink-0")} />
        <span className="ml-auto tnum text-[11px] text-text-secondary">
          {arc.count} articles
        </span>
      </div>
      <div className="flex max-h-[260px] flex-col gap-1 overflow-y-auto p-2">
        {shown.map((a: GeoArticle) => (
          <a
            key={a.id}
            href={a.url}
            target="_blank"
            rel="noreferrer"
            className="block hover:bg-bg-input"
          >
            <div className="flex gap-2 px-1 py-1">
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
                </div>
              </div>
            </div>
          </a>
        ))}
        {more > 0 && (
          <div className="px-2 pb-1 text-[11px] text-text-secondary">
            +{more} more
          </div>
        )}
      </div>
    </Shell>
  );
}

export function ZoneCard({ z, onClose }: { z: Zone; onClose: () => void }) {
  return (
    <Shell onClose={onClose}>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 pr-7">
        <span className="h-2 w-2" style={{ background: RISK_COLOR[z.risk] }} />
        <span className="text-[11px] font-bold uppercase text-text-primary">
          {z.risk}
        </span>
        <span className="ml-auto tnum text-[11px] text-text-secondary">
          {z.signals.length} signals
        </span>
      </div>
      <div className="px-3 py-2 text-body-strong text-text-primary">
        {z.name}
      </div>
      <Row k="Radius" v={`${z.radiusKm} km`} />
      <p className="px-3 py-2 text-[12px] leading-5 text-text-secondary">
        {z.narrative}
      </p>
      {z.markets.length > 0 && (
        <div className="flex flex-wrap gap-1 px-3 pb-2">
          {z.markets.map(m => (
            <span
              key={m}
              className="border border-border px-1.5 py-0.5 text-[10px] text-text-secondary"
            >
              {m}
            </span>
          ))}
        </div>
      )}
    </Shell>
  );
}

export function PmCard({
  ev,
  source,
  onClose,
}: {
  ev: PmEvent;
  source?: "polymarket" | "kalshi";
  onClose: () => void;
}) {
  const kalshi = source === "kalshi";
  const brand = kalshi ? BRAND_GREEN_MID : BRAND_GREEN;
  const label = kalshi ? "Kalshi" : "Polymarket";
  return (
    <Shell onClose={onClose} glass>
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2 pr-7">
        <span className="h-2 w-2" style={{ background: brand }} />
        <span className="text-[11px] font-bold uppercase text-text-primary">
          {label}
        </span>
        {ev.domain && (
          <span className="border border-white/15 px-1 text-[10px] uppercase text-text-secondary">
            {ev.domain}
          </span>
        )}
        <span className="ml-auto tnum text-value-md text-text-primary">
          {Math.round(ev.probability)}%
        </span>
      </div>
      <p className="px-3 py-2 text-[12px] text-text-primary">{ev.question}</p>
      <Row k="Vol 24h" v={`$${Math.round(ev.volume24h).toLocaleString()}`} />
      {ev.movePp >= 1 && <Row k="Move" v={`${ev.movePp.toFixed(1)} pp`} />}
      {ev.history && ev.history.length > 1 && (
        <div className="px-3 pb-2">
          <Sparkline
            data={ev.history.map(h => ({ label: h.date, value: h.value }))}
            color={brand}
            variant="step"
            className="h-24"
            format={v => `${Math.round(v)}%`}
          />
        </div>
      )}
      <div className="flex flex-wrap gap-1 px-3 pb-2">
        {ev.countries.map(c => (
          <span
            key={c.iso2}
            className="flex items-center gap-1 text-[11px] text-text-secondary"
          >
            <span className={flagClass(c.iso2)} />
            {c.name}
          </span>
        ))}
      </div>
      <a
        href={ev.url}
        target="_blank"
        rel="noreferrer"
        className="block px-3 pb-2 text-[11px] text-accent hover:underline"
      >
        Open in Markets
      </a>
    </Shell>
  );
}

export type TradeView = {
  from: string;
  to: string;
  fromName: string;
  toName: string;
  fromExports: number | null;
  toExports: number | null;
  year: number;
};

export function TradeCard({
  t,
  onClose,
}: {
  t: TradeView;
  onClose: () => void;
}) {
  const both = t.fromExports != null && t.toExports != null;
  const net = both ? t.fromExports! - t.toExports! : 0;
  const surplusName = net > 0 ? t.fromName : t.toName;
  const surplusAbs = Math.abs(net);
  return (
    <Shell onClose={onClose}>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 pr-7">
        <span className={cn(flagClass(t.from), "shrink-0")} />
        <span className="text-[12px] text-text-primary">
          {t.fromName} → {t.toName}
        </span>
        <span className={cn(flagClass(t.to), "shrink-0")} />
      </div>
      <Row
        k="Bilateral volume"
        v={
          both
            ? formatUsd((t.fromExports ?? 0) + (t.toExports ?? 0))
            : "Partial reporting"
        }
      />
      <div className="flex items-center justify-between gap-3 px-3 py-1 text-[11px]">
        <span className="flex items-center gap-1.5 uppercase tracking-[0.06em] text-text-secondary">
          <span className="h-1.5 w-1.5 shrink-0 bg-[#FF8A1F]" />
          {t.fromName} exports
        </span>
        <span className="tnum text-text-primary">
          {t.fromExports != null ? formatUsd(t.fromExports) : "Not reported"}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 px-3 py-1 text-[11px]">
        <span className="flex items-center gap-1.5 uppercase tracking-[0.06em] text-text-secondary">
          <span className="h-1.5 w-1.5 shrink-0 bg-[#4A90D9]" />
          {t.toName} exports
        </span>
        <span className="tnum text-text-primary">
          {t.toExports != null ? formatUsd(t.toExports) : "Not reported"}
        </span>
      </div>
      {both && net !== 0 && (
        <Row k="Net surplus" v={`${surplusName} ${formatUsd(surplusAbs)}`} />
      )}
      <Row k="Year" v={String(t.year)} />
      <div className="px-3 pb-2 text-[10px] text-text-disabled">
        Annual · CEPII BACI
      </div>
    </Shell>
  );
}
