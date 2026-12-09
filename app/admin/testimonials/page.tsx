"use client";
import { useEffect, useState } from "react";

export default function AdminTestimonials() {
  const [items, setItems] = useState<any[]>([]);
  const [form, setForm] = useState({ userName:"", testimonial:"", rating:5, isPublished:false, displayOrder:0 });
  const [editing, setEditing] = useState<string|null>(null);

  async function load(){ const r=await fetch("/api/admin/testimonials"); const j=await r.json(); if(r.ok) setItems(j.testimonials||[]); }
  useEffect(()=>{ load(); }, []);

  async function submit(e:React.FormEvent){
    e.preventDefault();
    const url = editing ? `/api/admin/testimonials/${editing}` : "/api/admin/testimonials";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, { method, headers:{ "Content-Type":"application/json"}, body: JSON.stringify(form)});
    if(res.ok){ setForm({ userName:"", testimonial:"", rating:5, isPublished:false, displayOrder:0 }); setEditing(null); load(); }
  }
  function edit(t:any){ setEditing(t.id); setForm({ userName:t.userName, testimonial:t.testimonial, rating:t.rating, isPublished:t.isPublished, displayOrder:t.displayOrder }); }
  async function del(id:string){ if(!confirm("Delete?")) return; await fetch(`/api/admin/testimonials/${id}`,{method:"DELETE"}); load(); }

  return (
    <div>
      <h1 className="text-xl font-black">Testimonials</h1>
      <form onSubmit={submit} className="mt-4 bg-sd-card border border-sd-border rounded-2xl p-4 grid gap-3">
        <input placeholder="Name" value={form.userName} onChange={(e)=>setForm(s=>({...s, userName:e.target.value}))} required className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <textarea placeholder="Testimonial" value={form.testimonial} onChange={(e)=>setForm(s=>({...s, testimonial:e.target.value}))} required rows={3} className="rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        <div className="flex gap-3">
          <label className="text-sm">Rating <input type="number" min={1} max={5} value={form.rating} onChange={(e)=>setForm(s=>({...s, rating:Number(e.target.value)}))} className="w-20 rounded-xl bg-sd-bg border border-sd-border px-2 py-2 text-sm ml-2"/></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPublished} onChange={(e)=>setForm(s=>({...s, isPublished:e.target.checked}))}/> Published</label>
          <label className="text-sm">Order <input type="number" value={form.displayOrder} onChange={(e)=>setForm(s=>({...s, displayOrder:Number(e.target.value)}))} className="w-20 rounded-xl bg-sd-bg border border-sd-border px-2 py-2 text-sm ml-2"/></label>
        </div>
        <button className="bg-sd-green text-sd-bg font-bold py-2 rounded-full">{editing?"Update":"Create"}</button>
        {editing && <button type="button" onClick={()=>{setEditing(null); setForm({userName:"", testimonial:"", rating:5, isPublished:false, displayOrder:0});}} className="border border-sd-border py-2 rounded-full text-sm">Cancel</button>}
      </form>
      <div className="mt-4 space-y-2">
        {items.map((t)=>(
          <div key={t.id} className="bg-sd-card border border-sd-border rounded-xl px-4 py-3 flex justify-between gap-2 text-sm">
            <div><div className="font-bold">{t.userName} {"★".repeat(t.rating)} {t.isPublished?"· published":"· draft"}</div><div className="text-sd-muted">{t.testimonial}</div></div>
            <div className="flex gap-2 shrink-0"><button onClick={()=>edit(t)} className="px-3 py-1 rounded-full bg-white text-sd-bg font-bold text-xs">Edit</button><button onClick={()=>del(t.id)} className="px-3 py-1 rounded-full border border-red-500/30 text-red-400 text-xs">Delete</button></div>
          </div>
        ))}
      </div>
    </div>
  );
}
