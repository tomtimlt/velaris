import type { ExpressionSpecification } from 'maplibre-gl'
import { IMPORTANCE_COLOR, MIL_COLOR, POP_COLORS, QUAKE_COLOR } from '../shared'

export const POP_FILL_MATCH: ExpressionSpecification = [
  'match',
  ['coalesce', ['feature-state', 'popBand'], -1],
  0,
  POP_COLORS[0],
  1,
  POP_COLORS[1],
  2,
  POP_COLORS[2],
  3,
  POP_COLORS[3],
  4,
  POP_COLORS[4],
  5,
  POP_COLORS[5],
  '#131120',
]

export const COUNTRY_FILL: ExpressionSpecification = [
  'case',
  ['boolean', ['feature-state', 'locked'], false],
  '#262040',
  ['boolean', ['feature-state', 'hover'], false],
  '#1C1830',
  ['!=', ['coalesce', ['feature-state', 'popBand'], -1], -1],
  POP_FILL_MATCH,
  '#131120',
]

export const QUAKE_CLUSTER_COLOR: ExpressionSpecification = [
  'step',
  ['coalesce', ['get', 'maxMag'], 0],
  QUAKE_COLOR.LIGHT,
  4.5,
  QUAKE_COLOR.MODERATE,
  5.5,
  QUAKE_COLOR.STRONG,
  6.5,
  QUAKE_COLOR.MAJOR,
]

export const NEWS_CLUSTER_COLOR: ExpressionSpecification = [
  'step',
  ['coalesce', ['get', 'maxRank'], 0],
  IMPORTANCE_COLOR.info,
  1,
  IMPORTANCE_COLOR.low,
  2,
  IMPORTANCE_COLOR.medium,
  3,
  IMPORTANCE_COLOR.high,
  4,
  IMPORTANCE_COLOR.critical,
]

export const MIL_CLUSTER_COLOR: ExpressionSpecification = [
  'case',
  ['>=', ['coalesce', ['get', 'hot'], 0], 10],
  MIL_COLOR.fighter,
  MIL_COLOR.attack,
]

export const MAP_ATTRIBUTION =
  'USGS · adsb.lol · World Bank · OEC/CEPII · Natural Earth'
