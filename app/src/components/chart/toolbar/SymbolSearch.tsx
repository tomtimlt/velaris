/**
 * Symbol search modal.
 *
 * Inspired by CommandPalette: keyboard-navigable list mixing the local
 * catalogue with Yahoo Finance search results.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDebounced, useLocalState } from "@/components/macro/hooks";
import { trpc } from "@/providers/trpc";
import Tag from "@/components/macro/primitives/Tag";

export type SymbolPick = { symbol: string; label: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (pick: SymbolPick) => void;
};

export default function SymbolSearch({ open, onOpenChange, onPick }: Props) {
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query, 250);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const [recent, setRecent] = useLocalState<SymbolPick[]>("macro:chart:recent-symbols", []);

  const assets = trpc.chart.assets.useQuery(undefined, { staleTime: 60 * 60_000 });
  const search = trpc.chart.search.useQuery(
    { q: debounced },
    { enabled: debounced.length >= 1, staleTime: 30 * 60_000 },
  );

  const yahooHits = useMemo(() => search.data?.results ?? [], [search.data]);

  const catalogue = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (assets.data?.assets ?? [])
      .filter((a) => a.key.toLowerCase().includes(q) || a.label.toLowerCase().includes(q))
      .slice(0, 12);
  }, [assets.data, query]);

  const rows = useMemo(() => {
    const out: { id: string; section: string; node: React.ReactNode; pick: SymbolPick }[] = [];
    if (!query.trim()) {
      for (const r of recent.slice(0, 12)) {
        out.push({
          id: `recent-${r.symbol}`,
          section: "Recent",
          node: <SymbolRow symbol={r.symbol} name={r.label} />,
          pick: r,
        });
      }
    }
    for (const a of catalogue) {
      out.push({
        id: `cat-${a.key}`,
        section: "Catalogue",
        node: <SymbolRow symbol={a.key} name={a.label} tag={a.klass} />,
        pick: { symbol: a.key, label: a.label },
      });
    }
    for (const h of yahooHits) {
      out.push({
        id: `yahoo-${h.symbol}`,
        section: "Yahoo",
        node: <SymbolRow symbol={h.symbol} name={h.name} tag={h.type} exchange={h.exchange} />,
        pick: { symbol: h.symbol, label: h.name || h.symbol },
      });
    }
    return out;
  }, [catalogue, yahooHits, recent, query]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const close = () => {
    setQuery("");
    onOpenChange(false);
  };

  const pick = (p: SymbolPick) => {
    onPick(p);
    setRecent((prev) => {
      const next = prev.filter((x) => x.symbol !== p.symbol);
      next.unshift(p);
      return next.slice(0, 12);
    });
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const row = rows[active];
      if (row) pick(row.pick);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(v: boolean) => (v ? onOpenChange(true) : close())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
        <Dialog.Content
          onKeyDown={onKeyDown}
          className="fixed left-1/2 top-[15%] z-50 flex max-h-[65vh] w-[min(560px,92vw)] -translate-x-1/2 flex-col overflow-hidden rounded-xl ui-glass"
        >
          <Dialog.Title className="sr-only">Symbol search</Dialog.Title>
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
            <Search size={16} strokeWidth={1.75} className="shrink-0 text-text-muted" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              placeholder="Search ticker or company"
              className="min-w-0 flex-1 bg-transparent text-[14px] text-text-primary outline-none placeholder:text-text-muted"
            />
          </div>
          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto py-1">
            {rows.length === 0 && <div className="px-3 py-4 text-body text-text-secondary">No match.</div>}
            {rows.map((row, i) => (
              <button
                key={row.id}
                type="button"
                data-active={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(row.pick)}
                className={cn(
                  "flex h-9 w-full items-center gap-2 rounded-md px-3 text-left transition-colors duration-100",
                  i === active ? "bg-accent/15 text-text-primary" : "text-text-secondary",
                )}
              >
                {row.node}
              </button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SymbolRow({
  symbol,
  name,
  tag,
  exchange,
}: {
  symbol: string;
  name: string;
  tag?: string;
  exchange?: string;
}) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate font-mono font-semibold text-text-primary">{symbol}</span>
      <span className="truncate text-body text-text-secondary">{name}</span>
      {tag && <Tag tone="neutral">{tag}</Tag>}
      {exchange && <span className="text-mono-sm text-text-muted">{exchange}</span>}
    </>
  );
}
