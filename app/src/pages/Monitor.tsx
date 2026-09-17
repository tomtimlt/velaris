import { useCallback, useMemo, useState } from "react";
import "flag-icons/css/flag-icons.min.css";
import { trpc } from "@/providers/trpc";
import { pausedOnError, useLocalState } from "@/components/macro/hooks";
import MapCanvas from "@/components/monitor/MapCanvas";
import TopBar from "@/components/monitor/TopBar";
import LayerGrid from "@/components/monitor/LayerGrid";
import FxTape from "@/components/monitor/FxTape";
import FilterPanel from "@/components/monitor/FilterPanel";
import CountryCards, { NewsCard } from "@/components/monitor/CountryCard";
import {
  ArcCard,
  MilCard,
  PmCard,
  QuakeCard,
  TradeCard,
  ZoneCard,
  type TradeView,
} from "@/components/monitor/InfoCard";
import SidePanel, { PanelSwitcher } from "@/components/monitor/SidePanel";
import MapLegend from "@/components/monitor/MapLegend";
import MapStatus, { type LayerHealth } from "@/components/monitor/MapStatus";
import { useQuakeLayer } from "@/components/monitor/layers/useQuakeLayer";
import { useMilLayer } from "@/components/monitor/layers/useMilLayer";
import { useNewsLayer } from "@/components/monitor/layers/useNewsLayer";
import { usePmLayer } from "@/components/monitor/layers/usePmLayer";
import { usePopLayer } from "@/components/monitor/layers/usePopLayer";
import { useZoneLayer } from "@/components/monitor/layers/useZoneLayer";
import {
  useTradeLayer,
  type TradeFocus,
} from "@/components/monitor/layers/useTradeLayer";
import {
  type CountryOverview,
  type Importance,
  type InfoSelection,
  type LiveLayerId,
  type Projection,
  type SidePanelId,
  type TradeCorridor,
  type TradePartner,
} from "@/components/monitor/shared";

const ALL_IMP: Importance[] = ["critical", "high", "medium", "low", "info"];

/** News and the tape only — every other calque is the user's call. */
const DEFAULT_LAYERS: Record<LiveLayerId, boolean> = {
  seis: false,
  ais: false,
  mil: false,
  zone: false,
  pm: false,
  trade: false,
  pop: false,
  power: false,
  news: true,
  live: false,
  ticker: true,
};

function resolveTrade(
  id: string,
  data:
    | {
        year: number;
        corridors: TradeCorridor[];
        byCountry: Record<
          string,
          { name: string; lon: number; lat: number; partners: TradePartner[] }
        >;
      }
    | undefined
): TradeView | null {
  if (!data) return null;
  const [from, to] = id.split("->");
  if (!from || !to) return null;
  const nameOf = (iso: string) =>
    data.byCountry[iso]?.name ??
    data.corridors.find(c => c.from === iso)?.fromName ??
    data.corridors.find(c => c.to === iso)?.toName ??
    iso;
  const hit = data.corridors.find(c => c.id === id);
  if (hit) {
    return {
      from,
      to,
      fromName: hit.fromName,
      toName: hit.toName,
      fromExports: hit.value,
      toExports: hit.reverseValue,
      year: hit.year,
    };
  }
  const fromP = data.byCountry[from]?.partners.find(p => p.iso2 === to);
  const toP = data.byCountry[to]?.partners.find(p => p.iso2 === from);
  const fromExports = fromP?.exportValue ?? toP?.importValue ?? null;
  const toExports = toP?.exportValue ?? fromP?.importValue ?? null;
  if (fromExports == null && toExports == null) return null;
  return {
    from,
    to,
    fromName: nameOf(from),
    toName: nameOf(to),
    fromExports,
    toExports,
    year: data.year,
  };
}

