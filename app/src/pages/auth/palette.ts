import {
  ACCENT_GLOW,
  ACCENT_SOFT,
  BRAND_GREEN,
  accentButtonStyle,
} from "@/lib/brandColors";

/** Velaris brand colors. Accent #109757 is the brand green. */
export const brand = {
  black: "#000000",
  white: "#FFFFFF",
  dark: "#191A23",
  grey: "#F3F3F3",
  accent: BRAND_GREEN,
} as const;

export { ACCENT_GLOW, ACCENT_SOFT, accentButtonStyle };
