"use client";
import { useEffect, useState } from "react";

export default function AdminSubs() {
  const [items, setItems] = useState<any[]>([]);
  const [status, setStatus] = useState("");

  async function load() {
    const r = await fetch(`/api/admin/subscriptions${status?`?status=${status}`:""}`);
    const j = await r.json();
    if (r.ok) setItems(j.subscriptions || []);
  }
  useEffect(()=>{ load(); }, []);

  return (
    <div>
      <h1 className="text-xl font-black">Subscriptions</h1>
      <div className="mt-3 flex gap-2">
        <select value={status} onChange={(e)=>setStatus(e.target.value)} className="rounded-xl bg-sd-card border border-sd-border px-3 py-2 text-sm">
          <option value="">All</option><option value="ACTIVE">ACTIVE</option><option value="EXPIRED">EXPIRED</option><option value="PENDING">PENDING</option>
        </select>
        <button onClick={load} className="bg-white text-sd-bg font-bold px-4 py-2 rounded-full text-sm">Filter</button>
      </div>
      <div className="mt-4 space-y-2">
        {items.map((s)=>(
          <div key={s.id} className="bg-sd-card border border-sd-border rounded-xl px-4 py-3 text-sm flex justify-between gap-2">
            <div><span className="font-bold">{s.plan?.name}</span> · {s.user?.email} <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-bold ${s.status==="ACTIVE"?"bg-emerald-500 text-white":"bg-zinc-600 text-white"}`}>{s.status}</span></div>
            <div className="text-xs text-sd-muted">{new Date(s.startsAt).toLocaleDateString()} → {new Date(s.expiresAt).toLocaleDateString()}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
