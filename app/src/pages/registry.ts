import type { ComponentType } from 'react'
import MacroOverview from './MacroOverview'
import AssetOverview from './AssetOverview'
import MacroWorld from './MacroWorld'
import DirectionOverview from './DirectionOverview'
import MarketLive from './MarketLive'
import EconomicCalendar from './EconomicCalendar'
import InterestRates from './InterestRates'
import MacroData from './MacroData'
import Seasonality from './Seasonality'
import AssetCorrelation from './AssetCorrelation'
import Microstructure from './Microstructure'
import Dmx from './Dmx'
import Cot from './Cot'
import PolymarketRadar from './PolymarketRadar'
import Trend from './Trend'
import Alerts from './Alerts'
import ArticleFeed from './ArticleFeed'
import DailyRecap from './DailyRecap'
import Chart from './Chart'
import AiBias from './AiBias'
import Backtest from './Backtest'
import StatLab from './StatLab'
import PairTrading from './PairTrading'
import Risk from './Risk'

/**
 * Built pages, keyed by the nav path in src/lib/nav.ts.
 * Any nav path absent from this map renders <PlaceholderPage/>.
 */
export const PAGE_COMPONENTS: Record<string, ComponentType> = {
  '/': MacroOverview,
  '/asset-overview': AssetOverview,
  '/macro-world': MacroWorld,
  '/direction-overview': DirectionOverview,
  '/trend': Trend,
  '/market-live': MarketLive,
  '/chart': Chart,
  '/economic-calendar': EconomicCalendar,
  '/interest-rates': InterestRates,
  '/macro-data': MacroData,
  '/seasonality': Seasonality,
  '/asset-correlation': AssetCorrelation,
  '/microstructure': Microstructure,
  '/dmx': Dmx,
  '/cot': Cot,
  '/polymarket-radar': PolymarketRadar,
  '/article-feed': ArticleFeed,
  '/daily-recap': DailyRecap,
  '/alerts': Alerts,
  '/ai-bias': AiBias,
  '/backtest': Backtest,
  '/stat-lab': StatLab,
  '/pair-trading': PairTrading,
  '/risk': Risk,
}

export function isBuilt(path: string): boolean {
  return PAGE_COMPONENTS[path] != null
}
