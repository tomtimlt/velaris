import { Fragment, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface Column<Row> {
  key: string
  header: ReactNode
  /** Cell renderer. */
  cell: (row: Row, index: number) => ReactNode
  align?: 'left' | 'right' | 'center'
  /** Fixed column width, e.g. "w-20". Must be a class literal. */
  width?: string
  /** Hidden below the lg breakpoint. */
  hideOnMobile?: boolean
}

export interface DataTableProps<Row> {
  columns: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row, index: number) => string
  /** Groups rows under a sticky sub-header, e.g. by date. */
  groupBy?: (row: Row) => string
  renderGroupHeader?: (group: string) => ReactNode
  onRowClick?: (row: Row) => void
  /**
   * Extra panel rendered in a full-width row beneath its own row. Return
   * null to leave a row without one.
   */
  renderDetail?: (row: Row) => ReactNode
  /** Keys of the rows whose detail panel is open. */
  expandedKeys?: string[]
  rowClassName?: (row: Row) => string | undefined
  empty?: ReactNode
  className?: string
}

const ALIGN = {
  left: 'text-left justify-start',
  right: 'text-right justify-end',
  center: 'text-center justify-center',
} as const

/**
 * Dense scrollable table with a sticky header and optional row grouping.
 * Backs the Economic Calendar and the Interest Rates meeting schedule.
 */
export default function DataTable<Row>({
  columns,
  rows,
  rowKey,
  groupBy,
  renderGroupHeader,
  onRowClick,
  renderDetail,
  expandedKeys = [],
  rowClassName,
  empty,
  className,
}: DataTableProps<Row>) {
  if (rows.length === 0 && empty) {
    return <div className="flex min-h-0 flex-1 items-center justify-center">{empty}</div>
  }

  // Preserve incoming order; start a new block whenever the group key changes.
  const blocks: { group: string | null; rows: Row[] }[] = []
  for (const row of rows) {
    const g = groupBy ? groupBy(row) : null
    const last = blocks[blocks.length - 1]
    if (last && last.group === g) last.rows.push(row)
    else blocks.push({ group: g, rows: [row] })
  }

  return (
    <div className={cn('min-h-0 flex-1 overflow-auto', className)}>
      <table className="w-full border-collapse">
        <thead className="sticky top-0 z-10 bg-bg-panel">
          <tr className="border-b border-border">
            {columns.map((c) => (
              <th
                key={c.key}
                className={cn(
                  'h-9 whitespace-nowrap px-3 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-text-muted',
                  ALIGN[c.align ?? 'left'].split(' ')[0],
                  c.width,
                  c.hideOnMobile && 'hidden lg:table-cell',
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {blocks.map((block, bi) => (
            <Fragment key={`block-${bi}`}>
              {block.group != null && (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="sticky top-9 z-[9] border-y border-border bg-bg-panel-raised px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-text-primary"
                  >
                    {renderGroupHeader ? renderGroupHeader(block.group) : block.group}
                  </td>
                </tr>
              )}
              {block.rows.map((row, i) => {
                const key = rowKey(row, i)
                const detail = renderDetail && expandedKeys.includes(key) ? renderDetail(row) : null
                return (
                  <Fragment key={key}>
                    <tr
                      // Addressable so a page can scroll a specific row into view.
                      data-rowkey={key}
                      onClick={() => onRowClick?.(row)}
                      className={cn(
                        'border-b border-border/60 transition-colors duration-100',
                        onRowClick && 'cursor-pointer',
                        'hover:bg-bg-panel-raised',
                        rowClassName?.(row),
                      )}
                    >
                      {columns.map((c) => (
                        <td
                          key={c.key}
                          className={cn(
                            'h-9 whitespace-nowrap px-3 text-body text-text-primary',
                            ALIGN[c.align ?? 'left'].split(' ')[0],
                            c.hideOnMobile && 'hidden lg:table-cell',
                          )}
                        >
                          {c.cell(row, i)}
                        </td>
                      ))}
                    </tr>
                    {detail && (
                      <tr data-detail-for={key}>
                        <td colSpan={columns.length} className="border-b border-border bg-bg-app p-0">
                          {detail}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}
