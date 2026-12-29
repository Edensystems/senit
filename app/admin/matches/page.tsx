"use client";
import { useEffect, useState } from "react";

type Match = { id: string; homeTeam: string; awayTeam: string; leagueName?: string | null; matchDate: string; kickoffTime?: string | null; prediction: string; odds: string; matchType: "FREE"|"PAID"; resultStatus: string; isPublished: boolean; homeTeamScore?: number | null; awayTeamScore?: number | null; actualResult?: string | null };

const empty = { homeTeam: "", awayTeam: "", leagueName: "", matchDate: new Date().toISOString().slice(0,10), kickoffTime: "15:00", prediction: "GG", odds: "1.85", matchType: "FREE" as const, resultStatus: "PENDING" as const, isPublished: true };

export default function AdminMatches() {
  const [items, setItems] = useState<Match[]>([]);
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const r = await fetch("/api/admin/matches");
    const j = await r.json();
    setItems(j.matches || []);
  }
  useEffect(() => { load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const method = editing ? "PATCH" : "POST";
    const url = editing ? `/api/admin/matches/${editing}` : "/api/admin/matches";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        homeTeamScore: form.homeTeamScore === "" ? null : Number(form.homeTeamScore),
        awayTeamScore: form.awayTeamScore === "" ? null : Number(form.awayTeamScore),
      }),
    });
    const j = await res.json();
    if (!res.ok) { setMsg(j.error || "Failed"); return; }
    setMsg(editing ? "Updated" : "Created");
    setForm(empty); setEditing(null); load();
  }

  async function del(id: string) {
    if (!confirm("Delete this match?")) return;
    await fetch(`/api/admin/matches/${id}`, { method: "DELETE" });
    load();
  }

  function edit(m: Match) {
    setEditing(m.id);
    setForm({ homeTeam: m.homeTeam, awayTeam: m.awayTeam, leagueName: m.leagueName || "", matchDate: new Date(m.matchDate).toISOString().slice(0,10), kickoffTime: m.kickoffTime || "", prediction: m.prediction, odds: m.odds, matchType: m.matchType, resultStatus: m.resultStatus as any, isPublished: m.isPublished, homeTeamScore: m.homeTeamScore ?? "", awayTeamScore: m.awayTeamScore ?? "", actualResult: m.actualResult ?? "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div>
      <h1 className="text-xl font-black">Matches</h1>

      <form onSubmit={submit} className="mt-4 bg-sd-card border border-sd-border rounded-2xl p-4 grid md:grid-cols-2 gap-3">
        <input placeholder="Home team" value={form.homeTeam} onChange={(e) => setForm((s:any)=>({...s, homeTeam:e.target.value}))} required className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input placeholder="Away team" value={form.awayTeam} onChange={(e) => setForm((s:any)=>({...s, awayTeam:e.target.value}))} required className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input placeholder="League" value={form.leagueName} onChange={(e) => setForm((s:any)=>({...s, leagueName:e.target.value}))} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input type="date" value={form.matchDate} onChange={(e) => setForm((s:any)=>({...s, matchDate:e.target.value}))} required className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input placeholder="Kickoff HH:mm" value={form.kickoffTime} onChange={(e) => setForm((s:any)=>({...s, kickoffTime:e.target.value}))} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input placeholder="Prediction" value={form.prediction} onChange={(e) => setForm((s:any)=>({...s, prediction:e.target.value}))} required className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <input placeholder="Odds e.g. 1.85" value={form.odds} onChange={(e) => setForm((s:any)=>({...s, odds:e.target.value}))} required className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <select value={form.matchType} onChange={(e) => setForm((s:any)=>({...s, matchType:e.target.value}))} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm">
          <option value="FREE">FREE</option><option value="PAID">PAID</option>
        </select>
        <select value={form.resultStatus} onChange={(e) => setForm((s:any)=>({...s, resultStatus:e.target.value}))} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm">
          <option value="PENDING">PENDING</option><option value="WON">WON</option><option value="LOST">LOST</option><option value="VOID">VOID</option>
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPublished} onChange={(e) => setForm((s:any)=>({...s, isPublished:e.target.checked}))}/> Published</label>
        <div className="flex gap-2">
          <input type="number" min="0" step="1" placeholder="Home score" value={form.homeTeamScore} onChange={(e) => setForm((s:any)=>({...s, homeTeamScore:e.target.value}))} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm w-1/2" />
          <input type="number" min="0" step="1" placeholder="Away score" value={form.awayTeamScore} onChange={(e) => setForm((s:any)=>({...s, awayTeamScore:e.target.value}))} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm w-1/2" />
        </div>
        <input placeholder="Actual result (optional)" value={form.actualResult || ""} onChange={(e) => setForm((s:any)=>({...s, actualResult:e.target.value}))} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <button className="md:col-span-2 bg-sd-green text-sd-bg font-bold py-2.5 rounded-full">{editing ? "Update match" : "Create match"}</button>
        {editing && <button type="button" onClick={()=>{setEditing(null); setForm(empty);}} className="md:col-span-2 border border-sd-border py-2 rounded-full text-sm">Cancel edit</button>}
        {msg && <div className="md:col-span-2 text-sm text-emerald-400">{msg}</div>}
      </form>

      <div className="mt-6 space-y-2">
        {items.map((m) => (
          <div key={m.id} className="bg-sd-card border border-sd-border rounded-xl px-4 py-3 flex flex-wrap justify-between gap-2 items-center text-sm">
            <div>
              <div className="font-bold">{m.homeTeam} vs {m.awayTeam} <span className="text-sd-muted font-normal">{m.leagueName}</span></div>
              <div className="text-xs text-sd-muted">{new Date(m.matchDate).toISOString().slice(0,10)} {m.kickoffTime || ""} · {m.prediction} @ {m.odds} · {m.matchType} · {m.resultStatus} {m.isPublished ? "· published" : "· draft"}</div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => edit(m)} className="px-3 py-1 rounded-full bg-white text-sd-bg font-bold text-xs">Edit</button>
              <button onClick={() => del(m.id)} className="px-3 py-1 rounded-full border border-red-500/30 text-red-400 text-xs">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
