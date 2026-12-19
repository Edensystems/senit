"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatOdds, formatDayLabelInTimezone } from "@/lib/utils";
import { useRegional } from "@/lib/geo/regional-context";

type WinningMatch = {
  id: string;
  homeTeam: string;
  awayTeam: string;
  matchDate: string | Date;
  kickoffTime?: string | null;
  prediction?: string | null;
  odds?: any;
  homeTeamScore?: number | null;
  awayTeamScore?: number | null;
  actualResult?: string | null;
  isLocked?: boolean;
};

function dateKey(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function WinningHistory({ items }: { items: WinningMatch[] }) {
  const { timezone, currencyLocale } = useRegional();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [liveItems, setLiveItems] = useState<WinningMatch[]>(items);
  const [loading, setLoading] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const offsetRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const reduceMotionRef = useRef(false);

  useEffect(() => {
    setLiveItems(items);
  }, [items, retryKey]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reduceMotionRef.current = mq.matches;
    };
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  const ordered = useMemo(() => {
    return [...liveItems].sort((a, b) => {
      const d = new Date(b.matchDate).getTime() - new Date(a.matchDate).getTime();
      if (d !== 0) return d;
      return String(b.kickoffTime || "").localeCompare(String(a.kickoffTime || ""));
    });
  }, [liveItems]);

  const activeDate = ordered[activeIndex] ? dateKey(ordered[activeIndex].matchDate) : "";

  const dateLabel = useCallback(
    (key: string) => {
      const short = formatDayLabelInTimezone(key, timezone, currencyLocale);
      const full = new Date(`${key}T12:00:00Z`).toLocaleDateString(currencyLocale, {
        timeZone: timezone,
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
      return `${short} — ${full}`;
    },
    [timezone, currencyLocale]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/matches/winning-history", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed to load winning history");
      setLiveItems(j.matches || []);
      setActiveIndex(0);
      setRetryKey((k) => k + 1);
    } catch (e: any) {
      setError(e.message || "Failed to load winning history");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (ordered.length < 2 || reduceMotionRef.current || paused) return;

    const step = (ts: number) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const dt = Math.min(ts - lastTsRef.current, 64);
      lastTsRef.current = ts;

      const viewport = viewportRef.current;
      const track = trackRef.current;
      if (viewport && track) {
        const max = Math.max(0, track.scrollWidth - viewport.clientWidth);
        offsetRef.current += dt * 0.018; // slow, readable movement
        if (offsetRef.current > max) offsetRef.current = 0;
        track.style.transform = `translate3d(${-offsetRef.current}px, 0, 0)`;

        const center = viewport.getBoundingClientRect().left + viewport.clientWidth / 3;
        let closest = 0;
        let best = Infinity;
        cardRefs.current.forEach((el, i) => {
          if (!el) return;
          const rect = el.getBoundingClientRect();
          const dist = Math.abs(rect.left - center);
          if (dist < best) {
            best = dist;
            closest = i;
          }
        });
        setActiveIndex((prev) => (prev === closest ? prev : closest));
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
    };
  }, [ordered.length, paused]);

  function manualScroll(dir: 1 | -1) {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;
    const max = Math.max(0, track.scrollWidth - viewport.clientWidth);
    offsetRef.current = Math.min(max, Math.max(0, offsetRef.current + dir * 280));
    track.style.transform = `translate3d(${-offsetRef.current}px, 0, 0)`;
  }

  function formatKickoff(m: WinningMatch) {
    if (!m.kickoffTime) return "";
    try {
      const datePart = dateKey(m.matchDate);
      const [h, min] = m.kickoffTime.split(":").map(Number);
      const utc = new Date(`${datePart}T${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}:00Z`);
      return utc.toLocaleTimeString(currencyLocale, { timeZone: timezone, hour: "2-digit", minute: "2-digit" });
    } catch {
      return m.kickoffTime;
    }
  }

  if (loading && ordered.length === 0) {
    return (
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2].map((i) => (
          <div key={i} className="w-[280px] shrink-0 rounded-2xl border border-sd-border bg-sd-card p-4 animate-pulse">
            <div className="h-4 w-2/3 rounded bg-white/10" />
            <div className="mt-3 h-6 w-1/2 rounded bg-white/10" />
          </div>
        ))}
      </div>
    );
  }

  if (ordered.length === 0) {
    return (
      <div className="rounded-2xl border border-sd-border bg-sd-card p-6 text-center text-sm text-sd-muted">
        No winning results available yet.
        {error && (
          <div className="mt-2 text-xs text-amber-300">
            {error} <button onClick={refresh} className="underline">Retry</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-bold text-emerald-400">{dateLabel(activeDate)}</div>
        <div className="flex gap-2">
          <button onClick={() => manualScroll(-1)} aria-label="Previous winning matches" className="w-8 h-8 rounded-full border border-sd-border grid place-items-center hover:bg-sd-card">‹</button>
          <button onClick={() => manualScroll(1)} aria-label="Next winning matches" className="w-8 h-8 rounded-full border border-sd-border grid place-items-center hover:bg-sd-card">›</button>
          <button onClick={refresh} aria-label="Refresh winning history" className="text-xs px-3 rounded-full border border-sd-border hover:bg-sd-card">Refresh</button>
        </div>
      </div>

      {error && (
        <div className="text-xs text-amber-300">
          Could not refresh: {error} <button onClick={refresh} className="underline">Retry</button>
        </div>
      )}

      <div
        ref={viewportRef}
        className="overflow-hidden rounded-2xl"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        role="region"
        aria-label="Winning match results carousel"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") manualScroll(-1);
          if (e.key === "ArrowRight") manualScroll(1);
        }}
      >
        <div ref={trackRef} className="flex gap-3 will-change-transform" style={{ transform: "translate3d(0,0,0)" }}>
          {ordered.map((m, i) => {
            const key = dateKey(m.matchDate);
            const isActive = key === activeDate;
            return (
              <div
                key={m.id}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                aria-hidden={!isActive ? undefined : undefined}
                className={`w-[260px] sm:w-[280px] shrink-0 rounded-2xl border p-4 transition-colors ${
                  isActive ? "border-emerald-500/50 bg-emerald-500/5" : "border-sd-border bg-sd-card"
                }`}
              >
                <div className="text-sm font-bold truncate">{m.homeTeam} vs {m.awayTeam}</div>
                
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-xs bg-emerald-500/15 text-emerald-400 px-2 py-1 rounded-full font-bold truncate">
                    {m.isLocked ? "Prediction hidden" : m.prediction || "—"}
                  </span>
                  <span className="bg-sd-gold text-sd-bg text-xs font-black px-2 py-1 rounded-full">{formatOdds(m.odds)}</span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="bg-emerald-500 text-white px-2 py-1 rounded-full font-bold">WON</span>
                  <span className="font-mono font-bold">
                    {m.homeTeamScore ?? m.actualResult ?? "—"} {m.awayTeamScore != null ? `— ${m.awayTeamScore}` : ""}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
