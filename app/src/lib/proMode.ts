import { setPreference, useLocalState } from "@/components/macro/hooks";

/**
 * Two-tier nav: eight core entries by default, the deep pages (positioning,
 * quant, microstructure…) behind a PRO toggle. Routes are never removed —
 * ALL_NAV_ITEMS stays the full list — the flag only drives discoverability,
 * so an amateur is not overwhelmed and a returning user can opt into depth.
 *
 * Persisted per browser like every other nav preference; writes go through
 * setPreference so mounted useLocalState hooks (chrome, palette, presets)
 * re-render together.
 */
export const PRO_MODE_KEY = "nav:pro-mode";

export function useProMode(): [boolean, (on: boolean) => void] {
  const [value] = useLocalState<boolean>(PRO_MODE_KEY, false);
  return [
    value === true,
    (on: boolean) => setPreference(PRO_MODE_KEY, on === true),
  ];
}
