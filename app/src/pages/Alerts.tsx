import { useState, type ReactNode } from 'react'
import { Bell, Trash2, Pause, Play } from 'lucide-react'
import { trpc } from '@/providers/trpc'
import { pausedOnError } from '@/components/macro/hooks'
import Panel from '@/components/macro/Panel'
import GridCell from '@/components/macro/primitives/GridCell'
import Select, { type SelectOption } from '@/components/macro/primitives/Select'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import NumberInput from '@/components/macro/primitives/NumberInput'
import DataTable, { type Column } from '@/components/macro/primitives/DataTable'
import EmptyState from '@/components/macro/primitives/EmptyState'
import Tag from '@/components/macro/primitives/Tag'

type Kind = 'price' | 'percent'
type Direction = 'above' | 'below'

const KINDS = [
  { value: 'price' as const, label: 'Price level' },
  { value: 'percent' as const, label: '% move' },
]

const KLASS_LABEL: Record<string, string> = {
  forex: 'Forex',
  equities: 'Equities',
  commodities: 'Commodities',
  crypto: 'Crypto',
}

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const fmtTime = (iso: string) => timeFmt.format(new Date(iso))

/** Prices span 1.0856 to 98,000, so significant digits beat fixed decimals. */
const fmtPrice = (n: number) =>
  n >= 1000 ? n.toLocaleString('en-GB', { maximumFractionDigits: 0 }) : n.toPrecision(6)

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-section-label uppercase text-text-secondary">{label}</span>
      {children}
    </label>
  )
}

