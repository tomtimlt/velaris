import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { formatCountdown, pausedOnError, useLocalState, useTicker } from '@/components/macro/hooks'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import DataTable, { type Column } from '@/components/macro/primitives/DataTable'
import Select from '@/components/macro/primitives/Select'
import MultiSelect from '@/components/macro/primitives/MultiSelect'
import Tag from '@/components/macro/primitives/Tag'
import EmptyState from '@/components/macro/primitives/EmptyState'
import GridCell from '@/components/macro/primitives/GridCell'
import RegionFlag from '@/components/macro/primitives/RegionFlag'
import ArrowMark, { type ArrowDir } from '@/components/macro/primitives/ArrowMark'
import { EASE } from '@/components/macro/utils'
import { ChevronDown, ChevronRight } from 'lucide-react'

type Week = 'lastweek' | 'thisweek' | 'nextweek'
type Impact = 'High' | 'Medium' | 'Low' | 'Holiday'

type EventRow = {
  id: string
  title: string
  country: string
  date: string
  impact: Impact
  actual: string | null
  forecast: string | null
  previous: string | null
  period: string | null
  surprise: number | null
  comment: string | null
  source: string | null
  sourceUrl: string | null
}

const WEEKS: { value: Week; label: string }[] = [
  { value: 'lastweek', label: 'Last week' },
  { value: 'thisweek', label: 'This week' },
  { value: 'nextweek', label: 'Next week' },
]

const IMPACTS: Impact[] = ['High', 'Medium', 'Low']

type Day = 'all' | 'today' | 'tomorrow'

const DAYS: { value: Day; label: string }[] = [
  { value: 'all', label: 'Whole week' },
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
]

/**
 * Impact as a seismograph trace: the market "shock" recorded on paper.
 * High = violent double burst, Medium = tremor, Low = barely a ripple.
 */
const SEISMO: Record<number, string> = {
  1: 'M0 8h7l1.5-1.5 1.5 2.5 1.5-2 1 1h8l1 1 1.5-1.8 1.5 1.3H36',
  2: 'M0 8h5l2 3.5 2-8 2 6.5 1.5-2.5h5l2 4 2.5-6 2 3H36',
  3: 'M0 8h4l1.5 5 2-10.5 2 8.5 2-6 1.5 3.5h3.5l1.5 6 2-12 2 9.5 2-5.5 1.5 2.5H36',
}
const SEISMO_COLOR: Record<number, string> = {
  1: 'rgb(var(--text-disabled))',
  2: 'rgb(var(--warn))',
  3: 'rgb(var(--down))',
}

function ImpactMark({ impact }: { impact: Impact }) {
  const reduce = useReducedMotion()
  if (impact === 'Holiday') {
    return <span className="text-mono-sm uppercase text-text-muted">Holiday</span>
  }
  const level = impact === 'High' ? 3 : impact === 'Medium' ? 2 : 1
  const color = SEISMO_COLOR[level]
  return (
    <span className="flex items-center gap-1.5">
      <svg width={36} height={16} viewBox="0 0 36 16" aria-hidden className="shrink-0 overflow-visible">
        <motion.path
          d={SEISMO[level]}
          fill="none"
          strokeWidth={1.2}
          strokeLinejoin="round"
          className="neon-line"
          style={{ stroke: color, color }}
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, ease: EASE }}
        />
      </svg>
      <span className="text-mono-sm uppercase" style={{ color }}>
        {impact}
      </span>
      <span className="sr-only">{impact} impact</span>
    </span>
  )
}

/** Beat / miss / in-line marker for a printed actual. */
function surpriseDir(surprise: number | null): ArrowDir | null {
  if (surprise == null) return null
  if (surprise > 0) return 'up'
  if (surprise < 0) return 'down'
  return 'flat'
}

/**
 * Release times are meaningless without a stated zone, and desks rarely work
 * in the browser's. The choice is explicit and persisted.
 */
type Zone = 'local' | 'UTC' | 'America/New_York' | 'Europe/London' | 'Asia/Tokyo'

const ZONES: { value: Zone; label: string }[] = [
  { value: 'local', label: 'Local' },
  { value: 'UTC', label: 'UTC' },
  { value: 'America/New_York', label: 'New York' },
  { value: 'Europe/London', label: 'London' },
  { value: 'Asia/Tokyo', label: 'Tokyo' },
]

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone

function zoneOf(zone: Zone): string {
  return zone === 'local' ? localZone : zone
}

const timeFormatters = new Map<string, Intl.DateTimeFormat>()

function timeFmt(zone: Zone): Intl.DateTimeFormat {
  const tz = zoneOf(zone)
  let f = timeFormatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    timeFormatters.set(tz, f)
  }
  return f
}

const dayHeaderFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'short',
})

/**
 * Renders a group key ("2026-08-16") that is already a calendar day in the
 * selected zone. It is read as plain date parts — converting it through a
 * timezone again would shift it by a day.
 */
function formatDayKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return dayHeaderFmt.format(new Date(Date.UTC(y, m - 1, d)))
}

