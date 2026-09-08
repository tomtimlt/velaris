import GridCell from '@/components/macro/primitives/GridCell'
import VolatilityPanel from '@/components/macro/panels/VolatilityPanel'

/** Percentage-change comparison across the four asset classes. */
export default function AssetOverview() {
  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full lg:min-h-[720px] lg:grid-rows-2">
      <GridCell index={0} span="col-span-12 lg:col-span-6">
        <VolatilityPanel title="Equities" klass="equities" className="flex-1" />
      </GridCell>
      <GridCell index={1} span="col-span-12 lg:col-span-6">
        <VolatilityPanel title="Currencies" klass="forex" noun="PAIRS" className="flex-1" />
      </GridCell>
      <GridCell index={2} span="col-span-12 lg:col-span-6">
        <VolatilityPanel title="Commodities" klass="commodities" className="flex-1" />
      </GridCell>
      <GridCell index={3} span="col-span-12 lg:col-span-6">
        <VolatilityPanel title="Crypto" klass="crypto" className="flex-1" />
      </GridCell>
    </div>
  )
}
