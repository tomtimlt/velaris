import type { LucideIcon } from 'lucide-react'
import {
  Orbit,
  Layers,
  Map,
  Milestone,
  ChartColumn,
  RadioTower,
  ChartCandlestick,
  CalendarRange,
  Landmark,
  DatabaseZap,
  Repeat,
  Link2,
  Split,
  CircleGauge,
  ListChecks,
  ShieldQuestion,
  Crosshair,
  ScrollText,
  NotebookText,
  FlaskRound,
  FunctionSquare,
  ArrowLeftRight,
  Sparkles,
} from 'lucide-react'
import { isBetaTest } from '@/lib/beta'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  /** Unlisted from nav and palette; the route stays alive (URL access). */
  pro?: boolean
}

export interface NavSection {
  title: string
  items: NavItem[]
}

const ALL_NAV_SECTIONS: NavSection[] = [
  {
    title: 'COMMAND',
    items: [
      { path: '/', label: 'Macro Pulse', icon: Orbit },
      { path: '/asset-overview', label: 'Asset Board', icon: Layers },
      { path: '/macro-world', label: 'Global View', icon: Map },
      { path: '/direction-overview', label: 'Direction', icon: Milestone },
      { path: '/trend', label: 'Trend Grid', icon: ChartColumn },
    ],
  },
  {
    title: 'FLOWS',
    items: [
      { path: '/market-live', label: 'Live Tape', icon: RadioTower },
      { path: '/chart', label: 'Charts', icon: ChartCandlestick },
      { path: '/economic-calendar', label: 'Event Calendar', icon: CalendarRange },
      { path: '/interest-rates', label: 'Rates', icon: Landmark },
      { path: '/macro-data', label: 'Macro Stats', icon: DatabaseZap },
      { path: '/seasonality', label: 'Seasonality', icon: Repeat },
      { path: '/asset-correlation', label: 'Correlations', icon: Link2, pro: true },
      { path: '/microstructure', label: 'Microstructure', icon: Split, pro: true },
    ],
  },
  {
    title: 'EXPOSURE',
    items: [
      { path: '/dmx', label: 'DMX', icon: CircleGauge },
      { path: '/cot', label: 'COT', icon: ListChecks },
      { path: '/risk', label: 'Risk', icon: ShieldQuestion },
      { path: '/polymarket-radar', label: 'Polymarket Radar', icon: Crosshair },
    ],
  },
  {
    title: 'RESEARCH',
    items: [
      { path: '/article-feed', label: 'Articles', icon: ScrollText },
      { path: '/daily-recap', label: 'Daily Brief', icon: NotebookText },
      { path: '/backtest', label: 'Backtest', icon: FlaskRound, pro: true },
      { path: '/stat-lab', label: 'Quant Lab', icon: FunctionSquare, pro: true },
      { path: '/pair-trading', label: 'Pairs', icon: ArrowLeftRight, pro: true },
      { path: '/ai-bias', label: 'AI Bias', icon: Sparkles, pro: true },
    ],
  },
]

const BETA_HIDDEN = new Set(['/ai-bias'])

/** Every routed page: beta-hidden items lose their route, unlisted ones keep it. */
const ROUTED_SECTIONS: NavSection[] = isBetaTest
  ? ALL_NAV_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) => !BETA_HIDDEN.has(item.path)),
    })).filter((section) => section.items.length > 0)
  : ALL_NAV_SECTIONS

/**
 * What the chrome lists: the market pages. Power pages (pro: true —
 * correlations, microstructure, backtest, quant lab, pairs, AI bias) are
 * unlisted, not removed: ALL_NAV_ITEMS still routes them, so each stays
 * reachable by URL. Sections emptied by the filter drop out.
 */
export const NAV_SECTIONS: NavSection[] = ROUTED_SECTIONS.map((section) => ({
  ...section,
  items: section.items.filter((item) => !item.pro),
})).filter((section) => section.items.length > 0)

/** Full routed list — App routes and page titles, whether listed or not. */
export const ALL_NAV_ITEMS: NavItem[] = ROUTED_SECTIONS.flatMap((s) => s.items)

/** Colored nav thumb: hover, else open tray, else the route section. */
export function chromeIndicatorKey(
  hoverGroup: string | null,
  openGroup: string | null,
  currentGroup: string | null
): string | null {
  return hoverGroup ?? openGroup ?? currentGroup
}

/**
 * Four-letter desk mnemonic for a destination ("Macro Pulse" → MPLS), shown
 * beside each entry the way terminal function codes are.
 */
export function mnemonic(label: string): string {
  const words = label.toUpperCase().replace(/[^A-Z ]/g, "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1 && words[0].length <= 4) return words[0];
  let code = words.map(w => w[0]).join("").slice(0, 4);
  const tail = words[words.length - 1].slice(1).replace(/[AEIOU]/g, "");
  for (const ch of tail) {
    if (code.length >= 4) break;
    code += ch;
  }
  return code;
}

export function pageTitleForPath(pathname: string): string {
  if (pathname === '/monitor') return 'Monitor'
  if (pathname === '/presets') return 'Presets'
  const item = ALL_NAV_ITEMS.find((i) => i.path === pathname)
  return item ? item.label : 'Macro Pulse'
}
