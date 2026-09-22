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
  BellElectric,
  Sparkles,
} from 'lucide-react'
import { isBetaTest } from '@/lib/beta'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  /** Behind the PRO toggle; core entries stay visible for everyone. */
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
      { path: '/direction-overview', label: 'Direction', icon: Milestone, pro: true },
      { path: '/trend', label: 'Trend Grid', icon: ChartColumn, pro: true },
    ],
  },
  {
    title: 'FLOWS',
    items: [
      { path: '/market-live', label: 'Live Tape', icon: RadioTower },
      { path: '/chart', label: 'Charts', icon: ChartCandlestick },
      { path: '/economic-calendar', label: 'Event Calendar', icon: CalendarRange },
      { path: '/interest-rates', label: 'Rates', icon: Landmark, pro: true },
      { path: '/macro-data', label: 'Macro Stats', icon: DatabaseZap, pro: true },
      { path: '/seasonality', label: 'Seasonality', icon: Repeat, pro: true },
      { path: '/asset-correlation', label: 'Correlations', icon: Link2, pro: true },
      { path: '/microstructure', label: 'Microstructure', icon: Split, pro: true },
    ],
  },
  {
    title: 'EXPOSURE',
    items: [
      { path: '/dmx', label: 'DMX', icon: CircleGauge, pro: true },
      { path: '/cot', label: 'COT', icon: ListChecks, pro: true },
      { path: '/risk', label: 'Risk', icon: ShieldQuestion, pro: true },
      { path: '/polymarket-radar', label: 'Polymarket Radar', icon: Crosshair, pro: true },
    ],
  },
  {
    title: 'LAB',
    items: [
      { path: '/article-feed', label: 'Articles', icon: ScrollText, pro: true },
      { path: '/daily-recap', label: 'Daily Brief', icon: NotebookText },
      { path: '/backtest', label: 'Backtest', icon: FlaskRound, pro: true },
      { path: '/stat-lab', label: 'Quant Lab', icon: FunctionSquare, pro: true },
      { path: '/pair-trading', label: 'Pairs', icon: ArrowLeftRight, pro: true },
    ],
  },
  {
    title: 'SIGNALS',
    items: [
      { path: '/alerts', label: 'Alerts', icon: BellElectric },
      { path: '/ai-bias', label: 'AI Bias', icon: Sparkles, pro: true },
    ],
  },
]

const BETA_HIDDEN = new Set(['/ai-bias'])

export const NAV_SECTIONS: NavSection[] = isBetaTest
  ? ALL_NAV_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) => !BETA_HIDDEN.has(item.path)),
    })).filter((section) => section.items.length > 0)
  : ALL_NAV_SECTIONS

export const ALL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items)

/**
 * Two-tier nav (src/lib/proMode.ts): the eight core entries by default, the
 * deep pages behind the PRO toggle. Routes are untouched — ALL_NAV_ITEMS
 * stays the full list, so a hidden page remains reachable by URL/preset.
 */
export function navSections(proEnabled: boolean): NavSection[] {
  if (proEnabled) return NAV_SECTIONS
  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.pro),
  })).filter((section) => section.items.length > 0)
}

/** Colored nav thumb: hover, else open tray, else the route section. */
export function chromeIndicatorKey(
  hoverGroup: string | null,
  openGroup: string | null,
  currentGroup: string | null
): string | null {
  return hoverGroup ?? openGroup ?? currentGroup
}

export function pageTitleForPath(pathname: string): string {
  if (pathname === '/monitor') return 'Monitor'
  if (pathname === '/presets') return 'Presets'
  const item = ALL_NAV_ITEMS.find((i) => i.path === pathname)
  return item ? item.label : 'Macro Pulse'
}
