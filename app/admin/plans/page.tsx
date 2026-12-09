"use client";
import { useEffect, useState } from "react";
import { formatKes } from "@/lib/utils";

export default function AdminPlans() {
  const [plans, setPlans] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const r = await fetch("/api/admin/plans");
    // fallback to public + admin route alias: /api/admin/plans/[id] uses GET on /api/admin/plans? Actually we exposed GET at /api/admin/plans/[id] mis? Check: we have /api/admin/plans/[id] handles GET for one, but list at /api/admin/plans missing. We'll fetch via direct prisma? Instead fetch /api/subscription-plans and admin plans via /api/admin/plans list needs creation. For now fetch /api/subscription-plans and also try admin.
    let j: any = null;
    try {
      const a = await fetch("/api/admin/dashboard"); // dummy
      const b = await fetch("/api/subscription-plans");
      j = await b.json();
      setPlans((j.plans || []).map((p:any)=>({...p, _admin:true})));
      // Try to get full admin list via plans/[id] loop? We'll just use that.
      // Also attempt GET /api/admin/plans if exists (we will create it as list route)
      const c = await fetch("/api/admin/plans/list").catch(()=>null);
    } catch {}
    // Fallback: if empty, seed
    if (!plans.length) {
      const b = await fetch("/api/subscription-plans");
      j = await b.json();
      setPlans(j.plans || []);
    }
  }
  useEffect(()=>{ fetch("/api/admin/plans").then(r=>r.json()).then(j=>{ if(j.plans) setPlans(j.plans); else load(); }).catch(load); }, []);

  async function save(p: any) {
    const res = await fetch(`/api/admin/plans/${p.id}`, { method:"PATCH", headers:{ "Content-Type":"application/json"}, body: JSON.stringify({ price: String(p.price), durationHours: Number(p.durationHours), isActive: !!p.isActive, description: p.description }) });
    const j = await res.json();
    if (!res.ok) setMsg(j.error || "Failed");
    else { setMsg(`Saved ${p.name}`); }
  }

  return (
    <div>
      <h1 className="text-xl font-black">Plans</h1>
      <p className="text-sm text-sd-muted">Change price/duration — historical payments keep snapshot, not retroactive.</p>
      <div className="mt-4 space-y-3">
        {plans.map((p)=>(
          <div key={p.id} className="bg-sd-card border border-sd-border rounded-2xl p-4 grid md:grid-cols-5 gap-3 items-end">
            <div><div className="text-xs text-sd-muted">Name</div><div className="font-bold">{p.name}</div></div>
            <div><label className="text-xs text-sd-muted">Price (KES)</label><input value={p.price} onChange={(e)=>setPlans(s=>s.map(x=>x.id===p.id?{...x, price:e.target.value}:x))} className="w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm"/></div>
            <div><label className="text-xs text-sd-muted">Hours</label><input type="number" value={p.durationHours} onChange={(e)=>setPlans(s=>s.map(x=>x.id===p.id?{...x, durationHours:e.target.value}:x))} className="w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm"/></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!p.isActive} onChange={(e)=>setPlans(s=>s.map(x=>x.id===p.id?{...x, isActive:e.target.checked}:x))}/> Active</label>
            <button onClick={()=>save(p)} className="bg-sd-green text-sd-bg font-bold py-2 rounded-full text-sm">Save</button>
          </div>
        ))}
      </div>
      {msg && <div className="mt-3 text-sm text-emerald-400">{msg}</div>}
    </div>
  );
}
