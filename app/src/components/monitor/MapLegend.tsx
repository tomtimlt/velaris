import type { ReactNode } from "react";
import { BRAND_GREEN } from "@/lib/brandColors";
import {
  IMPORTANCE_CHIPS,
  MIL_COLOR,
  POP_COLORS,
  QUAKE_COLOR,
  RISK_COLOR,
  TRADE_EXPORT,
  TRADE_IMPORT,
  type LiveLayerId,
} from "./shared";

const MIL_GROUPS: { color: string; label: string }[] = [
  { color: MIL_COLOR.fighter, label: "Fighter / bomber" },
  { color: MIL_COLOR.attack, label: "Attack / AWACS / tanker" },
  { color: MIL_COLOR.drone, label: "Drone" },
  { color: MIL_COLOR.recon, label: "Recon / ISR / patrol" },
  { color: MIL_COLOR.transport, label: "Transport / helo / trainer" },
  { color: MIL_COLOR.vip, label: "VIP" },
  { color: MIL_COLOR.unknown, label: "Unknown" },
];

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="h-2 w-2 shrink-0" style={{ background: color }} />
      <span className="text-[10px] text-text-secondary">{label}</span>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-text-secondary">
        {title}
      </div>
      <div className="mt-1 flex flex-col gap-0.5">{children}</div>
    </div>
  );
}

export default function MapLegend({
  layers,
}: {
  layers: Record<LiveLayerId, boolean>;
}) {
  const show =
    layers.pop ||
    layers.seis ||
    layers.mil ||
    layers.news ||
    layers.zone ||
    layers.trade ||
    layers.pm;
  if (!show) return null;

  return (
    <div className="pointer-events-none absolute bottom-8 left-3 z-10 max-h-[46vh] overflow-y-auto ui-glass px-3 py-2">
      <div className="flex flex-col gap-2.5">
        {layers.pop && (
          <Block title="Population">
            <div className="flex h-2 w-40">
              {POP_COLORS.map(c => (
                <span key={c} className="flex-1" style={{ background: c }} />
              ))}
            </div>
            <div className="flex justify-between text-[10px] text-text-disabled">
              <span>sub-1M</span>
              <span>1B+</span>
            </div>
          </Block>
        )}
        {layers.seis && (
          <Block title="Magnitude">
            <Swatch color={QUAKE_COLOR.MAJOR} label="Major ≥ 6.5" />
            <Swatch color={QUAKE_COLOR.STRONG} label="Strong ≥ 5.5" />
            <Swatch color={QUAKE_COLOR.MODERATE} label="Moderate ≥ 4.5" />
            <Swatch color={QUAKE_COLOR.LIGHT} label="Light" />
          </Block>
        )}
        {layers.mil && (
          <Block title="Military">
            {MIL_GROUPS.map(g => (
              <Swatch key={g.label} color={g.color} label={g.label} />
            ))}
          </Block>
        )}
        {layers.news && (
          <Block title="News importance">
            {IMPORTANCE_CHIPS.map(c => (
              <Swatch key={c.id} color={c.color} label={c.id} />
            ))}
          </Block>
        )}
        {layers.zone && (
          <Block title="Zones">
            {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map(r => (
              <Swatch key={r} color={RISK_COLOR[r]} label={r} />
            ))}
          </Block>
        )}
        {layers.trade && (
          <Block title="Trade">
            <Swatch color={TRADE_EXPORT} label="Export" />
            <Swatch color={TRADE_IMPORT} label="Import" />
          </Block>
        )}
        {layers.pm && (
          <Block title="Predictions">
            <Swatch color={BRAND_GREEN} label="Market ground" />
          </Block>
        )}
      </div>
    </div>
  );
}
