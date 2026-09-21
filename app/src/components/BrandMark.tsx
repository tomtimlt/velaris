import { cn } from "@/lib/utils";

export const BRAND_NAME = "Velaris";

type BrandImgProps = {
  className?: string;
  /** Auth screens that don't use the document `.dark` class. */
  onDark?: boolean;
};

function ThemedImg({
  light,
  dark,
  className,
  onDark,
  alt,
}: {
  light: string;
  dark: string;
  className?: string;
  onDark?: boolean;
  alt: string;
}) {
  const decorative = alt === "";
  if (onDark != null) {
    return (
      <img
        src={onDark ? dark : light}
        alt={alt}
        draggable={false}
        className={className}
        aria-hidden={decorative ? true : undefined}
      />
    );
  }

  return (
    <>
      <img
        src={light}
        alt={alt}
        draggable={false}
        className={cn("dark:hidden", className)}
        aria-hidden={decorative ? true : undefined}
      />
      <img
        src={dark}
        alt=""
        draggable={false}
        className={cn("hidden dark:block", className)}
        aria-hidden="true"
      />
    </>
  );
}

/** Icon-only mark — sits beside the written Velaris name. */
export default function BrandMark({ className, onDark }: BrandImgProps) {
  return (
    <ThemedImg
      light="/logo.png"
      dark="/logo-on-dark.png"
      className={className}
      onDark={onDark}
      alt=""
    />
  );
}

/** Stacked mark + wordmark — landing / home pages. */
export function BrandFull({ className, onDark }: BrandImgProps) {
  return (
    <ThemedImg
      light="/logo-full.png"
      dark="/logo-full-on-dark.png"
      className={className}
      onDark={onDark}
      alt={BRAND_NAME}
    />
  );
}

/** Horizontal VELARIS wordmark — landing / home pages. */
export function BrandWordmark({ className, onDark }: BrandImgProps) {
  return (
    <ThemedImg
      light="/logo-wordmark.png"
      dark="/logo-wordmark-on-dark.png"
      className={className}
      onDark={onDark}
      alt={BRAND_NAME}
    />
  );
}
