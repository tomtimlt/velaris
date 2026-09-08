import { Link } from 'react-router'
import type { LucideIcon } from 'lucide-react'

interface PlaceholderPageProps {
  title: string
  icon: LucideIcon
}

/**
 * Placeholder state for unbuilt pages — design.md §5.4.
 */
export default function PlaceholderPage({ title, icon: Icon }: PlaceholderPageProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <Icon size={24} strokeWidth={1.5} className="text-text-secondary" />
      <h2 className="text-[16px] font-semibold text-text-primary">{title}</h2>
      <p className="text-body text-text-secondary">
        This module is in the build queue. Data wiring is planned — design lands next.
      </p>
      <Link
        to="/"
        className="mt-2 flex h-8 items-center rounded-md bg-bg-input px-3.5 text-label-sm text-text-primary transition-colors duration-100 hover:bg-bg-panel-raised"
      >
        Back to Macro Pulse
      </Link>
    </div>
  )
}
