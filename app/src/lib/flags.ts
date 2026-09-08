/**
 * Flag image for a market code.
 *
 * Emoji flags render as bare two-letter codes on Windows — there is no font
 * on that platform that draws the regional-indicator sequence as a picture,
 * unlike macOS/iOS/Android. Real SVGs from flag-icons sidestep that
 * entirely and look the same everywhere.
 *
 * Only the ten markets this app actually shows are imported: flag-icons
 * ships one file per ISO country, and importing the lot would bundle ~250
 * SVGs for nine ever used.
 */
import us from 'flag-icons/flags/4x3/us.svg'
import ca from 'flag-icons/flags/4x3/ca.svg'
import eu from 'flag-icons/flags/4x3/eu.svg'
import fr from 'flag-icons/flags/4x3/fr.svg'
import gb from 'flag-icons/flags/4x3/gb.svg'
import ch from 'flag-icons/flags/4x3/ch.svg'
import cn from 'flag-icons/flags/4x3/cn.svg'
import jp from 'flag-icons/flags/4x3/jp.svg'
import au from 'flag-icons/flags/4x3/au.svg'
import nz from 'flag-icons/flags/4x3/nz.svg'

const FLAGS: Record<string, string> = { US: us, CA: ca, EU: eu, FR: fr, UK: gb, CH: ch, CN: cn, JP: jp, AU: au, NZ: nz }

/**
 * Currency codes resolve to the same images.
 *
 * The economic calendar labels rows by currency (AUD, EUR) while the globe
 * labels them by region (AU, EU), and both want the flag — mapping here
 * keeps that one lookup instead of two parallel tables.
 */
const BY_CURRENCY: Record<string, string> = {
  USD: us,
  EUR: eu,
  JPY: jp,
  GBP: gb,
  CHF: ch,
  AUD: au,
  CAD: ca,
  NZD: nz,
  CNY: cn,
}

export function regionFlagSrc(code: string): string | undefined {
  return FLAGS[code] ?? BY_CURRENCY[code]
}
