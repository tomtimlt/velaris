/**
 * Ambient market backdrop — scrolling price lines and a candle strip, drawn
 * behind whatever occupies the canvas.
 *
 * Decorative, not data: it exists to place the panel in a trading context, and
 * inventing numbers here is safe precisely because none of it is labelled or
 * readable as a quote. The series come from a seeded walk rather than
 * `Math.random` so the backdrop is identical on every mount — a decoration
 * that reshuffles itself on re-render reads as a glitch.
 */

/** Deterministic PRNG (mulberry32) — same seed, same backdrop, every time. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Random walk pulled gently back toward zero, so a long series stays inside
 * its band instead of wandering off the panel.
 */
function walk(rand: () => number, count: number, volatility: number): Float32Array {
  const out = new Float32Array(count)
  let v = 0
  for (let i = 0; i < count; i++) {
    v = (v + (rand() - 0.5) * volatility) * 0.985
    out[i] = v
  }
  return out
}

/** Points per series — long enough that the scroll never visibly repeats. */
const POINTS = 512

type LineSpec = {
  /** Base rgb, alpha applied separately so the same hue can be reused. */
  rgb: string
  alpha: number
  /** Vertical centre and swing, as a fraction of canvas height. */
  band: number
  amplitude: number
  /** Horizontal spacing between points, px, and scroll speed, px per second. */
  step: number
  speed: number
}

const LINES: LineSpec[] = [
  { rgb: '51,153,255', alpha: 0.20, band: 0.16, amplitude: 0.11, step: 78, speed: 8 },
  { rgb: '255,153,0', alpha: 0.15, band: 0.46, amplitude: 0.15, step: 104, speed: 5 },
  { rgb: '154,154,168', alpha: 0.12, band: 0.72, amplitude: 0.10, step: 64, speed: 12 },
  { rgb: '51,153,255', alpha: 0.09, band: 0.88, amplitude: 0.07, step: 52, speed: 17 },
]

/** Candle strip geometry, as fractions of canvas height. */
const CANDLE_BAND = 0.34
const CANDLE_HEIGHT = 0.1
const CANDLE_WIDTH = 5
const CANDLE_PITCH = 15
const CANDLE_SPEED = 10

export type Backdrop = {
  /** `t` is elapsed seconds; the caller owns the clock. */
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number, t: number) => void
}

export function createBackdrop(seed = 20260826): Backdrop {
  const rand = mulberry32(seed)
  const series = LINES.map(() => walk(rand, POINTS, 1))
  const candles = walk(rand, POINTS, 1)
  /** Second walk drives each candle's body and wick independently of its level. */
  const spread = walk(rand, POINTS, 1)

  const draw = (ctx: CanvasRenderingContext2D, width: number, height: number, t: number) => {
    LINES.forEach((spec, s) => {
      const values = series[s]
      const cy = height * spec.band
      const amp = height * spec.amplitude
      const shift = t * spec.speed
      const first = Math.floor(shift / spec.step)
      const offset = shift - first * spec.step
      const columns = Math.ceil(width / spec.step) + 2

      ctx.strokeStyle = `rgba(${spec.rgb},${spec.alpha})`
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let i = 0; i <= columns; i++) {
        const x = i * spec.step - offset
        const y = cy + values[(first + i) % POINTS] * amp
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    })

    candleStrip(ctx, width, height, t, candles, spread)
  }

  return { draw }
}

function candleStrip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  level: Float32Array,
  spread: Float32Array,
) {
  const cy = height * CANDLE_BAND
  const amp = height * CANDLE_HEIGHT
  const shift = t * CANDLE_SPEED
  const first = Math.floor(shift / CANDLE_PITCH)
  const offset = shift - first * CANDLE_PITCH
  const columns = Math.ceil(width / CANDLE_PITCH) + 1

  for (let i = 0; i <= columns; i++) {
    const index = (first + i) % POINTS
    const x = Math.round(i * CANDLE_PITCH - offset)
    const open = cy + level[index] * amp
    const close = cy + level[(index + 1) % POINTS] * amp
    const wick = Math.abs(spread[index]) * amp * 0.5 + 2
    const up = close <= open

    ctx.strokeStyle = up ? 'rgba(0,204,51,0.16)' : 'rgba(255,51,51,0.16)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x + 0.5, Math.min(open, close) - wick)
    ctx.lineTo(x + 0.5, Math.max(open, close) + wick)
    ctx.stroke()

    ctx.fillStyle = up ? 'rgba(0,204,51,0.13)' : 'rgba(255,51,51,0.13)'
    const top = Math.min(open, close)
    ctx.fillRect(x - CANDLE_WIDTH / 2, top, CANDLE_WIDTH, Math.max(1, Math.abs(close - open)))
  }
}
