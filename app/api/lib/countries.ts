/**
 * Country register for Monitor: ISO codes, centroids, and headline detection.
 *
 * Detection is the same idea as api/lib/assetTags.ts — word-boundary regexes
 * over English (and a few French) names, gentilés and capitals. Order of
 * testing is longest-source first so "Papua New Guinea" wins over "Guinea".
 */
export type Country = {
  iso2: string;
  iso3: string;
  name: string;
  nameFr: string;
  lon: number;
  lat: number;
};

type Row = Country & { re: RegExp | null };

const ROWS: Row[] = [
  { iso2: 'AE', iso3: 'ARE', name: 'United Arab Emirates', nameFr: 'Émirats arabes unis', lon: 54.207, lat: 23.869, re: /\bunited arab emirates\b|\buae\b|\bemirates\b|\babu dhabi\b|\bdubai\b/i },
  { iso2: 'AF', iso3: 'AFG', name: 'Afghanistan', nameFr: 'Afghanistan', lon: 66.087, lat: 33.856, re: /\bafghanistan\b/i },
  { iso2: 'AL', iso3: 'ALB', name: 'Albania', nameFr: 'Albanie', lon: 20.032, lat: 41.141, re: /\balbania\b|\balbanian\b|\btirana\b/i },
  { iso2: 'AM', iso3: 'ARM', name: 'Armenia', nameFr: 'Arménie', lon: 45, lat: 40.217, re: /\barmenia\b|\barmenian\b|\byerevan\b/i },
  { iso2: 'AO', iso3: 'AGO', name: 'Angola', nameFr: 'Angola', lon: 17.503, lat: -12.292, re: /\bangola\b|\bangolan\b|\bluanda\b/i },
  { iso2: 'AQ', iso3: 'ATA', name: 'Antarctica', nameFr: 'Antarctique', lon: 31.214, lat: -77.335, re: null },
  { iso2: 'AR', iso3: 'ARG', name: 'Argentina', nameFr: 'Argentine', lon: -65.15, lat: -35.22, re: /\bargentina\b/i },
  { iso2: 'AT', iso3: 'AUT', name: 'Austria', nameFr: 'Autriche', lon: 14.076, lat: 47.614, re: /\baustria\b|\baustrian\b|\bvienna\b/i },
  { iso2: 'AU', iso3: 'AUS', name: 'Australia', nameFr: 'Australie', lon: 134.376, lat: -25.561, re: /\baustralia\b|\baustralian\b|\bcanberra\b|\bsydney\b|\brba\b/i },
  { iso2: 'AZ', iso3: 'AZE', name: 'Azerbaijan', nameFr: 'Azerbaïdjan', lon: 47.681, lat: 40.281, re: /\bazerbaijan\b|\bazerbaijani\b|\bbaku\b/i },
  { iso2: 'BA', iso3: 'BIH', name: 'Bosnia and Herzegovina', nameFr: 'Bosnie-Herzégovine', lon: 17.817, lat: 44.181, re: /\bbosnia\b|\bbosnian\b|\bsarajevo\b/i },
  { iso2: 'BD', iso3: 'BGD', name: 'Bangladesh', nameFr: 'Bangladesh', lon: 90.268, lat: 23.839, re: /\bbangladesh\b|\bbangladeshi\b|\bdhaka\b/i },
  { iso2: 'BE', iso3: 'BEL', name: 'Belgium', nameFr: 'Belgique', lon: 4.581, lat: 50.652, re: /\bbelgium\b|\bbelgian\b|\bbrussels\b/i },
  { iso2: 'BF', iso3: 'BFA', name: 'Burkina Faso', nameFr: 'Burkina Faso', lon: -1.777, lat: 12.312, re: /\bburkina faso\b|\bouagadougou\b/i },
  { iso2: 'BG', iso3: 'BGR', name: 'Bulgaria', nameFr: 'Bulgarie', lon: 25.195, lat: 42.753, re: /\bbulgaria\b|\bbulgarian\b|\bsofia\b/i },
  { iso2: 'BH', iso3: 'BHR', name: 'Bahrain', nameFr: 'Bahreïn', lon: 50.54, lat: 26.03, re: /\bbahrain\b|\bbahraini\b|\bmanama\b/i },
  { iso2: 'BI', iso3: 'BDI', name: 'Burundi', nameFr: 'Burundi', lon: 29.914, lat: -3.377, re: /\bburundi\b/i },
  { iso2: 'BJ', iso3: 'BEN', name: 'Benin', nameFr: 'Bénin', lon: 2.337, lat: 9.647, re: /\bbenin\b|\bbénin\b/i },
  { iso2: 'BN', iso3: 'BRN', name: 'Brunei', nameFr: 'Brunei', lon: 114.915, lat: 4.69, re: /\bbrunei\b/i },
  { iso2: 'BO', iso3: 'BOL', name: 'Bolivia', nameFr: 'Bolivie', lon: -64.641, lat: -16.729, re: /\bbolivia\b|\bbolivian\b|\bla paz\b/i },
  { iso2: 'BR', iso3: 'BRA', name: 'Brazil', nameFr: 'Brésil', lon: -53.054, lat: -10.807, re: /\bbrazil\b|\bbrazilian\b|\bbras[ií]lia\b|\blula\b/i },
  { iso2: 'BS', iso3: 'BHS', name: 'The Bahamas', nameFr: 'Bahamas', lon: -77.916, lat: 24.506, re: /\bthe bahamas\b|\bbahamas\b/i },
  { iso2: 'BT', iso3: 'BTN', name: 'Bhutan', nameFr: 'Bhoutan', lon: 90.472, lat: 27.428, re: /\bbhutan\b/i },
  { iso2: 'BW', iso3: 'BWA', name: 'Botswana', nameFr: 'Botswana', lon: 23.773, lat: -22.1, re: /\bbotswana\b/i },
  { iso2: 'BY', iso3: 'BLR', name: 'Belarus', nameFr: 'Biélorussie', lon: 27.981, lat: 53.506, re: /\bbelarus\b|\bbelarusian\b|\bminsk\b|\blukashenko\b/i },
  { iso2: 'BZ', iso3: 'BLZ', name: 'Belize', nameFr: 'Belize', lon: -88.703, lat: 17.197, re: /\bbelize\b/i },
  { iso2: 'CA', iso3: 'CAN', name: 'Canada', nameFr: 'Canada', lon: -101.57, lat: 57.749, re: /\bcanada\b|\bcanadian\b|\bottawa\b|\btoronto\b|\bboc\b|\bbank of canada\b/i },
  { iso2: 'CD', iso3: 'COD', name: 'DR Congo', nameFr: 'RDC', lon: 23.583, lat: -2.85, re: /\bdemocratic republic of the congo\b|\bdr congo\b|\bdrc\b|\bkinshasa\b/i },
  { iso2: 'CF', iso3: 'CAF', name: 'Central African Republic', nameFr: 'République centrafricaine', lon: 20.374, lat: 6.543, re: /\bcentral african republic\b|\brépublique centrafricaine\b/i },
  { iso2: 'CG', iso3: 'COG', name: 'Congo', nameFr: 'Congo', lon: 15.134, lat: -0.838, re: /\brepublic of the congo\b/i },
  { iso2: 'CH', iso3: 'CHE', name: 'Switzerland', nameFr: 'Suisse', lon: 8.118, lat: 46.792, re: /\bswitzerland\b|\bswiss\b|\bzurich\b|\bgeneva\b|\bsnb\b/i },
  { iso2: 'CI', iso3: 'CIV', name: 'Ivory Coast', nameFr: 'Côte d\'Ivoire', lon: -5.612, lat: 7.554, re: /\bivory coast\b|\bc[oô]te d'ivoire\b|\bivoirian\b/i },
  { iso2: 'CL', iso3: 'CHL', name: 'Chile', nameFr: 'Chili', lon: -71.671, lat: -37.342, re: /\bchile\b|\bchilean\b|\bsantiago\b/i },
  { iso2: 'CM', iso3: 'CMR', name: 'Cameroon', nameFr: 'Cameroun', lon: 12.612, lat: 5.663, re: /\bcameroon\b|\bcameroonian\b|\byaounde\b/i },
  { iso2: 'CN', iso3: 'CHN', name: 'China', nameFr: 'Chine', lon: 103.865, lat: 36.609, re: /\bchina\b|\bchinese\b|\bbeijing\b|\bshanghai\b|\bpboc\b|\bpeople's republic of china\b/i },
  { iso2: 'CO', iso3: 'COL', name: 'Colombia', nameFr: 'Colombie', lon: -73.078, lat: 3.927, re: /\bcolombia\b|\bcolombian\b|\bbogot[aá]\b/i },
  { iso2: 'CR', iso3: 'CRI', name: 'Costa Rica', nameFr: 'Costa Rica', lon: -84.175, lat: 9.966, re: /\bcosta rica\b|\bcosta rican\b/i },
  { iso2: 'CU', iso3: 'CUB', name: 'Cuba', nameFr: 'Cuba', lon: -78.961, lat: 21.632, re: /\bcuba\b/i },
  { iso2: 'CY', iso3: 'CYP', name: 'Cyprus', nameFr: 'Chypre', lon: 33.04, lat: 34.907, re: /\bcyprus\b|\bcypriot\b|\bnicosia\b/i },
  { iso2: 'CZ', iso3: 'CZE', name: 'Czechia', nameFr: 'Tchéquie', lon: 15.335, lat: 49.775, re: /\bczechia\b|\bczech republic\b|\bprague\b/i },
  { iso2: 'DE', iso3: 'DEU', name: 'Germany', nameFr: 'Allemagne', lon: 10.288, lat: 51.134, re: /\bgermany\b|\bgerman\b|\bberlin\b|\bbundesbank\b|\bbuba\b|\bscholz\b|\bmerkel\b/i },
  { iso2: 'DJ', iso3: 'DJI', name: 'Djibouti', nameFr: 'Djibouti', lon: 42.498, lat: 11.773, re: /\bdjibouti\b/i },
  { iso2: 'DK', iso3: 'DNK', name: 'Denmark', nameFr: 'Danemark', lon: 9.311, lat: 56.22, re: /\bdenmark\b|\bdanish\b|\bcopenhagen\b/i },
  { iso2: 'DO', iso3: 'DOM', name: 'Dominican Republic', nameFr: 'République dominicaine', lon: -70.462, lat: 18.884, re: /\bdominican republic\b/i },
  { iso2: 'DZ', iso3: 'DZA', name: 'Algeria', nameFr: 'Algérie', lon: 2.598, lat: 28.185, re: /\balgeria\b|\balgerian\b|\balgiers\b/i },
  { iso2: 'EC', iso3: 'ECU', name: 'Ecuador', nameFr: 'Équateur', lon: -78.384, lat: -1.455, re: /\becuador\b|\becuadorian\b|\bquito\b/i },
  { iso2: 'EE', iso3: 'EST', name: 'Estonia', nameFr: 'Estonie', lon: 25.825, lat: 58.644, re: /\bestonia\b|\bestonian\b|\btallinn\b/i },
  { iso2: 'EG', iso3: 'EGY', name: 'Egypt', nameFr: 'Égypte', lon: 29.844, lat: 26.507, re: /\begypt\b|\begyptian\b|\bcairo\b|\bsisi\b/i },
  { iso2: 'EH', iso3: 'ESH', name: 'Western Sahara', nameFr: 'Sahara occidental', lon: -12.138, lat: 24.291, re: null },
  { iso2: 'ER', iso3: 'ERI', name: 'Eritrea', nameFr: 'Érythrée', lon: 38.678, lat: 15.427, re: /\beritrea\b|\beritrean\b/i },
  { iso2: 'ES', iso3: 'ESP', name: 'Spain', nameFr: 'Espagne', lon: -3.617, lat: 40.349, re: /\bspain\b|\bspanish\b|\bmadrid\b|\bsanchez\b/i },
  { iso2: 'ET', iso3: 'ETH', name: 'Ethiopia', nameFr: 'Éthiopie', lon: 39.551, lat: 8.654, re: /\bethiopia\b|\bethiopian\b|\baddis ababa\b/i },
  { iso2: 'FI', iso3: 'FIN', name: 'Finland', nameFr: 'Finlande', lon: 26.212, lat: 64.504, re: /\bfinland\b|\bfinnish\b|\bhelsinki\b/i },
  { iso2: 'FJ', iso3: 'FJI', name: 'Fiji', nameFr: 'Fidji', lon: 177.997, lat: -17.831, re: /\bfiji\b|\bfijian\b/i },
  { iso2: 'FK', iso3: 'FLK', name: 'Falkland Islands', nameFr: 'îles Malouines', lon: -59.421, lat: -51.713, re: null },
  { iso2: 'FR', iso3: 'FRA', name: 'France', nameFr: 'France', lon: 2.339, lat: 46.606, re: /\bfrance\b|\bfrench\b|\bparis\b|\bmacron\b|\bbdf\b/i },
  { iso2: 'GA', iso3: 'GAB', name: 'Gabon', nameFr: 'Gabon', lon: 11.688, lat: -0.647, re: /\bgabon\b|\bgabonese\b/i },
  { iso2: 'GB', iso3: 'GBR', name: 'United Kingdom', nameFr: 'Royaume-Uni', lon: -2.658, lat: 53.883, re: /\bunited kingdom\b|\bbritain\b|\bbritish\b|\bengland\b|\buk\b|\bbank of england\b|\bboe\b|\bdowning street\b/i },
  { iso2: 'GE', iso3: 'GEO', name: 'Georgia', nameFr: 'Géorgie', lon: 43.482, lat: 42.162, re: /\btbilisi\b|\bgeorgian\b|\babkhazia\b|\bsouth ossetia\b/i },
  { iso2: 'GH', iso3: 'GHA', name: 'Ghana', nameFr: 'Ghana', lon: -1.237, lat: 7.929, re: /\bghana\b|\bghanaian\b|\baccra\b/i },
  { iso2: 'GL', iso3: 'GRL', name: 'Greenland', nameFr: 'Groenland', lon: -41.5, lat: 74.77, re: /\bgreenland\b/i },
  { iso2: 'GM', iso3: 'GMB', name: 'The Gambia', nameFr: 'Gambie', lon: -15.432, lat: 13.475, re: /\bgambia\b|\bgambian\b/i },
  { iso2: 'GN', iso3: 'GIN', name: 'Guinea', nameFr: 'Guinée', lon: -11.061, lat: 10.448, re: /\bguinea\b|\bconakry\b/i },
  { iso2: 'GQ', iso3: 'GNQ', name: 'Equatorial Guinea', nameFr: 'Guinée équatoriale', lon: 10.366, lat: 1.646, re: /\bequatorial guinea\b/i },
  { iso2: 'GR', iso3: 'GRC', name: 'Greece', nameFr: 'Grèce', lon: 22.564, lat: 39.342, re: /\bgreece\b|\bgreek\b|\bathens\b/i },
  { iso2: 'GT', iso3: 'GTM', name: 'Guatemala', nameFr: 'Guatemala', lon: -90.369, lat: 15.699, re: /\bguatemala\b|\bguatemalan\b/i },
  { iso2: 'GW', iso3: 'GNB', name: 'Guinea-Bissau', nameFr: 'Guinée-Bissau', lon: -15.111, lat: 12.023, re: /\bguinea-bissau\b|\bguinea bissau\b/i },
  { iso2: 'GY', iso3: 'GUY', name: 'Guyana', nameFr: 'Guyana', lon: -58.971, lat: 4.79, re: /\bguyana\b/i },
  { iso2: 'HK', iso3: 'HKG', name: 'Hong Kong', nameFr: 'Hong Kong', lon: 114.17, lat: 22.32, re: /\bhong kong\b/i },
  { iso2: 'HN', iso3: 'HND', name: 'Honduras', nameFr: 'Honduras', lon: -86.59, lat: 14.823, re: /\bhonduras\b|\bhonduran\b/i },
  { iso2: 'HR', iso3: 'HRV', name: 'Croatia', nameFr: 'Croatie', lon: 16.566, lat: 45.016, re: /\bcroatia\b|\bcroatian\b|\bzagreb\b/i },
  { iso2: 'HT', iso3: 'HTI', name: 'Haiti', nameFr: 'Haïti', lon: -72.658, lat: 18.901, re: /\bhaiti\b|\bhaitian\b|\bport-au-prince\b/i },
  { iso2: 'HU', iso3: 'HUN', name: 'Hungary', nameFr: 'Hongrie', lon: 19.358, lat: 47.2, re: /\bhungary\b|\bhungarian\b|\bbudapest\b|\borban\b/i },
  { iso2: 'ID', iso3: 'IDN', name: 'Indonesia', nameFr: 'Indonésie', lon: 114.023, lat: -0.254, re: /\bindonesia\b|\bindonesian\b|\bjakarta\b/i },
  { iso2: 'IE', iso3: 'IRL', name: 'Ireland', nameFr: 'Irlande', lon: -8.01, lat: 53.181, re: /\bireland\b|\birish\b|\bdublin\b/i },
  { iso2: 'IL', iso3: 'ISR', name: 'Israel', nameFr: 'Israël', lon: 35.004, lat: 31.485, re: /\bisrael\b|\bisraeli\b|\bnetanyahu\b|\bidf\b|\btel aviv\b|\bgaza\b/i },
  { iso2: 'IN', iso3: 'IND', name: 'India', nameFr: 'Inde', lon: 79.594, lat: 22.925, re: /\bindia\b|\bindian\b|\bnew delhi\b|\bmumbai\b|\brbi\b|\bmodi\b/i },
  { iso2: 'IQ', iso3: 'IRQ', name: 'Iraq', nameFr: 'Irak', lon: 43.757, lat: 33.037, re: /\biraq\b|\biraqi\b|\bbaghdad\b/i },
  { iso2: 'IR', iso3: 'IRN', name: 'Iran', nameFr: 'Iran', lon: 54.285, lat: 32.519, re: /\biran\b|\biranian\b|\btehran\b|\bteheran\b|\birgc\b|\bhormuz\b|\bstrait of hormuz\b/i },
  { iso2: 'IS', iso3: 'ISL', name: 'Iceland', nameFr: 'Islande', lon: -18.761, lat: 65.074, re: /\biceland\b/i },
  { iso2: 'IT', iso3: 'ITA', name: 'Italy', nameFr: 'Italie', lon: 12.219, lat: 43.472, re: /\bitaly\b|\bitalian\b|\brome\b|\bmeloni\b/i },
  { iso2: 'JM', iso3: 'JAM', name: 'Jamaica', nameFr: 'Jamaïque', lon: -77.324, lat: 18.138, re: /\bjamaica\b|\bjamaican\b/i },
  { iso2: 'JO', iso3: 'JOR', name: 'Jordan', nameFr: 'Jordanie', lon: 36.779, lat: 31.245, re: /\bjordanian\b|\bamman\b|\bjordan\b/i },
  { iso2: 'JP', iso3: 'JPN', name: 'Japan', nameFr: 'Japon', lon: 136.882, lat: 36.019, re: /\bjapan\b|\bjapanese\b|\btokyo\b|\bbank of japan\b|\bboj\b|\byen\b/i },
  { iso2: 'KE', iso3: 'KEN', name: 'Kenya', nameFr: 'Kenya', lon: 37.792, lat: 0.596, re: /\bkenya\b|\bkenyan\b|\bnairobi\b/i },
  { iso2: 'KG', iso3: 'KGZ', name: 'Kyrgyzstan', nameFr: 'Kirghizistan', lon: 74.62, lat: 41.507, re: /\bkyrgyzstan\b|\bbishkek\b/i },
  { iso2: 'KH', iso3: 'KHM', name: 'Cambodia', nameFr: 'Cambodge', lon: 104.876, lat: 12.685, re: /\bcambodia\b|\bcambodian\b|\bphnom penh\b/i },
  { iso2: 'KP', iso3: 'PRK', name: 'North Korea', nameFr: 'Corée du Nord', lon: 127.165, lat: 40.143, re: /\bnorth korea\b|\bdprk\b|\bpyongyang\b|\bkim jong\b/i },
  { iso2: 'KR', iso3: 'KOR', name: 'South Korea', nameFr: 'Corée du Sud', lon: 127.821, lat: 36.428, re: /\bsouth korea\b|\bsouth korean\b|\bseoul\b|\bbok\b/i },
  { iso2: 'KW', iso3: 'KWT', name: 'Kuwait', nameFr: 'Koweït', lon: 47.6, lat: 29.307, re: /\bkuwait\b|\bkuwaiti\b/i },
  { iso2: 'KZ', iso3: 'KAZ', name: 'Kazakhstan', nameFr: 'Kazakhstan', lon: 67.285, lat: 48.192, re: /\bkazakhstan\b|\bkazakh\b|\bastana\b/i },
  { iso2: 'LA', iso3: 'LAO', name: 'Laos', nameFr: 'Laos', lon: 103.75, lat: 18.445, re: /\blaos\b|\blaotian\b|\bvientiane\b/i },
  { iso2: 'LB', iso3: 'LBN', name: 'Lebanon', nameFr: 'Liban', lon: 35.871, lat: 33.912, re: /\blebanon\b|\blebanese\b|\bbeirut\b|\bhezbollah\b/i },
  { iso2: 'LK', iso3: 'LKA', name: 'Sri Lanka', nameFr: 'Sri Lanka', lon: 80.667, lat: 7.701, re: /\bsri lanka\b|\bcolombo\b/i },
  { iso2: 'LR', iso3: 'LBR', name: 'Liberia', nameFr: 'Liberia', lon: -9.411, lat: 6.432, re: /\bliberia\b|\bliberian\b|\bmonrovia\b/i },
  { iso2: 'LS', iso3: 'LSO', name: 'Lesotho', nameFr: 'Lesotho', lon: 28.17, lat: -29.625, re: /\blesotho\b/i },
  { iso2: 'LT', iso3: 'LTU', name: 'Lithuania', nameFr: 'Lituanie', lon: 23.881, lat: 55.284, re: /\blithuania\b|\blithuanian\b|\bvilnius\b/i },
  { iso2: 'LU', iso3: 'LUX', name: 'Luxembourg', nameFr: 'Luxembourg', lon: 5.965, lat: 49.766, re: /\bluxembourg\b/i },
  { iso2: 'LV', iso3: 'LVA', name: 'Latvia', nameFr: 'Lettonie', lon: 24.833, lat: 56.807, re: /\blatvia\b|\blatvian\b|\briga\b/i },
  { iso2: 'LY', iso3: 'LBY', name: 'Libya', nameFr: 'Libye', lon: 17.974, lat: 26.997, re: /\blibya\b/i },
  { iso2: 'MA', iso3: 'MAR', name: 'Morocco', nameFr: 'Maroc', lon: -8.42, lat: 29.885, re: /\bmorocco\b|\bmoroccan\b|\brabat\b|\bcasablanca\b/i },
  { iso2: 'MD', iso3: 'MDA', name: 'Moldova', nameFr: 'Moldavie', lon: 28.41, lat: 47.204, re: /\bmoldova\b|\bmoldovan\b|\bchisinau\b/i },
  { iso2: 'ME', iso3: 'MNE', name: 'Montenegro', nameFr: 'Monténégro', lon: 19.286, lat: 42.789, re: /\bmontenegro\b|\bmonténégro\b/i },
  { iso2: 'MG', iso3: 'MDG', name: 'Madagascar', nameFr: 'Madagascar', lon: 46.691, lat: -19.356, re: /\bmadagascar\b|\bmalagasy\b|\bantananarivo\b/i },
  { iso2: 'MK', iso3: 'MKD', name: 'North Macedonia', nameFr: 'Macédoine du Nord', lon: 21.698, lat: 41.606, re: /\bnorth macedonia\b|\bmacedonia\b|\bskopje\b/i },
  { iso2: 'ML', iso3: 'MLI', name: 'Mali', nameFr: 'Mali', lon: -3.543, lat: 17.268, re: /\bmali\b|\bmalian\b|\bbamako\b/i },
  { iso2: 'MM', iso3: 'MMR', name: 'Myanmar', nameFr: 'Birmanie', lon: 96.506, lat: 21.017, re: /\bmyanmar\b|\bburma\b|\bburmese\b|\bnaypyidaw\b/i },
  { iso2: 'MN', iso3: 'MNG', name: 'Mongolia', nameFr: 'Mongolie', lon: 102.946, lat: 46.824, re: /\bmongolia\b|\bmongolian\b|\bulaanbaatar\b/i },
  { iso2: 'MR', iso3: 'MRT', name: 'Mauritania', nameFr: 'Mauritanie', lon: -10.326, lat: 20.209, re: /\bmauritania\b|\bmauritanian\b/i },
  { iso2: 'MT', iso3: 'MLT', name: 'Malta', nameFr: 'Malte', lon: 14.38, lat: 35.94, re: /\bmalta\b|\bmaltese\b/i },
  { iso2: 'MW', iso3: 'MWI', name: 'Malawi', nameFr: 'Malawi', lon: 34.194, lat: -13.173, re: /\bmalawi\b/i },
  { iso2: 'MX', iso3: 'MEX', name: 'Mexico', nameFr: 'Mexique', lon: -102.576, lat: 23.935, re: /\bmexico\b|\bmexican\b|\bmexico city\b/i },
  { iso2: 'MY', iso3: 'MYS', name: 'Malaysia', nameFr: 'Malaisie', lon: 114.676, lat: 3.548, re: /\bmalaysia\b|\bmalaysian\b|\bkuala lumpur\b/i },
  { iso2: 'MZ', iso3: 'MOZ', name: 'Mozambique', nameFr: 'Mozambique', lon: 35.473, lat: -17.23, re: /\bmozambique\b|\bmozambican\b|\bmaputo\b/i },
  { iso2: 'NA', iso3: 'NAM', name: 'Namibia', nameFr: 'Namibie', lon: 17.156, lat: -22.1, re: /\bnamibia\b|\bnamibian\b|\bwindhoek\b/i },
  { iso2: 'NC', iso3: 'NCL', name: 'New Caledonia', nameFr: 'Nouvelle-Calédonie', lon: 165.534, lat: -21.261, re: /\bnew caledonia\b/i },
  { iso2: 'NE', iso3: 'NER', name: 'Niger', nameFr: 'Niger', lon: 9.324, lat: 17.346, re: /\bnigerien\b|\bniamey\b/i },
  { iso2: 'NG', iso3: 'NGA', name: 'Nigeria', nameFr: 'Nigeria', lon: 7.995, lat: 9.548, re: /\bnigeria\b|\bnigerian\b|\babuja\b|\blagos\b/i },
  { iso2: 'NI', iso3: 'NIC', name: 'Nicaragua', nameFr: 'Nicaragua', lon: -85.02, lat: 12.848, re: /\bnicaragua\b|\bnicaraguan\b/i },
  { iso2: 'NL', iso3: 'NLD', name: 'Netherlands', nameFr: 'Pays-Bas', lon: 5.512, lat: 52.299, re: /\bnetherlands\b|\bdutch\b|\bholland\b|\bamsterdam\b|\bthe hague\b/i },
  { iso2: 'NO', iso3: 'NOR', name: 'Norway', nameFr: 'Norvège', lon: 14.245, lat: 64.537, re: /\bnorway\b|\bnorwegian\b|\boslo\b|\bnorges bank\b/i },
  { iso2: 'NP', iso3: 'NPL', name: 'Nepal', nameFr: 'Népal', lon: 84.013, lat: 28.239, re: /\bnepal\b|\bnepalese\b|\bkathmandu\b/i },
  { iso2: 'NZ', iso3: 'NZL', name: 'New Zealand', nameFr: 'Nouvelle-Zélande', lon: 170.513, lat: -43.986, re: /\bnew zealand\b/i },
  { iso2: 'OM', iso3: 'OMN', name: 'Oman', nameFr: 'Oman', lon: 56.098, lat: 20.581, re: /\boman\b/i },
  { iso2: 'PA', iso3: 'PAN', name: 'Panama', nameFr: 'Panama', lon: -80.109, lat: 8.53, re: /\bpanama\b|\bpanamanian\b/i },
  { iso2: 'PE', iso3: 'PER', name: 'Peru', nameFr: 'Pérou', lon: -74.392, lat: -9.192, re: /\bperu\b|\bperuvian\b|\blima\b/i },
  { iso2: 'PG', iso3: 'PNG', name: 'Papua New Guinea', nameFr: 'Papouasie-Nouvelle-Guinée', lon: 144.331, lat: -6.645, re: /\bpapua new guinea\b/i },
  { iso2: 'PH', iso3: 'PHL', name: 'Philippines', nameFr: 'Philippines', lon: 121.544, lat: 15.751, re: /\bphilippines\b|\bfilipino\b|\bmanila\b/i },
  { iso2: 'PK', iso3: 'PAK', name: 'Pakistan', nameFr: 'Pakistan', lon: 69.414, lat: 29.973, re: /\bpakistan\b|\bpakistani\b|\bislamabad\b/i },
  { iso2: 'PL', iso3: 'POL', name: 'Poland', nameFr: 'Pologne', lon: 19.311, lat: 52.148, re: /\bpoland\b|\bpolish\b|\bwarsaw\b/i },
  { iso2: 'PR', iso3: 'PRI', name: 'Puerto Rico', nameFr: 'Porto Rico', lon: -66.479, lat: 18.237, re: /\bpuerto rico\b/i },
  { iso2: 'PS', iso3: 'PSE', name: 'Palestine', nameFr: 'Palestine', lon: 35.273, lat: 31.941, re: /\bpalestine\b|\bpalestinian\b|\bgaza\b|\bwest bank\b|\bhamas\b/i },
  { iso2: 'PT', iso3: 'PRT', name: 'Portugal', nameFr: 'Portugal', lon: -8.056, lat: 39.634, re: /\bportugal\b|\bportuguese\b|\blisbon\b/i },
  { iso2: 'PY', iso3: 'PRY', name: 'Paraguay', nameFr: 'Paraguay', lon: -58.387, lat: -23.248, re: /\bparaguay\b|\bparaguayan\b|\basunci[oó]n\b/i },
  { iso2: 'QA', iso3: 'QAT', name: 'Qatar', nameFr: 'Qatar', lon: 51.184, lat: 25.322, re: /\bqatar\b|\bqatari\b|\bdoha\b/i },
  { iso2: 'RO', iso3: 'ROU', name: 'Romania', nameFr: 'Roumanie', lon: 24.943, lat: 45.857, re: /\bromania\b|\bromanian\b|\bbucharest\b/i },
  { iso2: 'RS', iso3: 'SRB', name: 'Serbia', nameFr: 'Serbie', lon: 20.82, lat: 44.233, re: /\bserbia\b|\bserbian\b|\bbelgrade\b/i },
  { iso2: 'RU', iso3: 'RUS', name: 'Russia', nameFr: 'Russie', lon: 99.217, lat: 61.693, re: /\brussia\b|\brussian\b|\bmoscow\b|\bkremlin\b|\bputin\b/i },
  { iso2: 'RW', iso3: 'RWA', name: 'Rwanda', nameFr: 'Rwanda', lon: 29.919, lat: -2.014, re: /\brwanda\b|\brwandan\b|\bkigali\b/i },
  { iso2: 'SA', iso3: 'SAU', name: 'Saudi Arabia', nameFr: 'Arabie saoudite', lon: 44.516, lat: 24.123, re: /\bsaudi arabia\b|\bsaudi\b|\briyadh\b|\bmbs\b|\baramco\b/i },
  { iso2: 'SB', iso3: 'SLB', name: 'Solomon Islands', nameFr: 'Îles Salomon', lon: 159.102, lat: -7.902, re: /\bsolomon islands\b/i },
  { iso2: 'SD', iso3: 'SDN', name: 'Sudan', nameFr: 'Soudan', lon: 29.863, lat: 15.991, re: /\bsudan\b/i },
  { iso2: 'SE', iso3: 'SWE', name: 'Sweden', nameFr: 'Suède', lon: 16.596, lat: 62.811, re: /\bsweden\b|\bswedish\b|\bstockholm\b|\briksbank\b/i },
  { iso2: 'SG', iso3: 'SGP', name: 'Singapore', nameFr: 'Singapour', lon: 103.82, lat: 1.35, re: /\bsingapore\b|\bsingaporean\b/i },
  { iso2: 'SI', iso3: 'SVN', name: 'Slovenia', nameFr: 'Slovénie', lon: 14.938, lat: 46.125, re: /\bslovenia\b|\bslovenian\b|\bljubljana\b/i },
  { iso2: 'SK', iso3: 'SVK', name: 'Slovakia', nameFr: 'Slovaquie', lon: 19.508, lat: 48.727, re: /\bslovakia\b|\bslovak\b|\bbratislava\b/i },
  { iso2: 'SL', iso3: 'SLE', name: 'Sierra Leone', nameFr: 'Sierra Leone', lon: -11.795, lat: 8.53, re: /\bsierra leone\b/i },
  { iso2: 'SN', iso3: 'SEN', name: 'Senegal', nameFr: 'Sénégal', lon: -14.51, lat: 14.354, re: /\bsenegal\b|\bsenegalese\b|\bdakar\b/i },
  { iso2: 'SO', iso3: 'SOM', name: 'Somalia', nameFr: 'Somalie', lon: 45.727, lat: 4.752, re: /\bsomalia\b|\bsomali\b|\bmogadishu\b/i },
  { iso2: 'SR', iso3: 'SUR', name: 'Suriname', nameFr: 'Suriname', lon: -55.911, lat: 4.12, re: /\bsuriname\b/i },
  { iso2: 'SS', iso3: 'SSD', name: 'South Sudan', nameFr: 'Soudan du Sud', lon: 30.199, lat: 7.293, re: /\bsouth sudan\b|\bjuba\b/i },
  { iso2: 'SV', iso3: 'SLV', name: 'El Salvador', nameFr: 'Salvador', lon: -88.873, lat: 13.726, re: /\bel salvador\b|\bsalvadoran\b|\bbukele\b/i },
  { iso2: 'SY', iso3: 'SYR', name: 'Syria', nameFr: 'Syrie', lon: 38.544, lat: 35.013, re: /\bsyria\b|\bsyrian\b|\bdamascus\b|\bassad\b/i },
  { iso2: 'SZ', iso3: 'SWZ', name: 'Eswatini', nameFr: 'Eswatini', lon: 31.395, lat: -26.49, re: /\beswatini\b/i },
  { iso2: 'TD', iso3: 'TCD', name: 'Chad', nameFr: 'Tchad', lon: 18.581, lat: 15.329, re: /\bchadian\b|\bn['’]djamena\b|\btchad\b/i },
  { iso2: 'TF', iso3: 'ATF', name: 'French Southern and Antarctic Lands', nameFr: 'Terres australes et antarctiques françaises', lon: 69.532, lat: -49.306, re: null },
  { iso2: 'TG', iso3: 'TGO', name: 'Togo', nameFr: 'Togo', lon: 0.996, lat: 8.44, re: /\btogo\b/i },
  { iso2: 'TH', iso3: 'THA', name: 'Thailand', nameFr: 'Thaïlande', lon: 101.006, lat: 15.017, re: /\bthailand\b|\bthai\b|\bbangkok\b/i },
  { iso2: 'TJ', iso3: 'TJK', name: 'Tajikistan', nameFr: 'Tadjikistan', lon: 71.034, lat: 38.583, re: /\btajikistan\b|\bdushanbe\b/i },
  { iso2: 'TL', iso3: 'TLS', name: 'East Timor', nameFr: 'Timor oriental', lon: 125.966, lat: -8.768, re: /\beast timor\b|\btimor oriental\b/i },
  { iso2: 'TM', iso3: 'TKM', name: 'Turkmenistan', nameFr: 'Turkménistan', lon: 59.275, lat: 39.091, re: /\bturkmenistan\b|\bashgabat\b/i },
  { iso2: 'TN', iso3: 'TUN', name: 'Tunisia', nameFr: 'Tunisie', lon: 9.535, lat: 34.173, re: /\btunisia\b/i },
  { iso2: 'TR', iso3: 'TUR', name: 'Turkey', nameFr: 'Turquie', lon: 35.392, lat: 38.991, re: /\bturkey\b|\bturkish\b|\bt[uü]rkiye\b|\bankara\b|\bistanbul\b|\berdogan\b/i },
  { iso2: 'TT', iso3: 'TTO', name: 'Trinidad and Tobago', nameFr: 'Trinité-et-Tobago', lon: -61.33, lat: 10.428, re: /\btrinidad and tobago\b|\btrinité-et-tobago\b/i },
  { iso2: 'TW', iso3: 'TWN', name: 'Taiwan', nameFr: 'Taïwan', lon: 120.975, lat: 23.741, re: /\btaiwan\b|\btaiwanese\b|\btaipei\b/i },
  { iso2: 'TZ', iso3: 'TZA', name: 'Tanzania', nameFr: 'Tanzanie', lon: 34.753, lat: -6.258, re: /\btanzania\b|\btanzanian\b|\bdodoma\b|\bdar es salaam\b/i },
  { iso2: 'UA', iso3: 'UKR', name: 'Ukraine', nameFr: 'Ukraine', lon: 31.229, lat: 49.149, re: /\bukraine\b|\bukrainian\b|\bkyiv\b|\bkiev\b|\bzelensky\b/i },
  { iso2: 'UG', iso3: 'UGA', name: 'Uganda', nameFr: 'Ouganda', lon: 32.358, lat: 1.295, re: /\buganda\b|\bugandan\b|\bkampala\b/i },
  { iso2: 'US', iso3: 'USA', name: 'United States', nameFr: 'États-Unis', lon: -99.06, lat: 39.502, re: /\bunited states\b|\bu\.s\.a\.?\b|\bu\.s\.(?!\w)\b|\bwhite house\b|\bpentagon\b|\bwall street\b|\bfederal reserve\b|\bfomc\b|\bfed\b/i },
  { iso2: 'UY', iso3: 'URY', name: 'Uruguay', nameFr: 'Uruguay', lon: -56.003, lat: -32.781, re: /\buruguay\b|\buruguayan\b|\bmontevideo\b/i },
  { iso2: 'UZ', iso3: 'UZB', name: 'Uzbekistan', nameFr: 'Ouzbékistan', lon: 63.204, lat: 41.749, re: /\buzbekistan\b|\buzbek\b|\btashkent\b/i },
  { iso2: 'VE', iso3: 'VEN', name: 'Venezuela', nameFr: 'Venezuela', lon: -66.164, lat: 7.162, re: /\bvenezuela\b|\bvenezuelan\b|\bcaracas\b|\bmaduro\b/i },
  { iso2: 'VN', iso3: 'VNM', name: 'Vietnam', nameFr: 'Viêt Nam', lon: 106.286, lat: 16.658, re: /\bvietnam\b|\bvietnamese\b|\bhanoi\b/i },
  { iso2: 'VU', iso3: 'VUT', name: 'Vanuatu', nameFr: 'Vanuatu', lon: 166.907, lat: -15.223, re: /\bvanuatu\b/i },
  { iso2: 'XK', iso3: '-99', name: 'Kosovo', nameFr: 'Kosovo', lon: 20.895, lat: 42.579, re: /\bkosovo\b|\bpristina\b/i },
  { iso2: 'YE', iso3: 'YEM', name: 'Yemen', nameFr: 'Yémen', lon: 47.535, lat: 15.913, re: /\byemen\b|\byemeni\b|\bhouthi\b|\bbab el-?mandeb\b/i },
  { iso2: 'ZA', iso3: 'ZAF', name: 'South Africa', nameFr: 'Afrique du Sud', lon: 25.117, lat: -28.962, re: /\bsouth africa\b/i },
  { iso2: 'ZM', iso3: 'ZMB', name: 'Zambia', nameFr: 'Zambie', lon: 27.728, lat: -13.395, re: /\bzambia\b|\bzambian\b|\blusaka\b/i },
  { iso2: 'ZW', iso3: 'ZWE', name: 'Zimbabwe', nameFr: 'Zimbabwe', lon: 29.789, lat: -18.907, re: /\bzimbabwe\b|\bzimbabwean\b|\bharare\b/i },
];

const BY_ISO2 = new Map(ROWS.map((r) => [r.iso2, r]));
const BY_ISO3 = new Map(ROWS.map((r) => [r.iso3, r]));

/** Longest pattern first so compound names beat their suffix. */
const DETECT = ROWS.filter((r) => r.re)
  .slice()
  .sort((a, b) => (b.re?.source.length ?? 0) - (a.re?.source.length ?? 0));

function toCountry(row: Row): Country {
  return { iso2: row.iso2, iso3: row.iso3, name: row.name, nameFr: row.nameFr, lon: row.lon, lat: row.lat };
}

export function allCountries(): Country[] {
  return ROWS.map(toCountry);
}

export function countryByIso2(iso2: string): Country | undefined {
  const row = BY_ISO2.get(iso2.toUpperCase());
  return row ? toCountry(row) : undefined;
}

export function countryByIso3(iso3: string): Country | undefined {
  const row = BY_ISO3.get(iso3.toUpperCase());
  return row ? toCountry(row) : undefined;
}

/** Bare ISO tokens used in headlines. Case-sensitive so "us" the pronoun does not fire. */
const ISO_TOKEN = /\b(US|UK|UAE|USA|DRC|GB)\b/g;
const ISO_ALIAS: Record<string, string> = { UK: "GB", UAE: "AE", USA: "US", DRC: "CD", US: "US", GB: "GB" };

export function countriesIn(title: string): Country[] {
  const hits: { iso2: string; index: number; length: number; country: Country }[] = [];

  for (const row of DETECT) {
    if (!row.re) continue;
    const m = row.re.exec(title);
    if (!m) continue;
    hits.push({ iso2: row.iso2, index: m.index, length: m[0].length, country: toCountry(row) });
  }

  ISO_TOKEN.lastIndex = 0;
  let tok: RegExpExecArray | null;
  while ((tok = ISO_TOKEN.exec(title))) {
    const code = ISO_ALIAS[tok[1]] ?? tok[1];
    const row = BY_ISO2.get(code);
    if (!row || hits.some((h) => h.iso2 === row.iso2)) continue;
    hits.push({ iso2: row.iso2, index: tok.index, length: tok[0].length, country: toCountry(row) });
  }

  const kept = hits.filter(
    (h, i) =>
      !hits.some(
        (o, j) =>
          j !== i &&
          o.length > h.length &&
          o.index <= h.index &&
          o.index + o.length >= h.index + h.length,
      ),
  );
  kept.sort((a, b) => a.index - b.index);
  const seenIso = new Set<string>();
  const out: Country[] = [];
  for (const h of kept) {
    if (seenIso.has(h.iso2)) continue;
    seenIso.add(h.iso2);
    out.push(h.country);
  }
  return out;
}