const dayKeyFormatters = new Map<string, Intl.DateTimeFormat>()

/**
 * Calendar day *in the selected zone*, as YYYY-MM-DD.
 *
 * Grouping on the UTC date would file a 01:00 UTC release under the next day
 * for a New York desk, splitting a session across two headers.
 */
function dayKey(zone: Zone, iso: string): string {
  const tz = zoneOf(zone)
  let f = dayKeyFormatters.get(tz)
  if (!f) {
    // en-CA renders ISO-ordered dates.
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    dayKeyFormatters.set(tz, f)
  }
  return f.format(new Date(iso))
}

/** Current offset caption for the column header, e.g. "GMT+2". */
function offsetLabel(zone: Zone): string {
  const tz = zoneOf(zone)
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'shortOffset' })
    .formatToParts(new Date())
    .find((p) => p.type === 'timeZoneName')
  return parts?.value ?? tz
}

function CalendarSkeleton() {
  return (
    <div className="flex flex-col gap-1.5">
      {Array.from({ length: 14 }).map((_, i) => (
        <Skeleton key={i} className="h-7 w-full" />
      ))}
    </div>
  )
}

/**
 * Scheduled macro releases with actual / forecast / previous.
 *
 * Analyst high-low ranges are not published by any key-less source, so the
 * beat/miss marker on the actual carries that information instead.
 */
