/**
 * Invisible bridge between React UI and Highcharts NavigationBindings.
 *
 * NavigationBindings attaches click listeners once, at chart construction, to
 * containers matching `bindingsClassName`. A hidden container rendered before
 * the chart holds one button per tool with the exact className Highcharts
 * expects. The visible UI calls `activate(toolId)` which fires `.click()` on
 * the hidden button, so the stock-tools module performs the drawing logic.
 */
import { forwardRef, useImperativeHandle, useRef } from "react";
import { ALL_TOOLS } from "./toolCatalogue";

export type ToolBridge = {
  activate: (toolId: string) => void;
};

type Props = {
  cellId: string;
};

export const ToolBindingBridge = forwardRef<ToolBridge, Props>(({ cellId }, ref) => {
  const host = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    activate: (toolId: string) => {
      host.current?.querySelector<HTMLButtonElement>(`[data-tool="${toolId}"]`)?.click();
    },
  }));
  return (
    <div ref={host} className={`hcx-bindings-${cellId}`} hidden aria-hidden="true">
      {ALL_TOOLS.map((t) => (
        <button key={t.id} type="button" data-tool={t.id} className={t.className} tabIndex={-1} />
      ))}
    </div>
  );
});

ToolBindingBridge.displayName = "ToolBindingBridge";
