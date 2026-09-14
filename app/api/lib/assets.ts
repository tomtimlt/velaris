/**
 * Shared asset catalogue: the single mapping from our display keys to Yahoo
 * Finance symbols. Consumed by Asset Overview, Seasonality, Asset Correlation
 * and DMX so every page names an instrument the same way.
 */

export type AssetClass = "forex" | "equities" | "commodities" | "crypto";

export type Asset = {
  key: string;
  label: string;
  symbol: string;
  klass: AssetClass;
  /**
   * Extra board instruments (country indices, mega-caps). Skipped by Trend,
   * Risk and the other universes so Yahoo is not asked for 40 symbols at once.
   */
  extra?: boolean;
  /** Equities split: listed index vs single-name stock. */
  bucket?: "index" | "stock";
};

const FX_PAIRS = [
  "AUDCAD",
  "AUDCHF",
  "AUDJPY",
  "AUDNZD",
  "AUDUSD",
  "CADCHF",
  "CADJPY",
  "CHFJPY",
  "EURAUD",
  "EURCAD",
  "EURCHF",
  "EURGBP",
  "EURJPY",
  "EURNZD",
  "EURUSD",
  "GBPAUD",
  "GBPCAD",
  "GBPCHF",
  "GBPJPY",
  "GBPNZD",
  "GBPUSD",
  "NZDCAD",
  "NZDCHF",
  "NZDJPY",
  "NZDUSD",
  "USDCAD",
  "USDCHF",
  "USDJPY",
] as const;

export const ASSETS: Asset[] = [
  ...FX_PAIRS.map(
    (p): Asset => ({ key: p, label: p, symbol: `${p}=X`, klass: "forex" }),
  ),
  { key: "SPX", label: "S&P 500", symbol: "^GSPC", klass: "equities", bucket: "index" },
  { key: "NDX", label: "Nasdaq", symbol: "^IXIC", klass: "equities", bucket: "index" },
  { key: "DJI", label: "Dow", symbol: "^DJI", klass: "equities", bucket: "index" },
  { key: "URTH", label: "MSCI World", symbol: "URTH", klass: "equities", bucket: "index" },
  { key: "CAC", label: "CAC 40", symbol: "^FCHI", klass: "equities", bucket: "index" },
  { key: "DAX", label: "DAX", symbol: "^GDAXI", klass: "equities", extra: true, bucket: "index" },
  { key: "FTSE", label: "FTSE 100", symbol: "^FTSE", klass: "equities", extra: true, bucket: "index" },
  { key: "N225", label: "Nikkei 225", symbol: "^N225", klass: "equities", extra: true, bucket: "index" },
  { key: "CSI300", label: "CSI 300", symbol: "000300.SS", klass: "equities", extra: true, bucket: "index" },
  { key: "SSEC", label: "SSE Composite", symbol: "000001.SS", klass: "equities", extra: true, bucket: "index" },
  { key: "HSI", label: "Hang Seng", symbol: "^HSI", klass: "equities", extra: true, bucket: "index" },
  { key: "SMI", label: "SMI", symbol: "^SSMI", klass: "equities", extra: true, bucket: "index" },
  { key: "IBEX", label: "IBEX 35", symbol: "^IBEX", klass: "equities", extra: true, bucket: "index" },
  { key: "MIB", label: "FTSE MIB", symbol: "FTSEMIB.MI", klass: "equities", extra: true, bucket: "index" },
  { key: "TSX", label: "S&P/TSX", symbol: "^GSPTSE", klass: "equities", extra: true, bucket: "index" },
  { key: "NIFTY", label: "Nifty 50", symbol: "^NSEI", klass: "equities", extra: true, bucket: "index" },
  { key: "SENSEX", label: "BSE Sensex", symbol: "^BSESN", klass: "equities", extra: true, bucket: "index" },
  { key: "NVDA", label: "NVIDIA", symbol: "NVDA", klass: "equities", extra: true, bucket: "stock" },
  { key: "MSFT", label: "Microsoft", symbol: "MSFT", klass: "equities", extra: true, bucket: "stock" },
  { key: "AAPL", label: "Apple", symbol: "AAPL", klass: "equities", extra: true, bucket: "stock" },
  { key: "AMZN", label: "Amazon", symbol: "AMZN", klass: "equities", extra: true, bucket: "stock" },
  { key: "GOOGL", label: "Alphabet", symbol: "GOOGL", klass: "equities", extra: true, bucket: "stock" },
  { key: "META", label: "Meta", symbol: "META", klass: "equities", extra: true, bucket: "stock" },
  { key: "TSM", label: "TSMC", symbol: "TSM", klass: "equities", extra: true, bucket: "stock" },
  { key: "AVGO", label: "Broadcom", symbol: "AVGO", klass: "equities", extra: true, bucket: "stock" },
  { key: "BRK", label: "Berkshire", symbol: "BRK-B", klass: "equities", extra: true, bucket: "stock" },
  { key: "LLY", label: "Eli Lilly", symbol: "LLY", klass: "equities", extra: true, bucket: "stock" },
  { key: "TSLA", label: "Tesla", symbol: "TSLA", klass: "equities", extra: true, bucket: "stock" },
  { key: "JPM", label: "JPMorgan", symbol: "JPM", klass: "equities", extra: true, bucket: "stock" },
  { key: "GOLD", label: "Gold", symbol: "GC=F", klass: "commodities" },
  { key: "WTI", label: "WTI", symbol: "CL=F", klass: "commodities" },
  { key: "NATGAS", label: "Nat Gas", symbol: "NG=F", klass: "commodities" },
  { key: "SILVER", label: "Silver", symbol: "SI=F", klass: "commodities" },
  { key: "PLATINUM", label: "Platinum", symbol: "PL=F", klass: "commodities" },
  { key: "BTC", label: "Bitcoin", symbol: "BTC-USD", klass: "crypto" },
  { key: "ETH", label: "Ethereum", symbol: "ETH-USD", klass: "crypto" },
  { key: "SOL", label: "Solana", symbol: "SOL-USD", klass: "crypto" },
  { key: "XRP", label: "XRP", symbol: "XRP-USD", klass: "crypto" },
  { key: "DOGE", label: "Dogecoin", symbol: "DOGE-USD", klass: "crypto" },
];

