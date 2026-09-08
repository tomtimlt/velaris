/**
 * Left vertical rail of drawing tools.
 *
 * Groups mirror TradingView. Each group button activates the group's default
 * tool via the invisible ToolBindingBridge.
 */
import { useState } from "react";
import {
  Magnet,
  Lock,
  EyeOff,
  Trash2,
  Star,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocalState } from "@/components/macro/hooks";
import { TOOL_GROUPS, toolById, toolByClassName, type Tool } from "../toolCatalogue";
import Modal, { ActionButton } from "@/components/macro/primitives/Modal";
import * as Popover from "@radix-ui/react-popover";

type Props = {
  bridgeRef: React.RefObject<{ activate: (id: string) => void } | null>;
  activeTool: string | null;
  magnetOn: boolean;
  onToggleMagnet: () => void;
  onClearTool: () => void;
};

const DEFAULT_TOOL_OF_GROUP: Record<string, string> = {
  trend: "segment",
  channels: "parallelChannel",
  fibonacci: "fibonacci",
  elliott: "elliott5",
  shapes: "rectangleAnnotation",
  annotations: "labelAnnotation",
  flags: "flagCirclepin",
  measure: "measureXY",
  zoom: "zoomXY",
};

export default function DrawingRail({ bridgeRef, activeTool, magnetOn, onToggleMagnet, onClearTool }: Props) {
  const [favTools, setFavTools] = useLocalState<string[]>("macro:chart:fav-tools", [
    "segment",
    "horizontalLine",
    "fibonacci",
    "rectangleAnnotation",
    "labelAnnotation",
  ]);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [showClear, setShowClear] = useState(false);

  const activate = (id: string) => {
    bridgeRef.current?.activate(id);
  };

  const toggleFav = (id: string) => {
    setFavTools((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="relative flex w-11 shrink-0 flex-col items-center gap-0.5 border-r border-border bg-bg-panel py-1">
      {favTools.map((id) => {
        const tool = toolById(id);
        if (!tool) return null;
        return (
          <ToolButton
            key={id}
            tool={tool}
            active={activeTool === tool.className}
            onClick={() => activate(id)}
          />
        );
      })}

      <span className="my-1 h-px w-6 bg-border" />

      {TOOL_GROUPS.filter((g) => g.tools.length > 0).map((group) => {
        const defaultId = DEFAULT_TOOL_OF_GROUP[group.id] ?? group.tools[0].id;
        const Icon = activeTool ? toolByClassName(activeTool)?.icon ?? group.icon : group.icon;
        return (
          <Popover.Root key={group.id} open={openGroup === group.id} onOpenChange={(o) => setOpenGroup(o ? group.id : null)}>
            <Popover.Trigger asChild>
              <button
                type="button"
                onClick={() => activate(defaultId)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setOpenGroup(group.id);
                }}
                className={cn(
                  "relative flex h-9 w-9 items-center justify-center rounded-md transition-colors duration-100",
                  group.tools.some((t) => activeTool === t.className)
                    ? "bg-accent/15 text-accent"
                    : "text-text-secondary hover:bg-bg-input hover:text-text-primary",
                )}
                title={group.label}
              >
                <Icon size={16} strokeWidth={1.5} />
                <ChevronRight size={10} strokeWidth={1.5} className="absolute bottom-1 right-1 text-text-disabled" />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content side="right" sideOffset={4} className="z-50 min-w-[180px] rounded-xl ui-glass py-1">
                <div className="px-3 pb-1 pt-2 text-section-label uppercase text-text-secondary">{group.label}</div>
                {group.tools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      activate(tool.id);
                      setOpenGroup(null);
                    }}
                    className={cn(
                      "flex h-8 w-full items-center gap-2 px-3 text-left text-label-sm transition-colors duration-100",
                      activeTool === tool.className ? "bg-accent/15 text-text-primary" : "text-text-secondary hover:bg-bg-input hover:text-text-primary",
                    )}
                  >
                    <tool.icon size={14} strokeWidth={1.5} />
                    <span className="flex-1 truncate">{tool.label}</span>
                    {tool.shortcut && <span className="text-mono-sm text-text-disabled">{tool.shortcut}</span>}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFav(tool.id);
                      }}
                      className={cn(
                        "text-text-disabled hover:text-accent",
                        favTools.includes(tool.id) && "text-accent",
                      )}
                    >
                      <Star size={12} strokeWidth={1.5} />
                    </button>
                  </button>
                ))}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        );
      })}

      <div className="flex-1" />

      <ToolButton icon={Magnet} active={magnetOn} onClick={onToggleMagnet} title="Magnet" />
      <ToolButton icon={Lock} onClick={() => {}} title="Lock drawings" />
      <ToolButton icon={EyeOff} onClick={() => {}} title="Hide drawings" />
      <ToolButton icon={Trash2} onClick={() => setShowClear(true)} title="Remove all" />

      <Modal open={showClear} onOpenChange={setShowClear} title="Clear drawings">
        <p className="text-body text-text-secondary">Remove all drawings and annotations from this chart?</p>
        <div className="mt-4 flex justify-end gap-2">
          <ActionButton onClick={() => setShowClear(false)}>Cancel</ActionButton>
          <ActionButton
            variant="primary"
            onClick={() => {
              setShowClear(false);
              onClearTool();
            }}
          >
            Clear
          </ActionButton>
        </div>
      </Modal>
    </div>
  );
}

function ToolButton({
  tool,
  icon: Icon,
  active,
  onClick,
  title,
}: {
  tool?: Tool;
  icon?: React.ComponentType<{ size: number; strokeWidth: number }>;
  active?: boolean;
  onClick: () => void;
  title?: string;
}) {
  const Comp = tool?.icon ?? Icon;
  if (!Comp) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? tool?.label}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-md transition-colors duration-100",
        active ? "bg-accent/15 text-accent" : "text-text-secondary hover:bg-bg-input hover:text-text-primary",
      )}
    >
      <Comp size={16} strokeWidth={1.5} />
    </button>
  );
}
