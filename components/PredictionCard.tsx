import Link from "next/link";
import { formatOdds } from "@/lib/utils";

export type MatchCardData = {
  id: string;
  homeTeam: string;
  awayTeam: string;
  leagueName?: string | null;
  kickoffTime?: string | null;
  prediction?: string | null;
  odds: any;
  matchType: "FREE" | "PAID";
  resultStatus: "PENDING" | "WON" | "LOST" | "VOID";
  homeTeamScore?: number | null;
  awayTeamScore?: number | null;
  isLocked?: boolean;
};

export default function PredictionCard({ m }: { m: MatchCardData }) {
  const locked = m.isLocked;
  const statusColor =
    m.resultStatus === "WON" ? "bg-emerald-500 text-white" : m.resultStatus === "LOST" ? "bg-red-500 text-white" : m.resultStatus === "VOID" ? "bg-zinc-500 text-white" : "bg-sd-card border border-sd-border text-sd-muted";

  return (
    <div className="rounded-2xl bg-sd-card border border-sd-border p-4 shadow-card">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs px-2.5 py-1 rounded-full bg-white/5 border border-sd-border text-sd-muted truncate">{m.leagueName || "—"}</span>
        <span className={`text-xs px-2 py-1 rounded-full font-bold ${m.matchType === "FREE" ? "bg-sky-500/15 text-sky-400" : "bg-amber-500/15 text-amber-400"}`}>{m.matchType}</span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold leading-tight truncate">{m.homeTeam} <span className="text-sd-muted font-normal">vs</span> {m.awayTeam}</div>
          <div className="text-xs text-sd-muted mt-1">{m.kickoffTime ? `${m.kickoffTime} EAT` : "—"}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-xs text-sd-muted">Odds</div>
          <div className="inline-flex items-center gap-1 bg-sd-gold text-sd-bg font-black px-2.5 py-1 rounded-full text-sm">{formatOdds(m.odds)}</div>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-sd-border bg-sd-bg/60 p-3 min-h-[64px] grid place-items-center">
        {locked ? (
          <div className="text-center">
            <div className="text-sm font-bold">Join VIP To View</div>
            <div className="text-xs text-sd-muted">Prediction locked</div>
            <Link href="#packages" className="mt-2 inline-block bg-sd-green text-sd-bg text-xs font-bold px-4 py-1.5 rounded-full hover:bg-sd-greenHover">Unlock VIP Predictions</Link>
          </div>
        ) : (
          <div className="text-center">
            <div className="text-xs text-sd-muted">Prediction</div>
            <div className="font-bold text-sd-green">{m.prediction}</div>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between text-xs">
        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusColor}`}>{m.resultStatus}</span>
        {m.homeTeamScore != null && m.awayTeamScore != null ? (
          <span className="font-mono font-bold">{m.homeTeamScore} — {m.awayTeamScore}</span>
        ) : (
          <span className="text-sd-muted">Score —</span>
        )}
      </div>
    </div>
  );
}
