import { motion } from 'framer-motion'
import Panel from '@/components/macro/Panel'
import VideoEmbed from '@/components/macro/primitives/VideoEmbed'
import RadioBar from '@/components/macro/primitives/RadioBar'
import SquawkPanel from '@/components/macro/panels/SquawkPanel'
import { entrance } from '@/components/macro/utils'

const STREAMS = {
  bloomberg: 'QB5BNdBFujE',
  yahoo: 'KQp-e_XQnDE',
}

export default function MarketLive() {
  return (
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-[720px]">
      <div className="grid shrink-0 grid-cols-1 gap-3 lg:grid-cols-2">
        <motion.div {...entrance(0)} className="flex min-h-[240px] flex-col">
          <Panel title="Bloomberg" className="flex-1" bodyClassName="p-0">
            <VideoEmbed videoId={STREAMS.bloomberg} title="Bloomberg TV" />
          </Panel>
        </motion.div>
        <motion.div {...entrance(1)} className="flex min-h-[240px] flex-col">
          <Panel title="Yahoo Finance" className="flex-1" bodyClassName="p-0">
            <VideoEmbed videoId={STREAMS.yahoo} title="Yahoo Finance" />
          </Panel>
        </motion.div>
      </div>

      <motion.div {...entrance(2)} className="flex min-h-[460px] flex-1 flex-col">
        <div className="ui-card flex min-h-0 flex-1 flex-col">
          <SquawkPanel className="min-h-0 flex-1" bare />
          <RadioBar className="border-t border-border" />
        </div>
      </motion.div>
    </div>
  )
}
