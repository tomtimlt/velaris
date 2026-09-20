import { BRAND } from "@/lib/brand";

export default function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt={BRAND}
      draggable={false}
      className={className}
    />
  );
}
