import { regionFlagSrc } from '@/lib/flags'

/** Small bordered flag, sized by `className` (e.g. `h-3 w-4`). */
export default function RegionFlag({ code, className }: { code: string; className?: string }) {
  const src = regionFlagSrc(code)
  if (!src) return null
  return <img src={src} alt="" className={`shrink-0 border border-border-strong object-cover ${className ?? ''}`} />
}
