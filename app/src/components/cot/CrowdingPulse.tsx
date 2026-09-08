import { cn } from '@/lib/utils'
import {
  biasColor,
  CLASS_LABEL,
  riskStyle,
  type CotClassPulse,
} from './shared'

interface CrowdingPulseProps {
  classes: CotClassPulse[]
  expanded: string | null
  onExpand: (klass: string) => void
}

export default function CrowdingPulse({ classes, expanded, onExpand }: CrowdingPulseProps) {
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full border-collapse text-mono-sm">
        <thead className="sticky top-0 z-10 bg-bg-panel">
          <tr className="border-b border-border text-section-label text-text-secondary">
            <th className="px-3 py-1.5 text-left font-semibold">Class</th>
            <th className="px-3 py-1.5 text-left font-semibold">Risk</th>
            <th className="px-3 py-1.5 text-left font-semibold">Net bias</th>
            <th className="px-3 py-1.5 text-left font-semibold">Crowded positions</th>
          </tr>
        </thead>
        <tbody>
          {classes.map((c) => {
            const active = expanded === c.klass
            return (
              <tr
                key={c.klass}
                onClick={() => onExpand(c.klass)}
                className={cn(
                  'cursor-pointer border-b border-border/60 transition-colors duration-100',
                  active ? 'bg-bg-panel-raised' : 'hover:bg-bg-panel-raised/60',
                )}
              >
                <td className="px-3 py-2 text-label-sm font-semibold text-text-primary">
                  {CLASS_LABEL[c.klass] ?? c.label}
                </td>
                <td className="px-3 py-2">
                  <span className={cn('inline-flex h-5 items-center px-1.5 text-[10px] font-bold uppercase', riskStyle(c.risk))}>
                    {c.risk}
                  </span>
                </td>
                <td className="px-3 py-2">
                  <span className="flex items-baseline gap-1.5">
                    <span
                      className="text-[10px] font-bold uppercase"
                      style={{ color: biasColor(c.bias) }}
                    >
                      {c.biasLabel}
                    </span>
                    <span className="tnum" style={{ color: biasColor(c.bias) }}>
                      {c.bias >= 0 ? '+' : '−'}
                      {Math.abs(c.bias).toFixed(2)}
                    </span>
                  </span>
                </td>
                <td className="px-3 py-2">
                  {c.crowded.length === 0 ? (
                    <span className="text-text-disabled">—</span>
                  ) : (
                    <span className="flex flex-wrap gap-x-2 gap-y-0.5">
                      {c.crowded.map((p) => (
                        <span
                          key={p.key}
                          className="tnum"
                          style={{ color: p.side === 'long' ? '#10B981' : '#DC2626' }}
                        >
                          {p.side === 'long' ? '▲' : '▼'} {p.key} {p.percentile}p
                        </span>
                      ))}
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
