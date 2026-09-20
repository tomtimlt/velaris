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
  forecastLow: string | null
  forecastHigh: string | null
  shock: number | null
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
  1: 'M0 9h8l2-1.2 2 2.4 2-2 1.5 1.2h10l1.5 1.2 2-2.2 2 1.6H44',
  2: 'M0 9h6l2 3 2.2-8 2.2 7 1.6-2.8h6l2 3.5 2.4-7 2.2 4.2H44',
  3: 'M0 9h5l1.6 4.5 2.2-12 2.2 10 2-7 1.6 4h4l1.6 5.5 2.2-14 2.2 11 2-6.5 1.6 3H44',
}
const SEISMO_COLOR: Record<number, string> = {
  1: 'rgb(var(--up))',
  2: 'rgb(var(--warn))',
  3: 'rgb(var(--down))',
}

/** Full hover-cycle length. Most of it is the draw so the QRS is readable. */
const ECG_MS: Record<number, number> = {
  1: 3800,
  2: 2400,
  3: 1400,
}

function ImpactMark({ impact }: { impact: Impact }) {
  const hostRef = useRef<HTMLSpanElement>(null)
  const pathRef = useRef<SVGPathElement>(null)
  const [hot, setHot] = useState(false)
  const level = impact === 'High' ? 3 : impact === 'Medium' ? 2 : 1
  const duration = ECG_MS[level]

  useEffect(() => {
    const row = hostRef.current?.closest('tr')
    if (!row) return
    const on = () => setHot(true)
    const off = () => setHot(false)
    row.addEventListener('mouseenter', on)
    row.addEventListener('mouseleave', off)
    return () => {
      row.removeEventListener('mouseenter', on)
      row.removeEventListener('mouseleave', off)
    }
  }, [])

  useEffect(() => {
    const path = pathRef.current
    if (!path || !hot || impact === 'Holiday') return
    const len = path.getTotalLength()
    path.style.strokeDasharray = `${len}`
    path.style.strokeDashoffset = `${len}`
    const anim = path.animate(
      [
        { strokeDashoffset: String(len) },
        { strokeDashoffset: '0', offset: 0.9 },
        { strokeDashoffset: '0' },
      ],
      { duration, iterations: Infinity, easing: 'linear' },
    )
    return () => {
      anim.cancel()
      path.style.strokeDasharray = ''
      path.style.strokeDashoffset = ''
    }
  }, [hot, impact, duration])

  if (impact === 'Holiday') {
    return <span className="text-mono-sm uppercase text-text-muted">Holiday</span>
  }
  const color = SEISMO_COLOR[level]
  return (
    <span
      ref={hostRef}
      data-ecg-hot={hot ? 'true' : 'false'}
      data-ecg-ms={String(duration)}
      className="flex items-center gap-1.5"
    >
      <svg
        width={44}
        height={18}
        viewBox="0 0 44 18"
        aria-hidden
        className="impact-ecg shrink-0 overflow-visible"
        style={{ color }}
      >
        <path
          ref={pathRef}
          d={SEISMO[level]}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.35}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="neon-line"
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
 * Scheduled macro releases with actual / forecast / previous, plus the
 * survey range when we can estimate it. A print inside that band is not a
 * shock even if it missed the point forecast.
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
  const todayKey = dayKey(zone, new Date(now).toISOString())

  const rows = useMemo(() => {
    const events = (query.data?.events ?? []) as EventRow[]
    const target =
      day === 'all'
        ? null
        : day === 'today'
          ? todayKey
          : (() => {
              const [y, m, d] = todayKey.split('-').map(Number)
              return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
            })()

    return events.filter(
      (e) =>
        impacts.includes(e.impact) &&
        (selectedCurrencies.length === 0 || selectedCurrencies.includes(e.country)) &&
        (target === null || dayKey(zone, e.date) === target),
    )
  }, [query.data, impacts, selectedCurrencies, day, zone, todayKey])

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
    if (!(el instanceof HTMLElement)) return
    const scroller = el.closest("[data-table-scroll]")
    if (!(scroller instanceof HTMLElement)) return
    scrolledTo.current = next.id
    const rowBox = el.getBoundingClientRect()
    const scrollerBox = scroller.getBoundingClientRect()
    scroller.scrollTop +=
      rowBox.top - scrollerBox.top - (scrollerBox.height - rowBox.height) / 2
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
        const dir = surpriseDir(r.shock)
        const inRangeMiss = r.shock === 0 && r.surprise != null && r.surprise !== 0
        return r.actual ? (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 tnum font-semibold',
              r.shock === 1 ? 'text-up' : r.shock === -1 ? 'text-down' : 'text-text-primary',
            )}
            title={
              inRangeMiss
                ? 'Missed the point forecast but inside the survey range'
                : dir === 'up'
                  ? 'Above the survey high'
                  : dir === 'down'
                    ? 'Below the survey low'
                    : dir === 'flat'
                      ? 'Inside the expected range'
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
      key: 'range',
      header: 'Range',
      align: 'right',
      width: 'w-32',
      hideOnMobile: true,
      cell: (r) =>
        r.forecastLow && r.forecastHigh ? (
          <span
            className="tnum text-text-secondary"
            title="Estimated survey range around consensus. Inside the band is not shocking."
          >
            {r.forecastLow}–{r.forecastHigh}
          </span>
        ) : (
          <span className="text-text-muted">—</span>
        ),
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
    <span className="flex flex-nowrap items-center gap-2">
      {query.data?.source === 'forexfactory' && (
        <Tag tone="warn" title="Fallback source — it publishes no released values">
          No actuals
        </Tag>
      )}
      <Select options={WEEKS} value={week} onChange={setWeek} width={116} ghost />
      <Select options={DAYS} value={day} onChange={setDay} width={116} ghost />
      <Select options={ZONES} value={zone} onChange={setZone} width={104} ghost />
      <MultiSelect
        options={IMPACTS.map((i) => ({ value: i, label: i }))}
        value={impacts}
        onChange={setImpacts}
        noun="IMPACT"
        width={116}
        ghost
      />
      {allCurrencies.length > 0 && (
        <MultiSelect
          options={allCurrencies.map((c) => ({ value: c, label: c }))}
          value={selectedCurrencies}
          onChange={setCurrencies}
          noun="CCY"
          width={116}
          ghost
        />
      )}
    </span>
  )

  return (
    <div className="grid h-full min-h-0 grid-cols-12 gap-3 overflow-hidden">
      <GridCell index={0} span="col-span-12" minH="min-h-0" className="h-full min-h-0">
        <Panel
          title="Economic Calendar"
          meta={meta}
          updatedAt={query.data?.updatedAt}
          stale={query.data?.stale}
          loading={query.isLoading}
          skeleton={<CalendarSkeleton />}
          error={query.isError && !query.data}
          onRetry={() => query.refetch()}
          className="h-full min-h-0 flex-1"
          bodyClassName="p-0"
          bare
        >
          {next && (
            <div className="flex h-8 shrink-0 items-center gap-2 overflow-hidden border-b border-border px-4">
              <span className="relative flex h-1.5 w-1.5 shrink-0">
                <span className="absolute inset-0 animate-pulse-dot rounded-full bg-warn" />
                <span className="relative block h-1.5 w-1.5 rounded-full bg-warn" />
              </span>
              <span className="text-section-label uppercase text-text-secondary">Next</span>
              <Tag tone={next.impact === 'High' ? 'down' : 'neutral'}>{next.country}</Tag>
              <span className="min-w-0 flex-1 truncate text-mono-sm text-text-primary">
                {next.title}
              </span>
              <motion.span
                animate={reduce ? undefined : { opacity: [1, 0.45, 1] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                className="tnum w-[11.5rem] shrink-0 text-right text-mono-sm font-semibold text-warn"
              >
                {countdown ?? '—'}
              </motion.span>
            </div>
          )}
          <div ref={tableRef} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DataTable
            className="overscroll-contain"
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
