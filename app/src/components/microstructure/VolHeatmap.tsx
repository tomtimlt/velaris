import { memo, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import EmptyState from '@/components/macro/primitives/EmptyState'
import {
  HORIZONS,
  VOL_BANDS,
  bandTextColor,
  cellBackground,
  classColor,
  classLabel,
  type HorizonKey,
  type VolBand,
  type VolRow,
} from './shared'

type SortDir = 'asc' | 'desc'

interface VolHeatmapProps {
  rows: VolRow[]
  hoverKey: string | null
  onHover: (key: string | null) => void
  onOpen: (key: string) => void
}

function cellOf(row: VolRow, h: HorizonKey) {
  return row.cells[h]
}

function VolHeatmap({ rows, hoverKey, onHover, onOpen }: VolHeatmapProps) {
  const [sortH, setSortH] = useState<HorizonKey>('5d')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [hoverCell, setHoverCell] = useState<string | null>(null)

  const sorted = useMemo(() => {
    const copy = rows.slice()
    copy.sort((a, b) => {
      const ca = cellOf(a, sortH)
      const cb = cellOf(b, sortH)
      const va = ca ? ca.pct : -1
      const vb = cb ? cb.pct : -1
      return sortDir === 'desc' ? vb - va : va - vb
    })
    return copy
  }, [rows, sortH, sortDir])

  const distribution = useMemo(() => {
    const counts: Record<VolBand, number> = {
      compressed: 0,
      low: 0,
      normal: 0,
      elevated: 0,
      stretched: 0,
    }
    let total = 0
    for (const row of rows) {
      for (const h of HORIZONS) {
        const cell = cellOf(row, h)
        if (!cell) continue
        counts[cell.band] += 1
        total += 1
      }
    }
    return { counts, total }
  }, [rows])

  const handleSort = (h: HorizonKey) => {
    if (h === sortH) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortH(h)
      setSortDir('desc')
    }
  }

  if (rows.length === 0) {
    return <EmptyState message="No assets in this class." />
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-mono-sm">
          <thead className="sticky top-0 z-20 bg-bg-panel">
            <tr>
              <th className="sticky left-0 z-30 bg-bg-panel px-3 py-2 text-left text-section-label text-text-secondary">
                Asset
              </th>
              {HORIZONS.map((h) => (
                <th key={h} className="px-2 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort(h)}
                    className={cn(
                      'text-section-label uppercase transition-colors duration-100 hover:text-text-primary',
                      sortH === h ? 'text-accent' : 'text-text-secondary',
                    )}
                  >
                    {h}
                    {sortH === h && (
                      <span className="ml-1">{sortDir === 'desc' ? '▼' : '▲'}</span>
                    )}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row, i) => (
              <motion.tr
                key={row.key}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.15, delay: Math.min(i * 0.008, 0.3) }}
                onMouseEnter={() => onHover(row.key)}
                onMouseLeave={() => {
                  onHover(null)
                  setHoverCell(null)
                }}
                onClick={() => onOpen(row.key)}
                className={cn(
                  'cursor-pointer transition-colors duration-100',
                  hoverKey === row.key ? 'bg-bg-panel-raised' : 'hover:bg-bg-panel-raised/60',
                )}
              >
                <td className="sticky left-0 z-10 whitespace-nowrap bg-bg-panel px-3 py-1.5">
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-block h-2 w-2 shrink-0"
                      style={{ background: classColor(row.klass) }}
                    />
                    <span className="text-label-sm text-text-primary">{row.key}</span>
                    <span className="text-mono-sm text-text-disabled">{classLabel(row.klass)}</span>
                  </span>
                </td>
                {HORIZONS.map((h) => {
                  const cell = cellOf(row, h)
                  if (!cell) {
                    return (
                      <td key={h} className="px-2 py-1.5 text-right text-text-disabled">
                        —
                      </td>
                    )
                  }
                  return (
                    <td
                      key={h}
                      className={cn(
                        'px-2 py-1.5 text-right',
                        hoverCell === `${row.key}:${h}` && 'ring-1 ring-inset ring-accent',
                      )}
                      style={{ background: cellBackground(cell.pct) }}
                      title={`${BAND_LABEL_TITLE[cell.band]} · vol ${cell.vol.toFixed(1)}% · p${cell.pct}`}
                      onMouseEnter={() => setHoverCell(`${row.key}:${h}`)}
                    >
                      <span className="tnum text-value-sm text-text-primary">
                        {cell.vol.toFixed(1)}
                      </span>
                      <span
                        className="tnum ml-1.5 text-mono-sm"
                        style={{ color: bandTextColor(cell.band) }}
                      >
                        p{cell.pct}
                      </span>
                    </td>
                  )
                })}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>

      {distribution.total > 0 && (
        <div className="shrink-0 px-3 py-2">
          <div className="flex h-1.5 w-full overflow-hidden">
            {VOL_BANDS.map((band) => {
              const n = distribution.counts[band]
              if (n === 0) return null
              return (
                <span
                  key={band}
                  title={`${band.toUpperCase()} · ${n}`}
                  style={{
                    width: `${(n / distribution.total) * 100}%`,
                    background: bandTextColor(band),
                  }}
                />
              )
            })}
          </div>
          <div className="mt-1.5 flex justify-between text-mono-sm text-text-disabled">
            <span>compressed</span>
            <span>
              {distribution.total} cells · {rows.length} assets
            </span>
            <span>stretched</span>
          </div>
        </div>
      )}
    </div>
  )
}

const BAND_LABEL_TITLE: Record<VolBand, string> = {
  compressed: 'Compressed',
  low: 'Low',
  normal: 'Normal',
  elevated: 'Elevated',
  stretched: 'Stretched',
}

export default memo(VolHeatmap)
