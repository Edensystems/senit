"use client";
import { useEffect, useState } from "react";

export default function AdminPayments() {
  const [items, setItems] = useState<any[]>([]);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");

  async function load() {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (q) params.set("q", q);
    const r = await fetch(`/api/admin/payments?${params.toString()}`);
    const j = await r.json();
    if (r.ok) setItems(j.payments || []);
  }
  useEffect(()=>{ load(); }, []);

  return (
    <div>
      <h1 className="text-xl font-black">Payments</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        <select value={status} onChange={(e)=>setStatus(e.target.value)} className="rounded-xl bg-sd-card border border-sd-border px-3 py-2 text-sm">
          <option value="">All statuses</option><option value="INITIATED">INITIATED</option><option value="PENDING">PENDING</option><option value="SUCCESSFUL">SUCCESSFUL</option><option value="FAILED">FAILED</option>
        </select>
        <input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Reference" className="rounded-xl bg-sd-card border border-sd-border px-3 py-2 text-sm flex-1" />
        <button onClick={load} className="bg-white text-sd-bg font-bold px-4 py-2 rounded-full text-sm">Filter</button>
      </div>
      <div className="mt-4 space-y-2">
        {items.map((p)=>(
          <div key={p.id} className="bg-sd-card border border-sd-border rounded-xl px-4 py-3 text-sm">
            <div className="font-mono text-xs">{p.reference} · {p.status} · {p.amount} KES · {p.phoneNumber || ""}</div>
            <div className="text-xs text-sd-muted">{p.user?.email} · {p.plan?.name} · {new Date(p.createdAt).toLocaleString()}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