export default function EconomicCalendar() {
  const [week, setWeek] = useLocalState<Week>('macro:calendar:week', 'thisweek')
  const [impacts, setImpacts] = useLocalState<Impact[]>('macro:calendar:impacts', IMPACTS)
  const [currencies, setCurrencies] = useLocalState<string[] | null>('macro:calendar:ccy', null)
  const [zone, setZone] = useLocalState<Zone>('macro:calendar:zone', 'local')
  const [day, setDay] = useLocalState<Day>('macro:calendar:day', 'all')
  const [expanded, setExpanded] = useState<string[]>([])
  const reduce = useReducedMotion()
  const now = useTicker()
  const tableRef = useRef<HTMLDivElement>(null)
  const scrolledTo = useRef<string | null>(null)

  const query = trpc.calendar.events.useQuery({ week }, { refetchInterval: pausedOnError(15 * 60_000) })

  const allCurrencies = query.data?.currencies ?? []
  const selectedCurrencies = currencies ?? allCurrencies

  const rows = useMemo(() => {
    const events = (query.data?.events ?? []) as EventRow[]
    /**
     * The day filter compares against the *displayed* date rather than the
     * UTC one: at 00:30 in Paris it is still yesterday in UTC, and "today"
     * has to mean the day the reader is looking at. Filtering here also
     * reuses the already-cached week instead of asking two rate-limited
     * feeds for a single day.
     */
    // Reads the ticking clock rather than Date.now(), so the selection rolls
    // over at midnight on its own instead of holding yesterday until reload.
    const target =
      day === 'all'
        ? null
        : dayKey(zone, new Date(now + (day === 'tomorrow' ? 86400_000 : 0)).toISOString())

    return events.filter(
      (e) =>
        impacts.includes(e.impact) &&
        (selectedCurrencies.length === 0 || selectedCurrencies.includes(e.country)) &&
        (target === null || dayKey(zone, e.date) === target),
    )
  }, [query.data, impacts, selectedCurrencies, day, zone, now])

  /**
   * The next release is the row that matters most on a live desk, so it is
   * marked, counted down in the header and scrolled to when the page opens.
   */
  const next = useMemo(
    () => rows.find((r) => Date.parse(r.date) > now),
    [rows, now],
  )

  useEffect(() => {
    if (!next || scrolledTo.current === next.id) return
    const el = tableRef.current?.querySelector(`[data-rowkey="${CSS.escape(next.id)}"]`)
    if (!el) return
    scrolledTo.current = next.id
    el.scrollIntoView({ block: 'center' })
  }, [next])

  const toggle = (id: string) =>
    setExpanded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const columns: Column<EventRow>[] = [
    {
      // Only rows the source describes are expandable, so the affordance is
      // absent rather than dead on the ones it does not.
      key: 'expand',
      header: '',
      width: 'w-6',
      cell: (r) =>
        r.comment || r.source ? (
          <span className="flex text-text-muted">
            {expanded.includes(r.id) ? (
              <ChevronDown size={13} strokeWidth={1.5} />
            ) : (
              <ChevronRight size={13} strokeWidth={1.5} />
            )}
          </span>
        ) : null,
    },
    {
      key: 'time',
      header: `Time ${offsetLabel(zone)}`,
      width: 'w-20',
      cell: (r) => (
        <span className="tnum text-text-secondary">{timeFmt(zone).format(new Date(r.date))}</span>
      ),
    },
    {
      key: 'ccy',
      header: 'Ccy',
      width: 'w-24',
      cell: (r) => (
        <span className="flex items-center gap-1.5">
          <RegionFlag code={r.country} className="h-[13px] w-[17px]" />
          <Tag>{r.country}</Tag>
        </span>
      ),
    },
    {
      key: 'impact',
      header: 'Impact',
      width: 'w-28',
      cell: (r) => <ImpactMark impact={r.impact} />,
    },
    {
      key: 'event',
      header: 'Event',
      cell: (r) => (
        <span className="text-text-primary">
          {r.title}
          {r.period && <span className="ml-2 text-mono-sm text-text-muted">{r.period}</span>}
        </span>
      ),
    },
    {
      key: 'actual',
      header: 'Actual',
      align: 'right',
      width: 'w-28',
      cell: (r) => {
        const dir = surpriseDir(r.surprise)
        return r.actual ? (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 tnum font-semibold',
              r.surprise === 1 ? 'text-up' : r.surprise === -1 ? 'text-down' : 'text-text-primary',
            )}
            title={
              dir === 'up'
                ? 'Beat forecast'
                : dir === 'down'
                  ? 'Missed forecast'
                  : dir === 'flat'
                    ? 'In line with forecast'
                    : undefined
            }
          >
            {dir && <ArrowMark dir={dir} size={11} />}
            {r.actual}
          </span>
        ) : (
          <span className="text-text-muted">—</span>
        )
      },
    },
    {
      key: 'forecast',
      header: 'Forecast',
      align: 'right',
      width: 'w-24',
      hideOnMobile: true,
      cell: (r) => <span className="tnum text-text-secondary">{r.forecast ?? '—'}</span>,
    },
    {
      key: 'previous',
      header: 'Previous',
      align: 'right',
      width: 'w-24',
      hideOnMobile: true,
      cell: (r) => <span className="tnum text-text-secondary">{r.previous ?? '—'}</span>,
    },
  ]

  const countdown = next ? formatCountdown(Date.parse(next.date), now) : null

  const meta = (
    <span className="flex items-center gap-2">
      {countdown && (
        <span className="hidden items-center gap-1.5 lg:flex">
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="absolute inset-0 animate-pulse-dot rounded-full bg-warn" />
            <span className="relative block h-1.5 w-1.5 rounded-full bg-warn" />
          </span>
          <span className="text-section-label uppercase text-text-secondary">Next</span>
          <Tag tone={next?.impact === 'High' ? 'down' : 'neutral'}>{next?.country}</Tag>
          <span className="max-w-[180px] truncate text-mono-sm text-text-primary">
            {next?.title}
          </span>
          <motion.span
            animate={reduce ? undefined : { opacity: [1, 0.45, 1] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            className="tnum text-mono-sm font-semibold text-warn"
          >
            {countdown}
          </motion.span>
        </span>
      )}
      {query.data?.source === 'forexfactory' && (
        <Tag tone="warn" title="Fallback source — it publishes no released values">
          No actuals
        </Tag>
      )}
      <Select options={WEEKS} value={week} onChange={setWeek} width={116} />
      <Select options={DAYS} value={day} onChange={setDay} width={116} />
      <Select options={ZONES} value={zone} onChange={setZone} width={104} />
      <MultiSelect
        options={IMPACTS.map((i) => ({ value: i, label: i }))}
        value={impacts}
        onChange={setImpacts}
        noun="IMPACT"
        width={116}
      />
      {allCurrencies.length > 0 && (
        <MultiSelect
          options={allCurrencies.map((c) => ({ value: c, label: c }))}
          value={selectedCurrencies}
          onChange={setCurrencies}
          noun="CCY"
          width={116}
        />
      )}
    </span>
  )

  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full">
      <GridCell index={0} span="col-span-12" minH="min-h-[560px]">
        <Panel
          title="Economic Calendar"
          meta={meta}
          updatedAt={query.data?.updatedAt}
          stale={query.data?.stale}
          loading={query.isLoading}
          skeleton={<CalendarSkeleton />}
          error={query.isError && !query.data}
          onRetry={() => query.refetch()}
          className="flex-1"
          bodyClassName="p-0"
        >
          <div ref={tableRef} className="flex min-h-0 flex-1 flex-col">
            <DataTable
            renderDetail={(r) =>
              r.comment || r.source ? (
                <div className="flex flex-col gap-2 px-4 py-3">
                  {r.comment && (
                    <p className="max-w-3xl whitespace-normal text-body leading-[18px] text-text-secondary">
                      {r.comment}
                    </p>
                  )}
                  {r.source && (
                    <span className="text-label-sm text-text-muted">Source: {r.source}</span>
                  )}
                </div>
              ) : null
            }
            expandedKeys={expanded}
            onRowClick={(r) => toggle(r.id)}
              columns={columns}
              rows={rows}
              rowKey={(r) => r.id}
              groupBy={(r) => dayKey(zone, r.date)}
              renderGroupHeader={formatDayKey}
              rowClassName={(r) =>
                r.id === next?.id
                  ? 'bg-accent-dim'
                  : Date.parse(r.date) < now
                    ? undefined
                    : 'text-text-secondary'
              }
              empty={<EmptyState message="No events match the current filters." />}
            />
          </div>
        </Panel>
      </GridCell>
    </div>
  )
}
