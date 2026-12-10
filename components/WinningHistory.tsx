import { formatOdds } from "@/lib/utils";

export default function WinningHistory({ items }: { items: any[] }) {
  if (!items.length) return <div className="text-sm text-sd-muted">Winning history will appear once results are confirmed.</div>;

  // group by matchDate
  const groups: Record<string, any[]> = {};
  for (const m of items) {
    const key = new Date(m.matchDate).toISOString().slice(0, 10);
    (groups[key] ||= []).push(m);
  }
  const dates = Object.keys(groups).sort().reverse();

  return (
    <div className="space-y-6">
      {dates.map((d) => (
        <div key={d}>
          <div className="text-xs font-bold tracking-widest text-sd-muted mb-2">{new Date(d + "T12:00:00").toLocaleDateString("en-KE", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}</div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {groups[d].map((m: any) => {
              const locked = !!m.isLocked;
              return (
                <div key={m.id} className="rounded-2xl bg-sd-card border border-sd-border p-4">
                  <div className="text-sm font-bold truncate">{m.homeTeam} vs {m.awayTeam}</div>
                  <div className="text-xs text-sd-muted">{m.leagueName || ""} · {m.kickoffTime || ""}</div>
                  <div className="mt-2 flex items-center justify-between">
                    {locked ? (
                      <span className="text-xs bg-zinc-700 text-zinc-300 px-2 py-1 rounded-full font-bold">VIP ONLY</span>
                    ) : (
                      <span className="text-xs bg-emerald-500/15 text-emerald-400 px-2 py-1 rounded-full font-bold">{m.prediction}</span>
                    )}
                    <span className="bg-sd-gold text-sd-bg text-xs font-black px-2 py-1 rounded-full">{formatOdds(m.odds)}</span>
                  </div>
                  {locked && <div className="mt-2 text-xs text-center text-sd-muted">Prediction hidden — active subscription required. <a href="#packages" className="text-sd-green font-bold">Unlock VIP</a></div>}
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="bg-emerald-500 text-white px-2 py-1 rounded-full font-bold">WON</span>
                    <span className="font-mono font-bold">{m.homeTeamScore ?? "—"} — {m.awayTeamScore ?? "—"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
