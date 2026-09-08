/**
 * Multi-chart layout grid using react-resizable-panels.
 */
import { Panel, Group, Separator } from "react-resizable-panels";
import type { Layout } from "react-resizable-panels";
import type { LayoutMode } from "./types";

type Props = {
  mode: LayoutMode;
  sizes: number[];
  onLayout: (sizes: number[]) => void;
  children: React.ReactNode[];
};

function layoutToArray(layout: Layout): number[] {
  return Object.values(layout);
}

export default function ChartLayoutGrid({ mode, onLayout, children }: Props) {
  const handle = (
    <Separator className="relative z-10 bg-border transition-colors duration-150 hover:bg-accent" />
  );

  if (mode === "1") {
    return <div className="h-full min-h-0">{children[0]}</div>;
  }

  if (mode === "2v") {
    return (
      <Group orientation="horizontal" className="h-full min-h-0" onLayoutChange={(l) => onLayout(layoutToArray(l))}>
        <Panel defaultSize={50}>{children[0]}</Panel>
        {handle}
        <Panel defaultSize={50}>{children[1]}</Panel>
      </Group>
    );
  }

  if (mode === "2h") {
    return (
      <Group orientation="vertical" className="h-full min-h-0" onLayoutChange={(l) => onLayout(layoutToArray(l))}>
        <Panel defaultSize={50}>{children[0]}</Panel>
        {handle}
        <Panel defaultSize={50}>{children[1]}</Panel>
      </Group>
    );
  }

  if (mode === "3") {
    return (
      <Group orientation="horizontal" className="h-full min-h-0" onLayoutChange={(l) => onLayout(layoutToArray(l))}>
        <Panel defaultSize={50}>{children[0]}</Panel>
        {handle}
        <Panel defaultSize={50}>
          <Group orientation="vertical" onLayoutChange={(l) => onLayout(layoutToArray(l))}>
            <Panel defaultSize={50}>{children[1]}</Panel>
            {handle}
            <Panel defaultSize={50}>{children[2]}</Panel>
          </Group>
        </Panel>
      </Group>
    );
  }

  // 4 = vertical stack of two horizontal groups
  return (
    <Group orientation="vertical" className="h-full min-h-0" onLayoutChange={(l) => onLayout(layoutToArray(l))}>
      <Panel defaultSize={50}>
        <Group orientation="horizontal" onLayoutChange={(l) => onLayout(layoutToArray(l))}>
          <Panel defaultSize={50}>{children[0]}</Panel>
          {handle}
          <Panel defaultSize={50}>{children[1]}</Panel>
        </Group>
      </Panel>
      {handle}
      <Panel defaultSize={50}>
        <Group orientation="horizontal" onLayoutChange={(l) => onLayout(layoutToArray(l))}>
          <Panel defaultSize={50}>{children[2]}</Panel>
          {handle}
          <Panel defaultSize={50}>{children[3]}</Panel>
        </Group>
      </Panel>
    </Group>
  );
}
