export default function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt=""
      draggable={false}
      className={className}
      aria-hidden="true"
    />
  );
}
