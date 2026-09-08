import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Modal, { ActionButton } from '@/components/macro/primitives/Modal'
import SearchInput from '@/components/macro/primitives/SearchInput'
import Select from '@/components/macro/primitives/Select'
import { DivergingBar } from '@/components/macro/primitives/Bars'
import { pausedOnError, useDebounced, useLocalState } from '@/components/macro/hooks'

type Range = '30D' | '90D' | '1Y'

const RANGES: { value: Range; label: string }[] = [
  { value: '30D', label: '30D' },
  { value: '90D', label: '90D' },
  { value: '1Y', label: '1Y' },
]

const CLASS_LABEL: Record<string, string> = {
  forex: 'Forex',
  equities: 'Equities',
  commodities: 'Commodities',
  crypto: 'Crypto',
}

/** Strength wording for a correlation coefficient in percent. */
function strengthOf(v: number): string {
  const a = Math.abs(v)
  if (a >= 60) return 'Strong'
  if (a >= 30) return 'Moderate'
  return 'Weak'
}

function CorrelationSkeleton() {
  return (
    <div className="flex flex-col gap-1.5">
      {Array.from({ length: 16 }).map((_, i) => (
        <Skeleton key={i} className="h-6 w-full" />
      ))}
    </div>
  )
}

/** Ranked correlation of every instrument against a chosen base. */
export default function AssetCorrelation() {
  const [base, setBase] = useLocalState('macro:correlation:base', 'SILVER')
  const [range, setRange] = useLocalState<Range>('macro:correlation:range', '90D')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search, 150)

  const catalogue = trpc.correlation.assets.useQuery()
  const query = trpc.correlation.matrix.useQuery(
    { base, range },
    { refetchInterval: pausedOnError(30 * 60_000) },
  )

  const groups = useMemo(() => {
    const assets = catalogue.data?.assets ?? []
    const q = debounced.trim().toLowerCase()
    const filtered = assets.filter((a) => !q || a.label.toLowerCase().includes(q) || a.key.toLowerCase().includes(q))
    const out = new Map<string, typeof filtered>()
    for (const a of filtered) {
      const g = CLASS_LABEL[a.klass] ?? a.klass
      out.set(g, [...(out.get(g) ?? []), a])
    }
    return [...out.entries()]
  }, [catalogue.data, debounced])

  const rows = query.data?.rows ?? []

  const meta = (
    <span className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        className="flex h-6 items-center border border-border-strong bg-bg-input px-2 text-mono-sm text-text-primary transition-colors duration-100 hover:border-text-secondary hover:bg-bg-panel-raised"
      >
        {query.data?.baseLabel ?? base}
      </button>
      <Select options={RANGES} value={range} onChange={setRange} width={76} />
    </span>
  )

  return (
    <>
      <div className="grid grid-cols-12 gap-3 lg:h-full">
        <GridCell index={0} span="col-span-12" minH="min-h-[560px]">
          <Panel
            title="Asset Correlation"
            meta={meta}
            updatedAt={query.data?.updatedAt}
            stale={query.data?.stale}
            loading={query.isLoading}
            skeleton={<CorrelationSkeleton />}
            error={query.isError && !query.data}
            onRetry={() => query.refetch()}
            className="flex-1"
            bodyClassName="p-0"
          >
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
              {rows.map((row, i) => (
                <motion.div
                  key={row.key}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(i * 0.012, 0.3), ease: 'easeOut' }}
                  className="flex items-center gap-3 border-b border-border/60 py-1.5 last:border-b-0"
                >
                  <span className="w-24 shrink-0 truncate text-label-sm text-text-primary">
                    {row.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <DivergingBar value={row.correlation} delay={Math.min(i * 0.01, 0.25)} />
                  </div>
                  <span className="hidden w-20 shrink-0 text-right text-mono-sm text-text-secondary sm:block">
                    {strengthOf(row.correlation)}
                  </span>
                  <span
                    className={cn(
                      'tnum w-12 shrink-0 text-right text-value-sm',
                      row.correlation >= 0 ? 'text-up' : 'text-down',
                    )}
                  >
                    {row.correlation > 0 ? '+' : ''}
                    {row.correlation}
                  </span>
                </motion.div>
              ))}
            </div>
            {query.data && (
              <div className="shrink-0 border-t border-border px-4 py-2 text-mono-sm text-text-secondary">
                Pearson correlation of daily returns over {query.data.windowDays} days versus{' '}
                {query.data.baseLabel}
              </div>
            )}
          </Panel>
        </GridCell>
      </div>

      <Modal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title="Select base asset"
        footer={<ActionButton onClick={() => setPickerOpen(false)}>Close</ActionButton>}
      >
        <SearchInput value={search} onChange={setSearch} placeholder="Search asset" autoFocus />
        <div className="mt-4 flex flex-col gap-4">
          {groups.map(([group, items]) => (
            <div key={group}>
              <div className="mb-2 text-section-label uppercase text-text-secondary">{group}</div>
              <div className="flex flex-wrap gap-1.5">
                {items.map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => {
                      setBase(a.key)
                      setPickerOpen(false)
                    }}
                    className={cn(
                      'flex h-7 items-center rounded-md px-2 text-label-sm transition-colors duration-150',
                      a.key === base
                        ? 'bg-accent-solid text-white'
                        : 'bg-bg-input text-text-secondary hover:bg-border-strong hover:text-text-primary',
                    )}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </>
  )
}
