"use client";
import { useEffect, useState } from "react";
import { parseBenefits } from "@/lib/benefits";
import { formatKes } from "@/lib/utils";

type Plan = {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  price: any;
  currency?: string;
  durationHours: number;
  durationValue?: number | null;
  durationUnit?: string | null;
  benefits?: string[] | null;
  badge?: string | null;
  isPopular?: boolean;
  isActive: boolean;
  displayOrder: number;
};

const emptyForm: any = {
  name: "",
  code: "",
  description: "",
  price: "",
  currency: "KES",
  durationValue: 1,
  durationUnit: "DAYS",
  benefits: [""],
  badge: "",
  isPopular: false,
  displayOrder: 0,
  isActive: true,
};

export default function AdminPlans() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [form, setForm] = useState<any>({ ...emptyForm });
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch("/api/admin/plans");
      const j = await r.json();
      if (r.ok) setPlans(j.plans || []);
      else setErr(j.error || "Failed to load");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, benefits: [""] });
    setShowForm(true);
    setErr(null);
    setMsg(null);
  }
  function openEdit(p: Plan) {
    setEditing(p);
    setForm({
      name: p.name,
      code: p.code || "",
      description: p.description || "",
      price: String(p.price),
      currency: p.currency || "KES",
      durationValue: p.durationValue ?? p.durationHours,
      durationUnit: p.durationUnit || "HOURS",
      benefits: (parseBenefits(p.benefits).length > 0 ? parseBenefits(p.benefits) : [""]) as any,
      badge: p.badge || "",
      isPopular: !!p.isPopular,
      displayOrder: p.displayOrder,
      isActive: p.isActive,
    });
    setShowForm(true);
  }

  function upd(k: string, v: any) { setForm((s: any) => ({ ...s, [k]: v })); }
  function updBenefit(i: number, v: string) {
    setForm((s: any) => {
      const b = [...s.benefits];
      b[i] = v;
      return { ...s, benefits: b };
    });
  }
  function addBenefit() { setForm((s: any) => ({ ...s, benefits: [...s.benefits, ""] })); }
  function removeBenefit(i: number) { setForm((s: any) => ({ ...s, benefits: s.benefits.filter((_: any, idx: number) => idx !== i) })); }

  async function save() {
    setSaving(true);
    setErr(null);
    setMsg(null);
    const payload: any = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      description: form.description?.trim() || null,
      price: String(form.price).trim(),
      currency: form.currency,
      durationValue: Number(form.durationValue),
      durationUnit: form.durationUnit,
      benefits: (form.benefits || []).map((b: string) => b.trim()).filter(Boolean),
      badge: form.badge?.trim() || null,
      isPopular: !!form.isPopular,
      displayOrder: Number(form.displayOrder),
      isActive: !!form.isActive,
    };
    try {
      const url = editing ? `/api/admin/plans/${editing.id}` : "/api/admin/plans";
      const method = editing ? "PATCH" : "POST";
      const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed");
      setMsg(editing ? `Updated ${j.plan.name}` : `Created ${j.plan.name}`);
      setShowForm(false);
      load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: Plan) {
    try {
      const r = await fetch(`/api/admin/plans/${p.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isActive: !p.isActive }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      load();
    } catch (e: any) { setErr(e.message); }
  }
  async function togglePopular(p: Plan) {
    try {
      const r = await fetch(`/api/admin/plans/${p.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isPopular: !p.isPopular }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      load();
    } catch (e: any) { setErr(e.message); }
  }
  async function delPlan(p: Plan) {
    if (!confirm(`Delete plan "${p.name}"? This is blocked if referenced by payments/subscriptions.`)) return;
    try {
      const r = await fetch(`/api/admin/plans/${p.id}`, { method: "DELETE" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Delete failed");
      setMsg(`Deleted ${p.name}`);
      load();
    } catch (e: any) { setErr(e.message); }
  }

  const durationLabel = (p: Plan) => {
    if (p.durationValue && p.durationUnit) {
      const v = p.durationValue;
      const u = p.durationUnit.toLowerCase();
      return `${v} ${v === 1 ? u.slice(0, -1) : u}`;
    }
    return `${p.durationHours} hours`;
  };

  return (
    <div>
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div>
          <h1 className="text-xl font-black">Subscription Plans</h1>
          <p className="text-sm text-sd-muted">Manage plans — price, duration, benefits, popular, order. Historical payments keep snapshot, deletion blocked if referenced.</p>
        </div>
        <button onClick={openCreate} className="bg-sd-green hover:bg-sd-greenHover text-sd-bg font-bold px-5 py-2.5 rounded-full text-sm">Create New Plan</button>
      </div>

      {err && <div className="mt-4 bg-red-500/15 text-red-300 border border-red-500/20 rounded-xl px-4 py-3 text-sm">{err}</div>}
      {msg && <div className="mt-4 bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 rounded-xl px-4 py-3 text-sm">{msg}</div>}

      {loading ? (
        <div className="mt-6 text-sm text-sd-muted">Loading plans…</div>
      ) : (
        <div className="mt-6 grid gap-4">
          {plans.map((p) => (
            <div key={p.id} className={`bg-sd-card border rounded-2xl p-5 ${p.isPopular ? "border-sd-green/40 ring-1 ring-sd-green/20" : "border-sd-border"}`}>
              <div className="flex flex-wrap gap-3 justify-between items-start">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black">{p.name}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 border border-white/10">{p.code || "—"}</span>
                    {p.isPopular && <span className="text-xs font-black px-2 py-0.5 rounded-full bg-sd-green text-sd-bg">POPULAR</span>}
                    {!p.isActive && <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-700 text-zinc-300">INACTIVE</span>}
                    {p.badge && <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">{p.badge}</span>}
                  </div>
                  <div className="text-sm text-sd-muted mt-1">{p.description || "—"}</div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <span className="px-2 py-1 rounded-full bg-sd-bg border border-sd-border">{formatKes(p.price)} {p.currency || "KES"}</span>
                    <span className="px-2 py-1 rounded-full bg-sd-bg border border-sd-border">{durationLabel(p)} ({p.durationHours}h)</span>
                    <span className="px-2 py-1 rounded-full bg-sd-bg border border-sd-border">Order {p.displayOrder}</span>
                  </div>
                  {parseBenefits(p.benefits).length > 0 && (
                    <ul className="mt-3 text-xs text-sd-muted list-disc list-inside space-y-1">
                      {parseBenefits(p.benefits).map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => openEdit(p)} className="px-3 py-1.5 rounded-full bg-white text-sd-bg text-xs font-bold">Edit</button>
                  <button onClick={() => toggleActive(p)} className={`px-3 py-1.5 rounded-full text-xs font-bold ${p.isActive ? "bg-amber-500 text-white" : "bg-emerald-500 text-white"}`}>{p.isActive ? "Deactivate" : "Activate"}</button>
                  <button onClick={() => togglePopular(p)} className={`px-3 py-1.5 rounded-full text-xs font-bold ${p.isPopular ? "bg-zinc-700 text-white" : "bg-sd-green text-sd-bg"}`}>{p.isPopular ? "Unpopular" : "Popular"}</button>
                  <button onClick={() => delPlan(p)} className="px-3 py-1.5 rounded-full bg-red-500/90 text-white text-xs font-bold">Delete</button>
                </div>
              </div>
              {/* Preview as public card */}
              <div className="mt-4 p-3 rounded-xl bg-sd-bg/50 border border-sd-border">
                <div className="text-xs text-sd-muted">Preview (pricing card)</div>
                <div className="mt-2 rounded-2xl border border-sd-border bg-sd-card p-4 max-w-sm">
                  <div className="text-xs tracking-widest text-sd-muted font-bold">{p.name.toUpperCase()} {p.isPopular ? "• Popular" : ""}</div>
                  <div className="text-xl font-black mt-1">{formatKes(p.price)} {p.currency || "KES"} <span className="text-xs font-normal text-sd-muted">/ {durationLabel(p)}</span></div>
                  {p.badge && <div className="text-xs mt-1 text-amber-300">{p.badge}</div>}
                </div>
              </div>
            </div>
          ))}
          {plans.length === 0 && <div className="text-sm text-sd-muted">No plans yet.</div>}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-sd-card border border-sd-border rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-auto p-6">
            <h2 className="text-lg font-black">{editing ? `Edit ${editing.name}` : "Create New Plan"}</h2>
            <div className="mt-4 grid gap-4">
              <div className="grid md:grid-cols-2 gap-3">
                <label className="text-sm">Name<input value={form.name} onChange={(e) => upd("name", e.target.value)} placeholder="Silver" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
                <label className="text-sm">Code<input value={form.code} onChange={(e) => upd("code", e.target.value.toUpperCase())} placeholder="SILVER" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              </div>
              <label className="text-sm">Description<textarea value={form.description} onChange={(e) => upd("description", e.target.value)} rows={2} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              <div className="grid md:grid-cols-3 gap-3">
                <label className="text-sm">Price<input value={form.price} onChange={(e) => upd("price", e.target.value)} placeholder="200" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
                <label className="text-sm">Currency<select value={form.currency} onChange={(e) => upd("currency", e.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm"><option>KES</option><option>USD</option><option>EUR</option></select></label>
                <label className="text-sm">Display Order<input type="number" value={form.displayOrder} onChange={(e) => upd("displayOrder", e.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              </div>
              <div className="grid md:grid-cols-3 gap-3">
                <label className="text-sm">Duration Value<input type="number" value={form.durationValue} onChange={(e) => upd("durationValue", e.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
                <label className="text-sm">Duration Unit<select value={form.durationUnit} onChange={(e) => upd("durationUnit", e.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm"><option>HOURS</option><option>DAYS</option><option>WEEKS</option><option>MONTHS</option><option>YEARS</option></select></label>
                <label className="text-sm">Badge<input value={form.badge} onChange={(e) => upd("badge", e.target.value)} placeholder="Most Popular" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              </div>
              <div>
                <div className="text-sm font-semibold">Benefits</div>
                {form.benefits.map((b: string, i: number) => (
                  <div key={i} className="flex gap-2 mt-2">
                    <input value={b} onChange={(e) => updBenefit(i, e.target.value)} placeholder={`Benefit ${i + 1}`} className="flex-1 rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
                    <button onClick={() => removeBenefit(i)} className="px-3 py-2 rounded-full bg-red-500/20 text-red-300 text-xs">Remove</button>
                  </div>
                ))}
                <button onClick={addBenefit} className="mt-2 text-xs px-3 py-1.5 rounded-full bg-white/10 border border-white/10">+ Add benefit</button>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.isPopular} onChange={(e) => upd("isPopular", e.target.checked)} /> Featured / Popular</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.isActive} onChange={(e) => upd("isActive", e.target.checked)} /> Active</label>
            </div>
            <div className="mt-6 flex gap-2 justify-end">
              <button onClick={() => setShowForm(false)} className="px-5 py-2 rounded-full bg-white/10 border border-white/10 text-sm">Cancel</button>
              <button onClick={save} disabled={saving} className="px-6 py-2 rounded-full bg-sd-green text-sd-bg font-bold text-sm disabled:opacity-60">{saving ? "Saving…" : editing ? "Save" : "Create"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
