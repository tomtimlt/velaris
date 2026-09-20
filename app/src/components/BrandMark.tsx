export const BRAND_NAME = "Velaris";

type BrandImgProps = {
  className?: string;
};

export default function BrandMark({ className }: BrandImgProps) {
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

/** Stacked mark + wordmark — landing / home pages. */
export function BrandFull({ className }: BrandImgProps) {
  return (
    <img
      src="/logo-full.png"
      alt={BRAND_NAME}
      draggable={false}
      className={className}
    />
  );
}

/** Horizontal VELARIS wordmark — landing / home pages. */
export function BrandWordmark({ className }: BrandImgProps) {
  return (
    <img
      src="/logo-wordmark.png"
      alt={BRAND_NAME}
      draggable={false}
      className={className}
    />
  );
}
