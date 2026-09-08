import { motion } from 'framer-motion'
import MacroDrivers from '@/components/macro/MacroDrivers'
import MacroScenarios from '@/components/macro/MacroScenarios'
import RiskSentiment from '@/components/macro/RiskSentiment'
import CurrencyStrength from '@/components/macro/CurrencyStrength'

/**
 * Macro Overview (`/`) — macro-overview.md §1.
 * 2×2 grid on desktop (Drivers / Scenarios top, Risk Sentiment / Currency
 * Strength bottom, ~52/48 split), single column stack on smaller screens.
 * Panels fade in with 4px rise, staggered 60ms (design.md §6).
 */
export default function MacroOverview() {
  const entrance = (i: number) => ({
    initial: { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.25, delay: i * 0.06, ease: 'easeOut' as const },
  })

  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full lg:min-h-[808px] lg:grid-rows-[minmax(460px,52fr)_minmax(340px,48fr)]">
      <motion.div
        {...entrance(0)}
        className="col-span-12 flex min-h-[300px] min-w-0 flex-col lg:col-span-6 lg:min-h-0"
      >
        <MacroDrivers className="flex-1" />
      </motion.div>

      <motion.div
        {...entrance(1)}
        className="col-span-12 flex min-h-[300px] min-w-0 flex-col lg:col-span-6 lg:min-h-0"
      >
        <MacroScenarios className="flex-1" />
      </motion.div>

      <motion.div
        {...entrance(2)}
        className="col-span-12 flex min-h-[340px] min-w-0 flex-col lg:col-span-5 lg:min-h-0"
      >
        <RiskSentiment className="flex-1" />
      </motion.div>

      <motion.div
        {...entrance(3)}
        className="col-span-12 flex min-h-[340px] min-w-0 flex-col lg:col-span-7 lg:min-h-0"
      >
        <CurrencyStrength className="flex-1" />
      </motion.div>
    </div>
  )
}
