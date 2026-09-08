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

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
}

export interface NavSection {
  title: string
  items: NavItem[]
}

export const NAV_SECTIONS: NavSection[] = [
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
      { path: '/asset-correlation', label: 'Correlations', icon: Link2 },
      { path: '/microstructure', label: 'Microstructure', icon: Split },
    ],
  },
  {
    title: 'EXPOSURE',
    items: [
      { path: '/dmx', label: 'DMX', icon: CircleGauge },
      { path: '/cot', label: 'COT', icon: ListChecks },
      { path: '/risk', label: 'Risk', icon: ShieldQuestion },
      { path: '/polymarket-radar', label: 'Prediction Radar', icon: Crosshair },
    ],
  },
  {
    title: 'LAB',
    items: [
      { path: '/article-feed', label: 'Articles', icon: ScrollText },
      { path: '/daily-recap', label: 'Daily Brief', icon: NotebookText },
      { path: '/backtest', label: 'Backtest', icon: FlaskRound },
      { path: '/stat-lab', label: 'Quant Lab', icon: FunctionSquare },
      { path: '/pair-trading', label: 'Pairs', icon: ArrowLeftRight },
    ],
  },
  {
    title: 'SIGNALS',
    items: [
      { path: '/alerts', label: 'Alerts', icon: BellElectric },
      { path: '/ai-bias', label: 'AI Bias', icon: Sparkles },
    ],
  },
]

export const ALL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items)

export function pageTitleForPath(pathname: string): string {
  if (pathname === '/monitor') return 'Monitor'
  if (pathname === '/presets') return 'Presets'
  const item = ALL_NAV_ITEMS.find((i) => i.path === pathname)
  return item ? item.label : 'Macro Pulse'
}
