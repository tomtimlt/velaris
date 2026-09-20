const SRC = {
  mark: "/brand/velaris-mark.png",
  lockup: "/brand/velaris-logo-full.png",
  wordmark: "/brand/velaris-wordmark.png",
} as const;

type BrandVariant = keyof typeof SRC;

/**
 * Velaris brand assets copied into `public/brand/`.
 * `mark` is the pictogram (no word) — sit it next to “Velaris” text.
 * `lockup` / `wordmark` belong on landing / accueil, not as a nav icon.
 */
export default function BrandMark({
  variant = "mark",
  className,
  alt,
}: {
  variant?: BrandVariant;
  className?: string;
  alt?: string;
}) {
  const decorative = alt == null || alt === "";
  return (
    <img
      src={SRC[variant]}
      alt={alt ?? ""}
      draggable={false}
      className={className}
      aria-hidden={decorative ? true : undefined}
    />
  );
}
