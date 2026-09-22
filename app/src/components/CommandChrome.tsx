import {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Search,
  TowerControl,
  SatelliteDish,
  Menu,
  X,
  Orbit,
  RadioTower,
  CircleGauge,
  Microscope,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import {
  navSections,
  chromeIndicatorKey,
  pageTitleForPath,
  type NavItem,
  type NavSection,
} from "@/lib/nav";
import { useProMode } from "@/lib/proMode";
import { cn } from "@/lib/utils";
import AlertBell from "@/components/AlertBell";
import PresetMenu from "@/components/PresetMenu";
import ThemeToggle from "@/components/ThemeToggle";
import BrandMark, { BRAND_NAME } from "@/components/BrandMark";
import { useLocalState } from "@/components/macro/hooks";
import { usePresets } from "@/lib/presets";

const GROUP_ICON: Record<string, LucideIcon> = {
  COMMAND: Orbit,
  FLOWS: RadioTower,
  EXPOSURE: CircleGauge,
  RESEARCH: Microscope,
  SIGNALS: Sparkles,
};

interface SessionCity {
  label: string;
  timeZone: string;
}

const SESSION_CITIES: SessionCity[] = [
  { label: "PAR", timeZone: "Europe/Paris" },
  { label: "LON", timeZone: "Europe/London" },
  { label: "NYC", timeZone: "America/New_York" },
  { label: "TYO", timeZone: "Asia/Tokyo" },
];

type SessionState = "open" | "pre" | "closed";

const timeFormatters = new Map<string, Intl.DateTimeFormat>();
const dayFormatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(
  map: Map<string, Intl.DateTimeFormat>,
  timeZone: string,
  options: Intl.DateTimeFormatOptions
) {
  let fmt = map.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-GB", { timeZone, ...options });
    map.set(timeZone, fmt);
  }
  return fmt;
}

