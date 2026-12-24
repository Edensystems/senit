"use client";
import { useEffect, useState } from "react";
import DateSelector from "./DateSelector";
import PredictionCard, { MatchCardData } from "./PredictionCard";
import SubscriptionPackages, { Plan } from "./SubscriptionPackages";
import WinningHistory from "./WinningHistory";
import { useRegional } from "@/lib/geo/regional-context";
import TestimonialsCarousel from "./TestimonialsCarousel";
import type { TestimonialItem } from "./TestimonialsCarousel";
import ContentImage from "./ContentImage";

type TrustSealItem = {
  id: string;
  title: string;
  description: string;
  iconUrl: string | null;
  verificationUrl: string | null;
  sealType: string;
};

type PartnerItem = {
  id: string;
  name: string;
  description: string;
  logoUrl: string | null;
  websiteUrl: string | null;
};

function safeExternalUrl(value: string | null) {
  if (!value) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export default function HomeClient({
  initialDates,
  initialActive,
  initialMatches,
  plans,
  winning,
  testimonials,
  trustSeals,
  partners,
  isVip,
}: {
  initialDates: string[];
  initialActive: string;
  initialMatches: MatchCardData[];
  plans: Plan[];
  winning: any[];
  isVip: boolean;
  testimonials: TestimonialItem[];
  trustSeals: TrustSealItem[];
  partners: PartnerItem[];
}) {
  const { timezone } = useRegional();
  const [isSecureConnection, setIsSecureConnection] = useState(false);
  const [active, setActive] = useState(initialActive);
  const [matches, setMatches] = useState(initialMatches);
  const [loading, setLoading] = useState(false);
  const [predictionType, setPredictionType] = useState<"PAID" | "FREE">("PAID");
  const visibleMatches = matches.filter((match) => match.matchType === predictionType);

  useEffect(() => {
    setIsSecureConnection(window.location.protocol === "https:");
  }, []);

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
      <section className="rounded-2xl bg-gradient-to-br from-emerald-600/20 to-sd-card border border-sd-border p-5 md:p-8 justify-center text-center">
        <h1 className="max-w-3xl text-3xl md:text-4xl font-black leading-tight">
          Get Smarter Football Predictions. Free Tips Every Day. More Insights with VIP.
        </h1>
        <p className="max-w-2xl text-sm md:text-base text-sd-muted mt-3">
          Browse available free football predictions and match details, or explore configured VIP plans for access to paid predictions.
        </p>        
      </section>

      <div className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Match Dates</h2>
          <span className="text-xs text-sd-muted">{timezone}</span>
        </div>
        <div className="mt-3">
          <DateSelector dates={initialDates} active={active} onSelect={selectDate} />
        </div>
      </div>

      <section id="predictions" className="mt-6 scroll-mt-24">
        <div className="rounded-2xl border border-sd-border bg-sd-card p-4 shadow-card md:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-black">Predictions for {active}</h2>
              <p className="mt-1 text-sm text-sd-muted">Choose which tips to view.</p>
            </div>
            <div role="group" aria-label="Choose prediction type" className="grid grid-cols-2 rounded-xl border border-sd-border bg-sd-bg p-1">
              {(["PAID", "FREE"] as const).map((type) => {
                const selected = predictionType === type;
                const label = type === "PAID" ? "Paid Tips" : "Free Tips";
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPredictionType(type)}
                    className={`min-h-11 rounded-lg px-4 text-sm font-bold transition-colors ${
                      selected ? "bg-sd-green text-sd-bg shadow-sm" : "text-sd-muted hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-5 border-t border-sd-border pt-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-bold">{predictionType === "PAID" ? "Paid predictions" : "Free predictions"}</h3>
              <span className="text-xs text-sd-muted">{visibleMatches.length} matches</span>
            </div>
            <div>
              {loading ? (
                <div className="py-8 text-center text-sm text-sd-muted">Loading…</div>
              ) : visibleMatches.length === 0 ? (
                <div className="rounded-xl border border-sd-border bg-sd-bg/60 p-8 text-center text-sm text-sd-muted">
                  No {predictionType.toLowerCase()} predictions for this date yet. Check back soon.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {visibleMatches.map((match) => <PredictionCard key={match.id} m={match} />)}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
      

      <SubscriptionPackages plans={plans} />

      <section id="winning" className="mt-10">
        <h2 className="self-center text-xl font-black">Winning History</h2>
        <div className="mt-4">
          <WinningHistory items={winning} />
        </div>
      </section>

      
      <section className="mt-10">
        <h2 className="self-center text-xl font-black">What subscribers say</h2>
        <div className="mt-4">
          <TestimonialsCarousel items={testimonials} />
        </div>
      </section>

      

    </div>
  );
}