const BY_KEY = new Map(ASSETS.map((a) => [a.key, a]));

export function assetByKey(key: string): Asset | undefined {
  return BY_KEY.get(key);
}

/** Defensive validation for raw Yahoo symbols typed by the user. */
export const RAW_SYMBOL_RE = /^[A-Za-z0-9.\-^=:]{1,20}$/;

export type ResolvedSymbol = {
  key: string;
  label: string;
  symbol: string;
  klass: AssetClass | "other";
};

/**
 * Resolve a display key to a Yahoo symbol.
 *
 * Catalogue keys keep their existing mapping so every other page keeps working.
 * Any other key is treated as a raw Yahoo symbol, which opens the chart to the
 * whole Yahoo universe without breaking callers that depend on the catalogue.
 */
export function resolveSymbol(key: string): ResolvedSymbol {
  const asset = assetByKey(key);
  if (asset) {
    return { key: asset.key, label: asset.label, symbol: asset.symbol, klass: asset.klass };
  }
  return { key, label: key, symbol: key, klass: "other" };
}

export function assetsOf(klass: AssetClass, extras = false): Asset[] {
  return ASSETS.filter((a) => a.klass === klass && (extras || !a.extra));
}

export function coreAssets(): Asset[] {
  return ASSETS.filter((a) => !a.extra);
}

/** Asset Board panels: indices vs mega-caps, including extra listings. */
export function boardAssets(panel: AssetClass | "companies"): Asset[] {
  if (panel === "companies") return ASSETS.filter((a) => a.bucket === "stock");
  if (panel === "equities") {
    return assetsOf("equities", true).filter((a) => a.bucket !== "stock");
  }
  return assetsOf(panel, true);
}

/** Single currencies, for the strength/volatility index view. */
export const CURRENCIES = ["USD", "EUR", "JPY", "GBP", "CHF", "AUD", "CAD", "NZD"] as const;

/**
 * Yahoo range token for a window expressed in days.
 *
 * Intraday windows ask for five sessions rather than one: Yahoo's `1d` starts
 * at the session open, so a 24h equity view collapses to a couple of bars just
 * after the bell and to nothing before it. Pulling 5d and letting the caller
 * trim to the last 24h keeps the window genuinely rolling.
 */
export function rangeToken(days: number, intraday = false): string {
  if (intraday) return "5d";
  if (days <= 1) return "1d";
  if (days <= 7) return "1mo"; // 5d omits enough sessions to break a 7d window
  if (days <= 31) return "3mo";
  if (days <= 93) return "6mo";
  if (days <= 186) return "1y";
  if (days <= 380) return "2y";
  return "5y";
}

export const WINDOW_DAYS: Record<string, number> = {
  "24H": 1,
  "7D": 7,
  "30D": 30,
  "90D": 90,
  "6M": 186,
  "1Y": 365,
  "2Y": 730,
  "5Y": 1825,
};

/** Catalogue rows for pickers — key, display label, and asset class. */
export function assetOptions(): { key: string; label: string; klass: AssetClass }[] {
  return ASSETS.filter((a) => !a.extra).map((a) => ({ key: a.key, label: a.label, klass: a.klass }));
}

/** Ranges shorter than a day are plotted from intraday bars, not daily closes. */
export function isIntraday(range: string): boolean {
  return (WINDOW_DAYS[range] ?? 30) <= 1;
}