function localTime(timeZone: string, date: Date): string {
  return formatterFor(timeFormatters, timeZone, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function localHourAndDay(
  timeZone: string,
  date: Date
): { hour: number; weekday: string } {
  const parts = formatterFor(dayFormatters, timeZone, {
    hour: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date);
  const hour = Number(parts.find(p => p.type === "hour")?.value ?? "0") % 24;
  const weekday = parts.find(p => p.type === "weekday")?.value ?? "";
  return { hour, weekday };
}

function sessionState(timeZone: string, date: Date): SessionState {
  const { hour, weekday } = localHourAndDay(timeZone, date);
  if (weekday === "Sat" || weekday === "Sun") return "closed";
  if (hour >= 8 && hour < 17) return "open";
  if (hour === 7 || hour === 17) return "pre";
  return "closed";
}

const SESSION_DOT: Record<SessionState, string> = {
  open: "bg-up",
  pre: "bg-warn",
  closed: "bg-text-disabled",
};

const spring = {
  type: "spring" as const,
  stiffness: 480,
  damping: 36,
  mass: 0.9,
};

function SlidingAccent({
  anchor,
  reduce,
}: {
  anchor: HTMLElement | null;
  reduce: boolean | null;
}) {
  const [box, setBox] = useState({ x: 0, width: 0, shown: false });

  useLayoutEffect(() => {
    if (!anchor) {
      setBox(current =>
        current.shown ? { ...current, shown: false } : current
      );
      return;
    }
    const sync = () => {
      setBox({
        x: anchor.offsetLeft,
        width: anchor.offsetWidth,
        shown: true,
      });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(anchor);
    window.addEventListener("resize", sync);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, [anchor]);

  return (
    <motion.span
      aria-hidden
      className="chrome-para-thumb pointer-events-none absolute inset-y-1 rounded-none bg-accent-solid"
      style={{ originX: 0 }}
      initial={false}
      animate={{
        x: box.x,
        width: box.width,
        opacity: box.shown ? 1 : 0,
      }}
      transition={reduce ? { duration: 0 } : spring}
    />
  );
}

function visibleSections(hidden: Set<string>, proEnabled: boolean): NavSection[] {
  return navSections(proEnabled)
    .map(section => ({
      ...section,
      items: section.items.filter(item => !hidden.has(item.path)),
    }))
    .filter(section => section.items.length > 0);
}

function sectionForPath(
  sections: NavSection[],
  pathname: string
): string | null {
  const hit = sections.find(section =>
    section.items.some(item =>
      item.path === "/" ? pathname === "/" : pathname === item.path
    )
  );
  return hit?.title ?? null;
}

function DestinationChip({
  item,
  compact,
  onPick,
}: {
  item: NavItem;
  compact?: boolean;
  onPick?: () => void;
}) {
  return (
    <NavLink
      to={item.path}
      end={item.path === "/"}
      onClick={onPick}
      className={({ isActive }) =>
        cn(
          "group relative flex items-center gap-1.5 rounded-full border px-2.5 text-label-sm transition-[color,background,border,transform] duration-150",
          compact ? "h-9" : "h-8",
          isActive
            ? "border-transparent bg-accent-solid text-white"
            : "border-border bg-bg-input/60 text-text-secondary hover:border-accent/40 hover:text-text-primary"
        )
      }
    >
      <item.icon size={13} strokeWidth={2} className="shrink-0" />
      <span className="truncate">{item.label}</span>
    </NavLink>
  );
}

const ConstellationTray = forwardRef<
  HTMLDivElement,
  {
    section: NavSection;
    reduce: boolean | null;
    onPick?: () => void;
  }
>(function ConstellationTray({ section, reduce, onPick }, ref) {
  return (
    <motion.div
      ref={ref}
      id="command-constellation"
      initial={reduce ? false : { height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
      transition={
        reduce
          ? { duration: 0.12 }
          : { type: "spring", stiffness: 380, damping: 34 }
      }
      className="overflow-hidden"
    >
      <div className="flex flex-wrap items-center gap-1.5 px-3 pb-3 pt-2">
        {section.items.map((item, i) => (
          <motion.div
            key={item.path}
            initial={reduce ? false : { y: 8, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={
              reduce
                ? { duration: 0 }
                : {
                    type: "spring",
                    stiffness: 520,
                    damping: 32,
                    delay: i * 0.028,
                  }
            }
            whileHover={reduce ? undefined : { y: -2 }}
          >
            <DestinationChip item={item} onPick={onPick} />
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
});

export default function CommandChrome() {
  const location = useLocation();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const title = pageTitleForPath(location.pathname);
  const { hidden } = usePresets();
  const [proMode, setProMode] = useProMode();
  const sections = visibleSections(hidden, proMode);
  const currentGroup = sectionForPath(sections, location.pathname);

  const [lastTerminal, setLastTerminal] = useLocalState(
    "nav:last-terminal",
    "/"
  );
  const [now, setNow] = useState(() => new Date());
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [hoverGroup, setHoverGroup] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState<string | null>(null);
  const closeTimer = useRef<number>(0);
  const hoverOpened = useRef<string | null>(null);
  const openRef = useRef<string | null>(null);
  const navAnchors = useRef(new Map<string, HTMLButtonElement>());
  const terminalBtn = useRef<HTMLButtonElement>(null);
  const monitorBtn = useRef<HTMLButtonElement>(null);
  const [navAnchor, setNavAnchor] = useState<HTMLButtonElement | null>(null);
  const [modeAnchor, setModeAnchor] = useState<HTMLButtonElement | null>(null);
  const onMonitor = location.pathname === "/monitor";
  const indicatedGroup = chromeIndicatorKey(
    hoverGroup,
    openGroup,
    currentGroup
  );

  useEffect(() => {
    if (location.pathname !== "/monitor")
      setLastTerminal(location.pathname || "/");
  }, [location.pathname, setLastTerminal]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setOpenGroup(null);
    openRef.current = null;
    setHoverGroup(null);
    setPinned(false);
    setMobileOpen(false);
  }, [location.pathname]);

  useLayoutEffect(() => {
    const next = indicatedGroup
      ? (navAnchors.current.get(indicatedGroup) ?? null)
      : null;
    setNavAnchor(prev => (prev === next ? prev : next));
  }, [indicatedGroup, sections]);

  useLayoutEffect(() => {
    const next = onMonitor ? monitorBtn.current : terminalBtn.current;
    setModeAnchor(prev => (prev === next ? prev : next));
  }, [onMonitor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenGroup(null);
        openRef.current = null;
        setHoverGroup(null);
        setPinned(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const goTerminal = () => {
    const to = lastTerminal && lastTerminal !== "/monitor" ? lastTerminal : "/";
    navigate(to);
  };

  const utcTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(now);

  const openPalette = () =>
    window.dispatchEvent(new CustomEvent("macro:open-palette"));

  const cancelClose = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
  };

  const scheduleClose = () => {
    if (pinned) return;
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      openRef.current = null;
      setOpenGroup(null);
      setHoverGroup(null);
    }, 180);
  };

  const revealGroup = (name: string) => {
    if (pinned) return;
    cancelClose();
    hoverOpened.current = name;
    openRef.current = name;
    setOpenGroup(name);
  };

  const pointAtGroup = (name: string) => {
    setHoverGroup(name);
    revealGroup(name);
  };

  const bindNavAnchor = (name: string) => (el: HTMLButtonElement | null) => {
    if (el) navAnchors.current.set(name, el);
    else navAnchors.current.delete(name);
  };

  const toggleGroup = (name: string) => {
    cancelClose();
    if (hoverOpened.current === name && openRef.current === name) {
      hoverOpened.current = null;
      setPinned(true);
      return;
    }
    hoverOpened.current = null;
    const next = openRef.current === name ? null : name;
    openRef.current = next;
    setPinned(next != null);
    setOpenGroup(next);
  };

  const traySection = sections.find(s => s.title === openGroup) ?? null;

  const modeButton = (active: boolean) =>
    cn(
      "relative z-10 flex h-8 items-center rounded-none px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors duration-150",
      active ? "text-white" : "text-text-muted hover:text-text-secondary"
    );

  const openMobile = () => {
    setMobileSection(currentGroup ?? sections[0]?.title ?? null);
    setMobileOpen(true);
  };

  return (
    <header
      onMouseLeave={scheduleClose}
      onMouseEnter={cancelClose}
      className="relative z-30 rounded-none border-b border-border bg-bg-app ui-glass-soft"
    >
      <div className="flex h-[4.25rem] items-center gap-2 px-2 sm:gap-3 sm:px-3">
        <NavLink
          to="/"
          end
          title={BRAND_NAME}
          className="flex min-w-0 shrink-0 items-center gap-2.5"
        >
          <BrandMark className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12" />
          <span className="min-w-0 truncate font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted md:hidden">
            {title}
          </span>
          <span className="hidden min-w-0 flex-col justify-center leading-tight md:flex">
            <span className="truncate text-[13px] font-bold uppercase tracking-[0.16em] text-text-primary">
              {BRAND_NAME}
            </span>
            <span className="truncate font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">
              {title}
            </span>
          </span>
        </NavLink>

        <nav
          aria-label="Terminal"
          className="hidden min-w-0 flex-1 justify-center md:flex"
          onMouseLeave={() => setHoverGroup(null)}
          onBlur={event => {
            if (
              !event.currentTarget.contains(event.relatedTarget as Node | null)
            ) {
              setHoverGroup(null);
            }
          }}
        >
          <div className="chrome-para chrome-para-track no-scrollbar flex max-w-full items-center overflow-hidden border border-border bg-bg-input/70 p-1">
            <SlidingAccent anchor={navAnchor} reduce={reduce} />
            {sections.map(section => {
              const Icon = GROUP_ICON[section.title] ?? Orbit;
              const on = indicatedGroup === section.title;
              return (
                <button
                  key={section.title}
                  ref={bindNavAnchor(section.title)}
                  type="button"
                  title={section.title}
                  aria-expanded={openGroup === section.title}
                  aria-controls="command-constellation"
                  onMouseEnter={() => pointAtGroup(section.title)}
                  onFocus={() => pointAtGroup(section.title)}
                  onClick={() => toggleGroup(section.title)}
                  className={cn(
                    "relative z-10 flex h-8 shrink-0 items-center rounded-none px-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors duration-150",
                    on
                      ? "text-white"
                      : "text-text-muted hover:text-text-secondary"
                  )}
                >
                  <span className="chrome-para-inner relative z-10">
                    <Icon size={13} strokeWidth={2} className="shrink-0" />
                    <span>{section.title}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="chrome-para chrome-para-track flex shrink-0 items-center overflow-hidden border border-border bg-bg-input p-1">
            <SlidingAccent anchor={modeAnchor} reduce={reduce} />
            <button
              ref={terminalBtn}
              type="button"
              title="Terminal"
              onClick={goTerminal}
              className={modeButton(!onMonitor)}
            >
              <span className="chrome-para-inner relative z-10">
                <TowerControl size={13} strokeWidth={2} className="shrink-0" />
                <span className="hidden sm:inline">Terminal</span>
              </span>
            </button>
            <button
              ref={monitorBtn}
              type="button"
              title="Monitor"
              onClick={() => navigate("/monitor")}
              className={modeButton(onMonitor)}
            >
              <span className="chrome-para-inner relative z-10">
                <SatelliteDish size={13} strokeWidth={2} className="shrink-0" />
                <span className="hidden sm:inline">Monitor</span>
              </span>
            </button>
          </div>

          <button
            type="button"
            title={
              proMode
                ? "PRO on — full nav"
                : "PRO off — core nav only, click to reveal the deep pages"
            }
            aria-pressed={proMode}
            onClick={() => setProMode(!proMode)}
            className={cn(
              "chrome-para flex h-8 shrink-0 items-center overflow-hidden border px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] transition-colors duration-150",
              proMode
                ? "border-transparent bg-accent-solid text-white"
                : "border-border bg-bg-input text-text-muted hover:text-text-secondary"
            )}
          >
            <span className="chrome-para-inner relative z-10">Pro</span>
          </button>

          <button
            type="button"
            onClick={openPalette}
            className="hidden h-8 items-center gap-2 rounded-full border border-border bg-bg-input/80 px-3 text-left text-[12px] text-text-muted transition-colors duration-100 hover:border-accent/40 hover:text-text-secondary md:flex"
          >
            <Search size={13} strokeWidth={2} className="shrink-0" />
            <span className="hidden xl:inline">Jump</span>
            <kbd className="rounded-sm bg-bg-panel-raised px-1.5 py-0.5 font-mono text-[9px] uppercase text-text-muted">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={openPalette}
            aria-label="Search"
            className="flex h-8 w-8 items-center justify-center rounded-full text-text-muted transition-colors duration-100 hover:bg-bg-input hover:text-text-primary md:hidden"
          >
            <Search size={15} strokeWidth={2} />
          </button>

          <AlertBell />
          <span className="hidden sm:inline">
            <PresetMenu />
          </span>
          <ThemeToggle />

          <div className="hidden shrink-0 items-center gap-3 2xl:flex">
            {SESSION_CITIES.map(city => {
              const state = sessionState(city.timeZone, now);
              return (
                <div key={city.label} className="flex items-center gap-1.5">
                  <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-text-disabled">
                    {city.label}
                  </span>
                  <span className="tnum text-[11px] font-medium text-text-secondary">
                    {localTime(city.timeZone, now)}
                  </span>
                  <span
                    className={cn(
                      "block h-1 w-1 rounded-full",
                      SESSION_DOT[state]
                    )}
                  />
                </div>
              );
            })}
            <span className="tnum font-mono text-[10px] text-text-muted">
              {utcTime} UTC
            </span>
          </div>

          <button
            type="button"
            aria-label="Open navigation"
            onClick={openMobile}
            className="flex h-8 w-8 items-center justify-center rounded-full text-text-muted transition-colors duration-100 hover:bg-bg-input hover:text-text-primary md:hidden"
          >
            <Menu size={16} strokeWidth={2} />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {traySection && (
          <ConstellationTray
            key={traySection.title}
            section={traySection}
            reduce={reduce}
            onPick={() => setOpenGroup(null)}
          />
        )}
      </AnimatePresence>

      <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px] md:hidden" />
          <Dialog.Content className="command-island fixed inset-x-2 bottom-2 z-50 flex max-h-[78dvh] flex-col overflow-hidden rounded-[20px] md:hidden">
            <Dialog.Title className="sr-only">Navigate</Dialog.Title>
            <div className="flex items-center gap-3 border-b border-white/5 px-3 py-3">
              <BrandMark className="h-11 w-11 object-contain" />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold uppercase tracking-[0.16em]">
                  {BRAND_NAME}
                </div>
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-text-muted">
                  {title}
                </div>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close navigation"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-text-muted hover:bg-bg-input hover:text-text-primary"
                >
                  <X size={16} strokeWidth={2} />
                </button>
              </Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
              {sections.map(section => {
                const Icon = GROUP_ICON[section.title] ?? Orbit;
                const expanded = mobileSection === section.title;
                return (
                  <div key={section.title} className="mb-2">
                    <button
                      type="button"
                      onClick={() =>
                        setMobileSection(s =>
                          s === section.title ? null : section.title
                        )
                      }
                      className={cn(
                        "flex h-10 w-full items-center gap-2 rounded-full px-3 text-left text-[11px] font-semibold uppercase tracking-[0.14em]",
                        expanded
                          ? "bg-accent-solid text-white"
                          : "bg-bg-input text-text-secondary"
                      )}
                    >
                      <Icon size={14} strokeWidth={2} />
                      {section.title}
                    </button>
                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          initial={reduce ? false : { height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="flex flex-wrap gap-1.5 px-1 py-2">
                            {section.items.map(item => (
                              <DestinationChip
                                key={item.path}
                                item={item}
                                compact
                                onPick={() => setMobileOpen(false)}
                              />
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  );
}