function LayerHost({
  layers,
  quakes,
  flights,
  points,
  arcs,
  zones,
  events,
  population,
  tradeFocuses,
  onInfo,
}: {
  layers: Record<LiveLayerId, boolean>;
  quakes: Parameters<typeof useQuakeLayer>[1];
  flights: Parameters<typeof useMilLayer>[1];
  points: Parameters<typeof useNewsLayer>[1];
  arcs: Parameters<typeof useNewsLayer>[2];
  zones: Parameters<typeof useZoneLayer>[1];
  events: Parameters<typeof usePmLayer>[1];
  population: Parameters<typeof usePopLayer>[1];
  tradeFocuses: TradeFocus[];
  onInfo: (s: InfoSelection) => void;
}) {
  const selectQuake = useCallback(
    (id: string) => onInfo({ kind: "quake", id }),
    [onInfo]
  );
  const selectMil = useCallback(
    (id: string) => onInfo({ kind: "mil", id }),
    [onInfo]
  );
  const selectArc = useCallback(
    (id: string) => onInfo({ kind: "news-arc", id }),
    [onInfo]
  );
  const selectNewsPoint = useCallback(
    (id: string) => onInfo({ kind: "news-point", id }),
    [onInfo]
  );
  const selectZone = useCallback(
    (id: string) => onInfo({ kind: "zone", id }),
    [onInfo]
  );
  const selectTrade = useCallback(
    (id: string) => onInfo({ kind: "trade", id }),
    [onInfo]
  );
  useQuakeLayer(layers.seis, quakes, selectQuake);
  useMilLayer(layers.mil, flights, selectMil);
  useNewsLayer(layers.news, points, arcs, selectArc, selectNewsPoint);
  usePmLayer(layers.pm, events);
  useZoneLayer(layers.zone, zones, selectZone);
  usePopLayer(layers.pop, population);
  useTradeLayer(layers.trade, tradeFocuses, selectTrade);
  return null;
}

