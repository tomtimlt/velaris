/**
 * Hand-traced outlines for the desk's convergence zones, keyed by zone id.
 *
 * A chokepoint is a channel, not a disk: a circle over Hormuz swallows half of
 * Iran and the UAE, which reads as "the whole Gulf is on fire" rather than
 * "the strait is". These follow the water. Country-shaped zones are not listed
 * here — those draw from the countries source so the borders are the real ones.
 *
 * Coordinates are [lon, lat], outer ring only, closed by the consumer.
 */
export const ZONE_SHAPES: Record<string, [number, number][]> = {
  hormuz: [
    [55.6, 26.75],
    [56.2, 27.15],
    [56.85, 27.0],
    [57.35, 26.45],
    [57.15, 25.95],
    [56.55, 26.05],
    [56.2, 26.35],
    [55.75, 26.45],
  ],
  'gaza-levant': [
    [34.2, 33.1],
    [35.6, 33.4],
    [36.1, 32.6],
    [35.75, 31.3],
    [35.2, 30.9],
    [34.45, 31.35],
    [34.25, 32.3],
  ],
  'taiwan-strait': [
    [117.8, 23.6],
    [119.8, 25.6],
    [121.0, 26.4],
    [121.4, 25.8],
    [120.3, 24.6],
    [119.1, 23.3],
    [118.3, 22.9],
  ],
  'black-sea': [
    [28.5, 46.5],
    [31.0, 46.9],
    [33.6, 46.3],
    [36.6, 46.2],
    [37.5, 45.3],
    [35.0, 44.3],
    [31.5, 44.6],
    [29.2, 45.2],
  ],
  'red-sea': [
    [42.2, 15.2],
    [43.3, 14.6],
    [43.6, 13.2],
    [43.5, 12.4],
    [43.0, 11.9],
    [42.4, 12.5],
    [41.6, 13.8],
    [41.4, 14.9],
  ],
}

/** Closed ring ready for a GeoJSON Polygon, or null when the zone has no trace. */
export function zoneRing(id: string): [number, number][] | null {
  const ring = ZONE_SHAPES[id]
  return ring ? [...ring, ring[0]] : null
}

/**
 * Chokepoint a prediction market sits on, matched on the question text.
 * Markets name their theatre ("Will Hormuz close…"), but the feed only carries
 * countries — so the strait has to be recovered from the wording.
 */
const ZONE_KEYWORDS: { id: string; re: RegExp }[] = [
  { id: 'hormuz', re: /\bhormuz\b/i },
  { id: 'red-sea', re: /\b(red sea|bab[- ]el[- ]mandeb|houthi|suez)\b/i },
  { id: 'taiwan-strait', re: /\btaiwan\b/i },
  { id: 'black-sea', re: /\b(black sea|ukraine|kerch|odesa|odessa)\b/i },
  { id: 'gaza-levant', re: /\b(gaza|israel|levant|hamas|hezbollah|lebanon)\b/i },
]

export function zoneIdForQuestion(question: string): string | null {
  for (const z of ZONE_KEYWORDS) if (z.re.test(question)) return z.id
  return null
}
