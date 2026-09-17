import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import type { Projection } from "./shared";

function Pill({
  active,
  children,
  onClick,
  disabled,
  title,
}: {
  active?: boolean;
  children: string;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "h-6 px-2 text-[11px] font-semibold uppercase tracking-[0.06em]",
        disabled && "cursor-not-allowed text-text-disabled",
        !disabled && active && "bg-bg-input text-text-primary",
        !disabled && !active && "text-text-secondary hover:text-text-primary"
      )}
    >
      {children}
    </button>
  );
}

export default function TopBar({
  projection,
  onProjection,
  layerGrid,
  panelSwitcher,
}: {
  projection: Projection;
  onProjection: (p: Projection) => void;
  layerGrid: ReactNode;
  panelSwitcher: ReactNode;
}) {
  return (
    <header className="relative z-20 flex h-10 shrink-0 items-center gap-3 border-b border-border bg-bg-panel px-3">
      <div className="flex items-center border border-border">
        <Pill
          active={projection === "globe"}
          onClick={() => onProjection("globe")}
        >
          Globe
        </Pill>
        <Pill
          active={projection === "flat"}
          onClick={() => onProjection("flat")}
        >
          Flat
        </Pill>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-3">
        {layerGrid}
        {panelSwitcher}
      </div>
    </header>
  );
}
