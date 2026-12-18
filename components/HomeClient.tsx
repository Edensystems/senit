"use client";
import { useEffect, useState } from "react";
import DateSelector from "./DateSelector";
import PredictionCard, { MatchCardData } from "./PredictionCard";
import SubscriptionPackages, { Plan } from "./SubscriptionPackages";
import TestimonialsCarousel from "./TestimonialsCarousel";
import WinningHistory from "./WinningHistory";
import { useRegional } from "@/lib/geo/regional-context";

export default function HomeClient({
  initialDates,
  initialActive,
  initialMatches,
  plans,
  testimonials,
  winning,
  isVip,
}: {
  initialDates: string[];
  initialActive: string;
  initialMatches: MatchCardData[];
  plans: Plan[];
  testimonials: { id: string; userName: string; testimonial: string; rating: number }[];
  winning: any[];
  isVip: boolean;
}) {
  const { timezone } = useRegional();
  const [active, setActive] = useState(initialActive);
  const [matches, setMatches] = useState(initialMatches);
  const [loading, setLoading] = useState(false);

  async function selectDate(d: string) {
    setActive(d);
    setLoading(true);
    try {
      const r = await fetch(`/api/matches?date=${d}`, { cache: "no-store" });
      const j = await r.json();
      setMatches(j.matches || []);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <div className="rounded-2xl bg-gradient-to-br from-emerald-600/20 to-sd-card border border-sd-border p-5 md:p-6">
        <h1 className="text-2xl md:text-3xl font-black">Daily Football Predictions</h1>
        <p className="text-sm text-sd-muted mt-1">Free tips every day — VIP unlocks all paid predictions. Updated by our analysts.</p>
        {isVip && <span className="inline-block mt-3 bg-sd-green text-sd-bg text-xs font-black px-3 py-1 rounded-full">VIP active — paid tips unlocked</span>}
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Match Dates</h2>
          <span className="text-xs text-sd-muted">{timezone}</span>
        </div>
        <div className="mt-3">
          <DateSelector dates={initialDates} active={active} onSelect={selectDate} />
        </div>
      </div>

      <section className="mt-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold">Predictions for {active}</h2>
          <span className="text-xs text-sd-muted">{matches.length} matches</span>
        </div>
        {loading ? (
          <div className="text-sm text-sd-muted py-8 text-center">Loading…</div>
        ) : matches.length === 0 ? (
          <div className="rounded-2xl bg-sd-card border border-sd-border p-8 text-center text-sm text-sd-muted">No predictions for this date yet. Check back soon.</div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {matches.map((m) => (
              <PredictionCard key={m.id} m={m} />
            ))}
          </div>
        )}
      </section>
      

      <SubscriptionPackages plans={plans} />

      <section className="mt-10">
        <h2 className="text-xl font-black">What subscribers say</h2>
        <div className="mt-4">
          <TestimonialsCarousel items={testimonials} />
        </div>
      </section>

      <section id="winning" className="mt-10">
        <h2 className="text-xl font-black">Winning History</h2>
        <p className="text-sm text-sd-muted">Confirmed WON predictions grouped by date.</p>
        <div className="mt-4">
          <WinningHistory items={winning} />
        </div>
      </section>
    </div>
  );
}
