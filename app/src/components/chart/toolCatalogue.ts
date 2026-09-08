/**
 * Highcharts Stock drawing tools exposed as a TradingView-style rail.
 *
 * The className of every tool must match the binding registered by the
 * stock-tools module. These are the 34 bindings available in Highcharts 13.
 */
import type { LucideIcon } from "lucide-react";
import {
  MousePointer2,
  TrendingUp,
  Waypoints,
  Spline,
  Waves,
  Square,
  Type,
  Flag,
  Ruler,
  ZoomIn,
  Crosshair,
  MoveRight,
  ArrowRight,
  Minus,
  GripVertical,
  GitCommitHorizontal,
  GitFork,
  PenTool,
  Maximize,
} from "lucide-react";

export type Tool = {
  id: string;
  className: string;
  label: string;
  icon: LucideIcon;
  shortcut?: string;
};

export type ToolGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  tools: Tool[];
};

const trendLines: Tool[] = [
  { id: "segment", className: "highcharts-segment", label: "Segment", icon: Minus, shortcut: "alt+t" },
  { id: "arrowSegment", className: "highcharts-arrow-segment", label: "Arrow Segment", icon: ArrowRight },
  { id: "ray", className: "highcharts-ray", label: "Ray", icon: MoveRight },
  { id: "arrowRay", className: "highcharts-arrow-ray", label: "Arrow Ray", icon: ArrowRight },
  { id: "infinityLine", className: "highcharts-infinity-line", label: "Trend Line", icon: TrendingUp },
  { id: "arrowInfinityLine", className: "highcharts-arrow-infinity-line", label: "Arrow Line", icon: ArrowRight },
  { id: "horizontalLine", className: "highcharts-horizontal-line", label: "Horizontal Line", icon: GripVertical, shortcut: "alt+h" },
  { id: "verticalLine", className: "highcharts-vertical-line", label: "Vertical Line", icon: GitCommitHorizontal, shortcut: "alt+v" },
];

const channels: Tool[] = [
  { id: "parallelChannel", className: "highcharts-parallel-channel", label: "Parallel Channel", icon: Waypoints },
  { id: "pitchfork", className: "highcharts-pitchfork", label: "Pitchfork", icon: GitFork },
  { id: "crooked3", className: "highcharts-crooked3", label: "Crooked 3 Lines", icon: PenTool },
  { id: "crooked5", className: "highcharts-crooked5", label: "Crooked 5 Lines", icon: PenTool },
];

const fibonacci: Tool[] = [
  { id: "fibonacci", className: "highcharts-fibonacci", label: "Fib Retracement", icon: Spline, shortcut: "alt+f" },
  { id: "fibonacciTimeZones", className: "highcharts-fibonacci-time-zones", label: "Fib Time Zones", icon: Spline },
  { id: "timeCycles", className: "highcharts-time-cycles", label: "Time Cycles", icon: Spline },
];

const elliott: Tool[] = [
  { id: "elliott3", className: "highcharts-elliott3", label: "Elliott 3", icon: Waves },
  { id: "elliott5", className: "highcharts-elliott5", label: "Elliott 5", icon: Waves },
];

const shapes: Tool[] = [
  { id: "rectangleAnnotation", className: "highcharts-rectangle-annotation", label: "Rectangle", icon: Square, shortcut: "alt+r" },
  { id: "circleAnnotation", className: "highcharts-circle-annotation", label: "Circle", icon: Square },
  { id: "ellipseAnnotation", className: "highcharts-ellipse-annotation", label: "Ellipse", icon: Square },
];

const annotations: Tool[] = [
  { id: "labelAnnotation", className: "highcharts-label-annotation", label: "Label", icon: Type },
  { id: "verticalLabel", className: "highcharts-vertical-label", label: "Vertical Label", icon: Type },
  { id: "verticalArrow", className: "highcharts-vertical-arrow", label: "Vertical Arrow", icon: ArrowRight },
  { id: "verticalCounter", className: "highcharts-vertical-counter", label: "Vertical Counter", icon: Type },
];

const flags: Tool[] = [
  { id: "flagCirclepin", className: "highcharts-flag-circlepin", label: "Flag Circle", icon: Flag },
  { id: "flagDiamondpin", className: "highcharts-flag-diamondpin", label: "Flag Diamond", icon: Flag },
  { id: "flagSquarepin", className: "highcharts-flag-squarepin", label: "Flag Square", icon: Flag },
  { id: "flagSimplepin", className: "highcharts-flag-simplepin", label: "Flag Simple", icon: Flag },
];

const measure: Tool[] = [
  { id: "measureXY", className: "highcharts-measure-xy", label: "Measure XY", icon: Ruler },
  { id: "measureX", className: "highcharts-measure-x", label: "Measure X", icon: Ruler },
  { id: "measureY", className: "highcharts-measure-y", label: "Measure Y", icon: Ruler },
];

const zoom: Tool[] = [
  { id: "zoomXY", className: "highcharts-zoom-xy", label: "Zoom XY", icon: ZoomIn },
  { id: "zoomX", className: "highcharts-zoom-x", label: "Zoom X", icon: Maximize },
  { id: "zoomY", className: "highcharts-zoom-y", label: "Zoom Y", icon: Maximize },
];

export const TOOL_GROUPS: ToolGroup[] = [
  { id: "cursor", label: "Cursor", icon: MousePointer2, tools: [] },
  { id: "trend", label: "Trend Lines", icon: TrendingUp, tools: trendLines },
  { id: "channels", label: "Channels", icon: Waypoints, tools: channels },
  { id: "fibonacci", label: "Fibonacci", icon: Spline, tools: fibonacci },
  { id: "elliott", label: "Elliott", icon: Waves, tools: elliott },
  { id: "shapes", label: "Shapes", icon: Square, tools: shapes },
  { id: "annotations", label: "Annotations", icon: Type, tools: annotations },
  { id: "flags", label: "Flags", icon: Flag, tools: flags },
  { id: "measure", label: "Measure", icon: Ruler, tools: measure },
  { id: "zoom", label: "Zoom", icon: ZoomIn, tools: zoom },
  { id: "position", label: "Position", icon: Crosshair, tools: [] },
];

export const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools);

export function toolById(id: string): Tool | undefined {
  return ALL_TOOLS.find((t) => t.id === id);
}

export function toolByClassName(className: string): Tool | undefined {
  return ALL_TOOLS.find((t) => t.className === className);
}
