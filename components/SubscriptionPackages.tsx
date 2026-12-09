import Link from "next/link";
import { formatKes } from "@/lib/utils";

export type Plan = { id: string; name: string; description?: string | null; price: any; durationHours: number; isActive?: boolean };

const durationLabel: Record<string, string> = { Silver: "24 hours", Gold: "7 days", Platinum: "30 days" };

export default function SubscriptionPackages({ plans }: { plans: Plan[] }) {
  const sorted = [...plans].sort((a, b) => Number(a.price) - Number(b.price));
  return (
    <section id="packages" className="mt-10">
      <h2 className="text-xl font-black">Subscription Packages</h2>
      <p className="text-sm text-sd-muted">Choose a plan — unlocks all paid predictions.</p>
      <div className="mt-4 grid md:grid-cols-3 gap-4">
        {sorted.map((p) => {
          const recommended = p.name === "Gold";
          return (
            <div key={p.id} className={`relative rounded-2xl border p-5 bg-sd-card shadow-card ${recommended ? "border-sd-green ring-1 ring-sd-green/30" : "border-sd-border"}`}>
              {recommended && <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-sd-green text-sd-bg text-xs font-black px-3 py-1 rounded-full">RECOMMENDED</span>}
              <div className="text-center">
                <div className="text-sm tracking-widest text-sd-muted font-bold">{p.name.toUpperCase()}</div>
                <div className="mt-1 text-3xl font-black">{formatKes(p.price)}</div>
                <div className="text-xs text-sd-muted">{durationLabel[p.name] || `${p.durationHours} hours`}</div>
                {p.description && <div className="text-xs text-sd-muted mt-2">{p.description}</div>}
              </div>
              <Link
                href={`/checkout?plan=${p.id}`}
                className={`mt-5 block text-center rounded-full py-3 font-bold ${recommended ? "bg-sd-green text-sd-bg hover:bg-sd-greenHover" : "bg-white text-sd-bg hover:bg-zinc-100"}`}
              >
                Subscribe Now
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
