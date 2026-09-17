import { useEffect, useRef, useState } from "react";
import { pausedOnError } from "@/components/macro/hooks";
import { cn } from "@/lib/utils";
import { trpc } from "@/providers/trpc";

export interface TickerHeadline {
  text: string;
  url?: string;
  urgent?: boolean;
}

interface NewsTickerProps {
  headlines?: TickerHeadline[];
  className?: string;
}

const PLACEHOLDER_HEADLINES: TickerHeadline[] = [
  { text: "Connecting to news feed…" },
];
const FALLBACK_HEADLINES: TickerHeadline[] = [
  { text: "Feed unavailable — retrying" },
];

/** Marquee speed in px/s (design.md §5.3). */
const SPEED_PX_PER_S = 60;

/**
 * News ticker (32px) — design.md §5.3.
 * Infinite CSS marquee, pauses on hover, ~60px/s, seamless loop.
 * Headlines come from trpc.market.news (60s poll); falls back to a static
 * line while connecting or when the feed fails.
 */
export default function NewsTicker({
  headlines: headlinesProp,
  className,
}: NewsTickerProps) {
  const news = trpc.market.news.useQuery(undefined, {
    refetchInterval: pausedOnError(60_000),
  });
  const live: TickerHeadline[] | undefined = news.data?.items.map(item => ({
    text: item.title,
    url: item.url,
    urgent: item.urgent,
  }));
  const headlines =
    headlinesProp ??
    (live && live.length > 0
      ? live
      : news.isError
        ? FALLBACK_HEADLINES
        : PLACEHOLDER_HEADLINES);

  const trackRef = useRef<HTMLDivElement>(null);
  const [duration, setDuration] = useState(30);

  // Measure half the track width (one copy of the sequence) to derive the
  // animation duration at a constant ~60px/s speed.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const half = el.scrollWidth / 2;
      if (half > 0) setDuration(Math.max(half / SPEED_PX_PER_S, 5));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [headlines]);

  const sequence = (keyPrefix: string) => (
    <div
      className="flex shrink-0 flex-nowrap items-center whitespace-nowrap"
      aria-hidden={keyPrefix === "b"}
    >
      {headlines.map((h, i) => {
        const content = (
          <>
            {h.urgent && (
              <span className="mr-2 rounded-sm border border-down/40 bg-down/15 px-1.5 py-px text-[9px] font-bold uppercase tracking-[0.12em] text-down">
                Breaking
              </span>
            )}
            <span className="text-[12px] text-text-primary">{h.text}</span>
          </>
        );
        return (
          <div
            key={`${keyPrefix}-${i}`}
            className="inline-flex shrink-0 items-center whitespace-nowrap"
          >
            {h.url ? (
              <a
                href={h.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center whitespace-nowrap hover:underline"
              >
                {content}
              </a>
            ) : (
              <span className="inline-flex items-center whitespace-nowrap">
                {content}
              </span>
            )}
            <span className="mx-6 block h-1 w-1 shrink-0 rotate-45 bg-accent/40" />
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      className={cn(
        "flex h-8 shrink-0 items-stretch rounded-none border-b border-border ui-glass-soft",
        className
      )}
    >
      <div className="flex shrink-0 items-center border-r border-border px-3">
        <span className="text-[9px] font-bold tracking-[0.18em] text-accent">
          News
        </span>
      </div>

      {/* Marquee viewport */}
      <div className="ticker-viewport relative flex min-w-0 flex-1 items-center overflow-hidden whitespace-nowrap">
        <div
          ref={trackRef}
          className="ticker-track"
          style={{ animationDuration: `${duration}s` }}
        >
          {sequence("a")}
          {sequence("b")}
        </div>
      </div>
    </div>
  );
}
