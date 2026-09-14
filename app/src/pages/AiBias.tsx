import { useMemo, useState } from 'react'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import EmptyState from '@/components/macro/primitives/EmptyState'
import DataTable, { type Column } from '@/components/macro/primitives/DataTable'
import Tag from '@/components/macro/primitives/Tag'
import { StatCell } from '@/components/macro/primitives/StatCard'
import { ActionButton } from '@/components/macro/primitives/Modal'

function signed(v: number): string {
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`
}

function stance(score: number): string {
  if (score >= 40) return 'Bullish'
  if (score <= -40) return 'Bearish'
  if (score >= 15) return 'Lean bull'
  if (score <= -15) return 'Lean bear'
  return 'Neutral'
}

function tone(v: number): 'up' | 'down' | 'neutral' {
  return v > 0 ? 'up' : v < 0 ? 'down' : 'neutral'
}

type BiasRow = {
  key: string
  label: string
  klass: string
  score: number
  confidence: number
  missing: string[]
  contributions: {
    id: string
    score: number | null
    weight: number
    sign: number
    evidence: string
  }[]
}

/**
 * Directional scorecard from trend, positioning, risk sentiment and the calendar.
 * Narration is optional and never blocks the board.
 */
export default function AiBias() {
  const [focus, setFocus] = useLocalState('macro:bias:asset', 'EURUSD')
  const [open, setOpen] = useState<string[]>(['EURUSD'])

  const query = trpc.bias.board.useQuery(undefined, { refetchInterval: pausedOnError(15 * 60_000) })
  const data = query.data
  const rows = useMemo(() => data?.rows ?? [], [data])

  const narrative = trpc.bias.narrative.useQuery(
    { asset: focus },
    { refetchInterval: pausedOnError(15 * 60_000) },
  )
  const claudeMut = trpc.bias.claudeNarrative.useMutation()
  const claudeForFocus = claudeMut.variables?.asset === focus

  const focusRow = rows.find((r) => r.key === focus) ?? rows[0]
  const options = useMemo(
    () =>
      rows.map((r) => ({
        value: r.key,
        label: r.key,
        group: r.klass,
      })),
    [rows],
  )

  const columns: Column<BiasRow>[] = [
    { key: 'asset', header: 'Asset', width: 'w-24', cell: (r) => r.key },
    { key: 'klass', header: 'Class', hideOnMobile: true, cell: (r) => r.klass },
    {
      key: 'score',
      header: 'Score',
      align: 'right',
      cell: (r) => <span className={cn('tnum', r.score > 0 ? 'text-up' : r.score < 0 ? 'text-down' : 'text-text-primary')}>{signed(r.score)}</span>,
    },
    {
      key: 'stance',
      header: 'Stance',
      cell: (r) => (
        <Tag tone={r.score > 15 ? 'up' : r.score < -15 ? 'down' : 'neutral'}>{stance(r.score)}</Tag>
      ),
    },
    {
      key: 'conf',
      header: 'Conf',
      align: 'right',
      cell: (r) => <span className="tnum text-text-secondary">{r.confidence}%</span>,
    },
    {
      key: 'missing',
      header: 'Missing',
      hideOnMobile: true,
      cell: (r) => (
        <span className="text-text-muted">{r.missing.length ? r.missing.join(', ') : '—'}</span>
      ),
    },
  ]

  const shared = {
    updatedAt: data?.updatedAt,
    stale: data?.stale,
    loading: query.isLoading,
    error: query.isError && !data,
    onRetry: () => query.refetch(),
  }

  const nar = narrative.data
  const claudeText = claudeForFocus ? claudeMut.data?.text : undefined
  const claudeError = claudeForFocus ? claudeMut.error : null
  const claudePending = claudeForFocus && claudeMut.isPending
  const shownText = claudeText ?? (nar?.available ? nar.text : null)
  const shownModel = claudeText ? claudeMut.data?.model : nar?.model
  const shownUpdatedAt = claudeForFocus && claudeMut.data ? claudeMut.data.updatedAt : nar?.updatedAt
  const shownStale = claudeForFocus && claudeMut.data ? claudeMut.data.stale : nar?.stale

  return (
    <div className="grid min-h-0 flex-1 grid-cols-12 gap-3 lg:h-full lg:grid-rows-1">
      <GridCell index={0} span="col-span-12 lg:col-span-8" minH="min-h-[480px]">
        <Panel
          title="Bias board"
          meta={
            <Select
              options={options.length > 0 ? options : [{ value: focus, label: focus }]}
              value={focusRow?.key ?? focus}
              onChange={(v) => {
                setFocus(v)
                setOpen((cur) => (cur.includes(v) ? cur : [...cur, v]))
              }}
              width={132}
              contentWidth={220}
              ghost
            />
          }
          {...shared}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bodyClassName="p-0"
          bare
        >
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.key}
            onRowClick={(r) => {
              setFocus(r.key)
              setOpen((cur) => (cur.includes(r.key) ? cur.filter((k) => k !== r.key) : [...cur, r.key]))
            }}
            expandedKeys={open}
            renderDetail={(r) => (
              <div className="grid grid-cols-1 gap-2 bg-bg-app p-2 sm:grid-cols-2 lg:grid-cols-5">
                {r.contributions.map((c) => (
                  <div key={c.id} className="bg-bg-panel-raised px-3 py-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-section-label uppercase text-text-secondary">{c.id}</span>
                      <span className={cn('tnum text-value-sm', c.score == null ? 'text-text-muted' : c.score > 0 ? 'text-up' : c.score < 0 ? 'text-down' : 'text-text-primary')}>
                        {c.score == null ? '—' : signed(c.score)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-mono-sm text-text-muted">w {c.weight.toFixed(2)}</div>
                    <p className="mt-1 text-label-sm leading-[16px] text-text-secondary">{c.evidence}</p>
                  </div>
                ))}
              </div>
            )}
            empty={<EmptyState message="No bias readings" />}
          />
        </Panel>
      </GridCell>

      <GridCell index={1} span="col-span-12 lg:col-span-4" minH="min-h-[480px]">
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <Panel title={focusRow ? `${focusRow.key} · ${stance(focusRow.score)}` : 'Focus'} {...shared} skeleton={<Skeleton className="h-24 w-full" />} className="shrink-0" bodyClassName="p-0" bare>
            {focusRow ? (
              <div className="grid grid-cols-2 gap-3 px-3 py-2">
                <StatCell className="px-0" label="Score" value={signed(focusRow.score)} tone={tone(focusRow.score)} />
                <StatCell className="px-0" label="Confidence" value={`${focusRow.confidence}%`} />
              </div>
            ) : (
              <EmptyState message="Select an asset" />
            )}
          </Panel>
          <Panel
            title="Narration"
            meta={
              <ActionButton
                variant="primary"
                disabled={claudePending}
                onClick={() => claudeMut.mutate({ asset: focus })}
              >
                {claudePending ? 'Claude…' : 'Claude'}
              </ActionButton>
            }
            updatedAt={shownUpdatedAt}
            stale={shownStale}
            loading={narrative.isLoading}
            skeleton={<Skeleton className="h-24 w-full" />}
            className="min-h-0 flex-1"
            bare
          >
            {shownText ? (
              <div className="rounded-lg bg-bg-input/40 p-3 text-body leading-[20px] text-text-primary">
                {shownText}
                {shownModel && <div className="mt-2 text-mono-sm text-text-muted">{shownModel}</div>}
              </div>
            ) : claudeError ? (
              <EmptyState message={claudeError.message} />
            ) : (
              <EmptyState message="No local model detected — start Ollama on :11434 or LM Studio on :1234, or click Claude" />
            )}
          </Panel>
        </div>
      </GridCell>
    </div>
  )
}