export default function Monitor() {
  const [projection, setProjection] = useLocalState<Projection>(
    "macro:monitor:proj",
    "flat"
  );
  const [layers, setLayers] = useLocalState<Record<LiveLayerId, boolean>>(
    "macro:monitor:layers-v4",
    DEFAULT_LAYERS
  );
  const [panel, setPanel] = useState<SidePanelId | null>(null);
  const [importance, setImportance] = useLocalState<Importance[]>(
    "macro:monitor:imp",
    ALL_IMP
  );
  const [windowHours, setWindowHours] = useLocalState<1 | 6 | 12 | 24>(
    "macro:monitor:window",
    24
  );
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);
  const [lockedIsos, setLockedIsos] = useState<string[]>([]);
  const [info, setInfo] = useState<InfoSelection | null>(null);
  const [selectedPmId, setSelectedPmId] = useState<string | null>(null);

  const quakesQ = trpc.monitor.quakes.useQuery(undefined, {
    refetchInterval: pausedOnError(5 * 60_000),
    enabled: layers.seis,
  });
  const milQ = trpc.monitor.milFlights.useQuery(undefined, {
    refetchInterval: pausedOnError(30_000),
    enabled: layers.mil,
  });
  const newsQ = trpc.monitor.news.useQuery(
    { windowHours, importance },
    {
      refetchInterval: pausedOnError(30_000),
      enabled: layers.news || panel === "feed",
    }
  );
  const zonesQ = trpc.monitor.zones.useQuery(undefined, {
    refetchInterval: pausedOnError(2 * 60_000),
    enabled: layers.zone || panel === "desk",
  });
  const pmQ = trpc.monitor.pm.useQuery(undefined, {
    refetchInterval: pausedOnError(2 * 60_000),
    enabled: layers.pm || panel === "pm",
  });
  const countryQ = trpc.monitor.countryLayer.useQuery(undefined, {
    refetchInterval: pausedOnError(24 * 60 * 60_000),
  });
  const tapeQ = trpc.monitor.tape.useQuery(undefined, {
    refetchInterval: pausedOnError(30_000),
    enabled: layers.ticker,
  });
  const tradeQ = trpc.monitor.trade.useQuery(undefined, {
    refetchInterval: pausedOnError(24 * 60 * 60_000),
    enabled: layers.trade,
  });

  const toggleLayer = (id: LiveLayerId) =>
    setLayers(prev => ({ ...prev, [id]: !prev[id] }));

  const pmEvents = pmQ.data?.events;

  // A market polygon is painted on top of its country but never swallows the
  // click: selecting the country opens the country card, and hands over the
  // market that sits on it when there is one.
  const onCountryClick = useCallback(
    (iso2: string, additive: boolean) => {
      const market = layers.pm
        ? pmEvents?.find(ev => ev.countries.some(c => c.iso2 === iso2))
        : undefined;
      setInfo(market ? { kind: "pm", id: market.id } : null);
      if (market) setSelectedPmId(market.id);
      setLockedIsos(cur => {
        if (additive)
          return cur.includes(iso2)
            ? cur.filter(x => x !== iso2)
            : [...cur, iso2];
        if (cur.length === 1 && cur[0] === iso2) return [];
        return [iso2];
      });
    },
    [layers.pm, pmEvents]
  );

  const onVoid = useCallback(() => {
    setLockedIsos([]);
    setHoveredIso(null);
    setInfo(null);
  }, []);

  const onInfo = useCallback((s: InfoSelection) => {
    setInfo(s);
    if (s.kind === "pm") setSelectedPmId(s.id);
  }, []);

  const overviewByIso = useMemo(() => {
    const m = new Map<string, CountryOverview>();
    for (const o of countryQ.data?.overviews ?? []) m.set(o.iso2, o);
    return m;
  }, [countryQ.data]);

  const overviewOf = useCallback(
    (iso: string | null) => (iso ? (overviewByIso.get(iso) ?? null) : null),
    [overviewByIso]
  );

  const newsFor = useCallback(
    (iso: string | null) => {
      if (!iso) return null;
      const articles = (newsQ.data?.articles ?? []).filter(
        a => a.originIso2 === iso || a.mentionIso2.includes(iso)
      );
      const name =
        overviewByIso.get(iso)?.name ??
        newsQ.data?.points.find(p => p.iso2 === iso)?.name ??
        iso;
      return { iso2: iso, name, articles };
    },
    [newsQ.data, overviewByIso]
  );

  const tradeFocuses = useMemo((): TradeFocus[] => {
    const byCountry = tradeQ.data?.byCountry;
    if (!byCountry) return [];
    const of = (iso: string): TradeFocus | null => {
      const e = byCountry[iso];
      return e
        ? { iso2: iso, lon: e.lon, lat: e.lat, partners: e.partners }
        : null;
    };
    const pinned = lockedIsos.map(of).filter((x): x is TradeFocus => x != null);
    if (pinned.length > 0) return pinned;
    const preview = hoveredIso ? of(hoveredIso) : null;
    return preview ? [preview] : [];
  }, [tradeQ.data, lockedIsos, hoveredIso]);

  const infoNode = useMemo(() => {
    if (!info) return null;
    if (info.kind === "quake") {
      const q = quakesQ.data?.quakes.find(x => x.id === info.id);
      return q ? <QuakeCard q={q} onClose={() => setInfo(null)} /> : null;
    }
    if (info.kind === "mil") {
      const f = milQ.data?.flights.find(x => x.hex === info.id);
      return f ? <MilCard f={f} onClose={() => setInfo(null)} /> : null;
    }
    if (info.kind === "news-arc") {
      const a = newsQ.data?.arcs.find(x => `${x.from}->${x.to}` === info.id);
      return a ? <ArcCard arc={a} onClose={() => setInfo(null)} /> : null;
    }
    if (info.kind === "news-point") {
      const n = newsFor(info.id);
      return n ? (
        <NewsCard
          name={n.name}
          iso2={n.iso2}
          articles={n.articles}
          locked
          onClose={() => setInfo(null)}
        />
      ) : null;
    }
    if (info.kind === "zone") {
      const z = zonesQ.data?.zones.find(x => x.id === info.id);
      return z ? <ZoneCard z={z} onClose={() => setInfo(null)} /> : null;
    }
    if (info.kind === "pm") {
      const ev = pmQ.data?.events.find(x => x.id === info.id);
      return ev ? (
        <PmCard
          ev={ev}
          source={pmQ.data?.source}
          onClose={() => setInfo(null)}
        />
      ) : null;
    }
    if (info.kind === "trade") {
      const t = resolveTrade(info.id, tradeQ.data);
      return t ? <TradeCard t={t} onClose={() => setInfo(null)} /> : null;
    }
    return null;
  }, [
    info,
    quakesQ.data,
    milQ.data,
    newsQ.data,
    zonesQ.data,
    tradeQ.data,
    pmQ.data,
    newsFor,
  ]);

  const cardsRight = panel ? "right-[312px]" : "right-3";

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg-app text-text-primary">
      <TopBar
        projection={projection}
        onProjection={setProjection}
        layerGrid={<LayerGrid active={layers} onToggle={toggleLayer} />}
        panelSwitcher={<PanelSwitcher open={panel} onOpen={setPanel} />}
      />

      <div className="relative min-h-0 flex-1">
        <MapCanvas
          projection={projection}
          hoveredIso={hoveredIso}
          lockedIsos={lockedIsos}
          onCountryHover={setHoveredIso}
          onCountryClick={onCountryClick}
          onVoidClick={onVoid}
        >
          <LayerHost
            layers={layers}
            quakes={quakesQ.data?.quakes}
            flights={milQ.data?.flights}
            points={newsQ.data?.points}
            arcs={newsQ.data?.arcs}
            zones={zonesQ.data?.zones}
            events={pmQ.data?.events}
            population={countryQ.data?.population}
            tradeFocuses={tradeFocuses}
            onInfo={onInfo}
          />
        </MapCanvas>

        <FilterPanel
          newsOn={layers.news}
          importance={importance}
          onImportance={setImportance}
          windowHours={windowHours}
          onWindow={setWindowHours}
          updatedAt={newsQ.data?.updatedAt}
        />

        <div
          className={`pointer-events-none absolute top-3 ${cardsRight} z-10 flex flex-col gap-2`}
        >
          {infoNode && <div className="pointer-events-auto">{infoNode}</div>}
          <CountryCards
            hover={overviewOf(hoveredIso)}
            locked={lockedIsos
              .map(iso => overviewOf(iso))
              .filter((o): o is NonNullable<typeof o> => o != null)}
            lockedNews={lockedIsos
              .map(iso => newsFor(iso))
              .filter((n): n is NonNullable<typeof n> => n != null)}
            onUnlock={iso => setLockedIsos(cur => cur.filter(x => x !== iso))}
          />
        </div>

        <MapLegend layers={layers} />
        <MapStatus
          layers={
            [
              layers.seis && {
                id: "seis" as const,
                label: "SEIS",
                loading: quakesQ.isLoading && !quakesQ.data,
                error: quakesQ.isError && !quakesQ.data,
                stale: quakesQ.data?.stale,
                updatedAt: quakesQ.data?.updatedAt,
                attribution: "USGS",
                onRetry: () => quakesQ.refetch(),
              },
              layers.mil && {
                id: "mil" as const,
                label: "MIL",
                loading: milQ.isLoading && !milQ.data,
                error: milQ.isError && !milQ.data,
                stale: milQ.data?.stale,
                updatedAt: milQ.data?.updatedAt,
                attribution: "adsb.lol",
                onRetry: () => milQ.refetch(),
              },
              layers.news && {
                id: "news" as const,
                label: "NEWS",
                loading: newsQ.isLoading && !newsQ.data,
                error: newsQ.isError && !newsQ.data,
                stale: newsQ.data?.stale,
                updatedAt: newsQ.data?.updatedAt,
                onRetry: () => newsQ.refetch(),
              },
              layers.zone && {
                id: "zone" as const,
                label: "ZONE",
                loading: zonesQ.isLoading && !zonesQ.data,
                error: zonesQ.isError && !zonesQ.data,
                stale: zonesQ.data?.stale,
                updatedAt: zonesQ.data?.updatedAt,
                onRetry: () => zonesQ.refetch(),
              },
              layers.pm && {
                id: "pm" as const,
                label: "PM",
                loading: pmQ.isLoading && !pmQ.data,
                error: pmQ.isError && !pmQ.data,
                stale: pmQ.data?.stale,
                updatedAt: pmQ.data?.updatedAt,
                attribution:
                  pmQ.data?.source === "kalshi" ? "Kalshi" : "Polymarket",
                onRetry: () => pmQ.refetch(),
              },
              layers.trade && {
                id: "trade" as const,
                label: "TRADE",
                loading: tradeQ.isLoading && !tradeQ.data,
                error: tradeQ.isError && !tradeQ.data,
                stale: tradeQ.data?.stale,
                updatedAt: tradeQ.data?.updatedAt,
                attribution: "OEC / CEPII",
                onRetry: () => tradeQ.refetch(),
              },
              layers.pop && {
                id: "pop" as const,
                label: "POP",
                loading: countryQ.isLoading && !countryQ.data,
                error: countryQ.isError && !countryQ.data,
                stale: countryQ.data?.stale,
                updatedAt: countryQ.data?.updatedAt,
                attribution: "World Bank",
                onRetry: () => countryQ.refetch(),
              },
            ].filter(Boolean) as LayerHealth[]
          }
        />

        {panel && (
          <div className="absolute inset-y-0 right-0 z-20">
            <SidePanel
              id={panel}
              articles={newsQ.data?.articles ?? []}
              zones={zonesQ.data?.zones ?? []}
              events={pmQ.data?.events ?? []}
              selectedPmId={selectedPmId}
              onSelectPm={setSelectedPmId}
              pmSource={pmQ.data?.source}
            />
          </div>
        )}
      </div>

      {layers.ticker && (
        <FxTape
          quotes={tapeQ.data?.quotes ?? []}
          live={!tapeQ.isError && (tapeQ.data?.quotes.length ?? 0) > 0}
        />
      )}
    </div>
  );
}
