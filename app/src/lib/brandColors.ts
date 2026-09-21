/**
 * Velaris brand green and same-hue neon variants.
 *
 * `#109757` is the product green for numbers, charts, up/positive fills.
 * Filled buttons on black use a brighter sibling so the hue reads as neon
 * instead of a flat forest green.
 */
export const BRAND_GREEN = "#109757";
export const BRAND_GREEN_RGB = "16 151 87";

/** Brighter sibling — filled buttons, pills, and glow on dark surfaces. */
export const BRAND_GREEN_NEON = "#14E08A";
export const BRAND_GREEN_NEON_RGB = "20 224 138";

export const BRAND_GREEN_NEON_HOVER = "#3CFFA4";
export const BRAND_GREEN_NEON_HOVER_RGB = "60 255 164";

/** Darker / mid / pale siblings for categorical series and map hover. */
export const BRAND_GREEN_DARK = "#0C7A46";
export const BRAND_GREEN_MID = "#14B56A";
export const BRAND_GREEN_PALE = "#5EE6A8";

export const ACCENT_SOFT = "rgba(16, 151, 87, 0.14)";
export const ACCENT_GLOW = "rgba(20, 224, 138, 0.42)";
export const ACCENT_GLOW_SOFT = "rgba(16, 151, 87, 0.28)";

export const BUTTON_NEON_SHADOW =
  "0 0 6px rgba(20, 224, 138, 0.5), 0 0 16px rgba(16, 151, 87, 0.32), 0 0 28px rgba(20, 224, 138, 0.14)";
export const BUTTON_LIGHT_SHADOW = "0 0 12px rgba(16, 151, 87, 0.26)";

export function accentButtonStyle(onDark = true): {
  background: string;
  color: string;
  boxShadow: string;
} {
  return {
    background: onDark ? BRAND_GREEN_NEON : BRAND_GREEN,
    color: "#FFFFFF",
    boxShadow: onDark ? BUTTON_NEON_SHADOW : BUTTON_LIGHT_SHADOW,
  };
}
