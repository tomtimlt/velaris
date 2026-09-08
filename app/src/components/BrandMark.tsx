export default function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 14 14" className={className} aria-hidden="true">
      <rect x="1" y="8" width="3" height="5" fill="currentColor" />
      <rect x="5.5" y="5" width="3" height="8" fill="currentColor" />
      <rect x="10" y="1" width="3" height="12" fill="currentColor" />
    </svg>
  )
}