/** Price and percent alerts: create, arm/disarm, and the fire history. */
export default function Alerts() {
  const utils = trpc.useUtils()
  const catalogue = trpc.seasonality.assets.useQuery()
  const alerts = trpc.alerts.list.useQuery(undefined, { refetchInterval: pausedOnError(30_000) })
  const history = trpc.alerts.triggers.useQuery(undefined, {
    refetchInterval: pausedOnError(30_000),
  })

  const [assetKey, setAssetKey] = useState('EURUSD')
  const [kind, setKind] = useState<Kind>('price')
  const [direction, setDirection] = useState<Direction>('above')
  const [threshold, setThreshold] = useState('')
  const [windowHours, setWindowHours] = useState('24')
  const [repeat, setRepeat] = useState(false)

  const refresh = () => {
    void utils.alerts.list.invalidate()
    void utils.alerts.triggers.invalidate()
  }

  const create = trpc.alerts.create.useMutation({
    onSuccess: () => {
      setThreshold('')
      refresh()
    },
  })
  const setActive = trpc.alerts.setActive.useMutation({ onSuccess: refresh })
  const remove = trpc.alerts.remove.useMutation({ onSuccess: refresh })
  const markRead = trpc.alerts.markRead.useMutation({ onSuccess: refresh })

  const options: SelectOption[] = (catalogue.data?.assets ?? []).map((a) => ({
    value: a.key,
    label: a.label,
    group: KLASS_LABEL[a.klass] ?? a.klass,
  }))

  const level = Number(threshold)
  const canSubmit = threshold.trim() !== '' && Number.isFinite(level) && level > 0

  const submit = () => {
    if (!canSubmit) return
    create.mutate({
      assetKey,
      kind,
      direction,
      threshold: level,
      windowHours: Math.min(120, Math.max(1, Number(windowHours) || 24)),
      note: '',
      repeat,
    })
  }

  type Row = NonNullable<typeof alerts.data>[number]

  const columns: Column<Row>[] = [
    {
      key: 'asset',
      header: 'Instrument',
      cell: (r) => <span className="text-body-strong text-text-primary">{r.assetLabel}</span>,
    },
    {
      key: 'condition',
      header: 'Condition',
      cell: (r) => (
        <span className="text-body text-text-secondary">
          {r.kind === 'price'
            ? `crosses ${r.direction} ${r.threshold}`
            : `${r.direction === 'above' ? '+' : '-'}${r.threshold}% in ${r.windowHours}h`}
        </span>
      ),
    },
    {
      key: 'last',
      header: 'Last',
      align: 'right',
      hideOnMobile: true,
      cell: (r) => (
        <span className="tnum text-body text-text-secondary">
          {r.lastPrice == null ? '—' : fmtPrice(r.lastPrice)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: 'w-24',
      cell: (r) =>
        r.active ? (
          <Tag tone={r.lastPrice == null ? 'neutral' : 'up'}>
            {r.lastPrice == null ? 'Arming' : 'Armed'}
          </Tag>
        ) : (
          <Tag tone="neutral">{r.lastTriggeredAt ? 'Fired' : 'Paused'}</Tag>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: 'w-16',
      cell: (r) => (
        <span className="flex items-center justify-end gap-1">
          <button
            type="button"
            aria-label={r.active ? 'Pause alert' : 'Re-arm alert'}
            onClick={() => setActive.mutate({ id: r.id, active: !r.active })}
            className="flex h-6 w-6 items-center justify-center text-text-secondary transition-colors duration-100 hover:bg-bg-input hover:text-text-primary"
          >
            {r.active ? <Pause size={13} strokeWidth={1.5} /> : <Play size={13} strokeWidth={1.5} />}
          </button>
          <button
            type="button"
            aria-label="Delete alert"
            onClick={() => remove.mutate({ id: r.id })}
            className="flex h-6 w-6 items-center justify-center text-text-secondary transition-colors duration-100 hover:bg-bg-input hover:text-down"
          >
            <Trash2 size={13} strokeWidth={1.5} />
          </button>
        </span>
      ),
    },
  ]

  type Fire = NonNullable<typeof history.data>['triggers'][number]

  const fireColumns: Column<Fire>[] = [
    {
      key: 'when',
      header: 'Fired',
      width: 'w-32',
      cell: (t) => <span className="tnum text-body text-text-secondary">{fmtTime(t.firedAt)}</span>,
    },
    {
      key: 'what',
      header: 'Condition',
      cell: (t) => (
        <span className="flex items-center gap-2">
          {!t.read && <span className="block h-1.5 w-1.5 shrink-0 bg-accent" />}
          <span className="text-body text-text-primary">{t.label}</span>
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      cell: (t) => <span className="tnum text-body text-text-secondary">{fmtPrice(t.price)}</span>,
    },
  ]

  const unread = history.data?.unread ?? 0

  return (
    <div className="grid grid-cols-12 gap-3">
      <GridCell index={0} span="col-span-12 lg:col-span-4" minH="min-h-[380px]">
        <Panel title="New Alert" className="flex-1" bare>
          <div className="flex flex-col gap-3">
            <Field label="Instrument">
              <Select
                options={options.length > 0 ? options : [{ value: assetKey, label: assetKey }]}
                value={assetKey}
                onChange={setAssetKey}
              />
            </Field>

            <Field label="Type">
              <SegmentedControl<Kind> options={KINDS} value={kind} onChange={setKind} />
            </Field>

            <Field label="Direction">
              <SegmentedControl<Direction>
                options={[
                  { value: 'above', label: kind === 'price' ? 'Crosses above' : 'Rises by' },
                  { value: 'below', label: kind === 'price' ? 'Crosses below' : 'Falls by' },
                ]}
                value={direction}
                onChange={setDirection}
              />
            </Field>

            <Field label={kind === 'price' ? 'Level' : 'Move'}>
              <NumberInput
                value={threshold}
                onChange={setThreshold}
                placeholder={kind === 'price' ? '1.0850' : '2'}
                suffix={kind === 'percent' ? '%' : undefined}
              />
            </Field>

            {kind === 'percent' && (
              <Field label="Window">
                <NumberInput
                  value={windowHours}
                  onChange={setWindowHours}
                  step="1"
                  suffix="hours"
                />
              </Field>
            )}

            <label className="flex cursor-pointer items-center gap-2 py-1">
              <input
                type="checkbox"
                checked={repeat}
                onChange={(e) => setRepeat(e.target.checked)}
                className="h-3.5 w-3.5 shrink-0 accent-accent"
              />
              <span className="text-body text-text-secondary">Keep armed after firing</span>
            </label>

            <button
              type="button"
              disabled={!canSubmit || create.isPending}
              onClick={submit}
              className="flex h-9 items-center justify-center gap-2 rounded-lg bg-accent text-label-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-bg-input disabled:text-text-muted disabled:hover:bg-bg-input"
            >
              <Bell size={13} strokeWidth={1.5} />
              {create.isPending ? 'Creating' : 'Create alert'}
            </button>

            <p className="text-label-sm leading-[16px] text-text-muted">
              Checked server-side every minute, so an alert still fires with the
              terminal closed. A level alert waits for a genuine crossing: set
              above a price the market has already cleared, it stays quiet until
              the level is approached again from below.
            </p>
          </div>
        </Panel>
      </GridCell>

      <GridCell index={1} span="col-span-12 lg:col-span-8" minH="min-h-[380px]">
        <Panel
          title="Active Alerts"
          className="flex-1"
          bodyClassName="p-0"
          bare
          loading={alerts.isLoading}
          meta={
            <span className="text-mono-sm uppercase text-text-secondary">
              {alerts.data?.length ?? 0} total
            </span>
          }
        >
          <DataTable
            columns={columns}
            rows={alerts.data ?? []}
            rowKey={(r) => r.id}
            empty={<EmptyState message="No alerts yet" />}
          />
        </Panel>
      </GridCell>

      <GridCell index={2} span="col-span-12" minH="min-h-[280px]">
        <Panel
          title="Triggered"
          className="flex-1"
          bodyClassName="p-0"
          bare
          loading={history.isLoading}
          meta={
            unread > 0 ? (
              <button
                type="button"
                onClick={() => markRead.mutate({})}
                className="text-mono-sm uppercase text-accent transition-colors duration-100 hover:text-text-primary"
              >
                Mark {unread} read
              </button>
            ) : undefined
          }
        >
          <DataTable
            columns={fireColumns}
            rows={history.data?.triggers ?? []}
            rowKey={(t) => t.id}
            empty={<EmptyState message="Nothing has fired yet" />}
          />
        </Panel>
      </GridCell>
    </div>
  )
}
