import GridCell from '@/components/macro/primitives/GridCell'
import VolatilityPanel from '@/components/macro/panels/VolatilityPanel'
import CurrencyStrength from '@/components/macro/CurrencyStrength'

const EQUITY_DEFAULTS = ['SPX', 'NDX', 'DJI', 'URTH', 'DAX', 'FTSE', 'N225', 'CAC']
const MEGA_DEFAULTS = ['NVDA', 'MSFT', 'AAPL', 'AMZN', 'GOOGL', 'META', 'TSM', 'AVGO']

/** Percentage-change comparison across asset classes, plus G10 currencies. */
export default function AssetOverview() {
  return (
    <div className="grid grid-cols-12 gap-3 lg:min-h-[1080px] lg:grid-rows-3">
      <GridCell index={0} span="col-span-12 lg:col-span-6">
        <VolatilityPanel
          title="Equities"
          klass="equities"
          defaultKeys={EQUITY_DEFAULTS}
          className="flex-1"
        />
      </GridCell>
      <GridCell index={1} span="col-span-12 lg:col-span-6">
        <CurrencyStrength className="flex-1" />
      </GridCell>
      <GridCell index={2} span="col-span-12 lg:col-span-6">
        <VolatilityPanel title="Commodities" klass="commodities" className="flex-1" />
      </GridCell>
      <GridCell index={3} span="col-span-12 lg:col-span-6">
        <VolatilityPanel title="Crypto" klass="crypto" className="flex-1" />
      </GridCell>
      <GridCell index={4} span="col-span-12">
        <VolatilityPanel
          title="Mega Caps"
          klass="companies"
          noun="NAMES"
          defaultKeys={MEGA_DEFAULTS}
          className="flex-1"
        />
      </GridCell>
    </div>
  )
}
