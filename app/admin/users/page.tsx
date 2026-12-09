"use client";
import { useEffect, useState } from "react";

export default function AdminUsers() {
  const [users, setUsers] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function load(query="") {
    const r = await fetch(`/api/admin/users${query?`?q=${encodeURIComponent(query)}`:""}`);
    const j = await r.json();
    if (r.ok) setUsers(j.users || []);
  }
  useEffect(()=>{ load(); }, []);

  async function toggle(u:any) {
    const res = await fetch(`/api/admin/users/${u.id}`, { method:"PATCH", headers:{ "Content-Type":"application/json"}, body: JSON.stringify({ isActive: !u.isActive }) });
    const j = await res.json();
    if (!res.ok) setMsg(j.error || "Failed");
    else { setMsg(`${u.email} ${!u.isActive?"activated":"suspended"}`); load(q); }
  }

  return (
    <div>
      <h1 className="text-xl font-black">Users</h1>
      <div className="mt-3 flex gap-2">
        <input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search email/phone/name" className="flex-1 rounded-xl bg-sd-card border border-sd-border px-3 py-2 text-sm" />
        <button onClick={()=>load(q)} className="bg-white text-sd-bg font-bold px-4 py-2 rounded-full text-sm">Search</button>
      </div>
      <div className="mt-4 space-y-2">
        {users.map((u)=>(
          <div key={u.id} className="bg-sd-card border border-sd-border rounded-xl px-4 py-3 flex justify-between gap-2 items-center text-sm">
            <div><div className="font-bold">{u.firstName} {u.lastName} · {u.role}</div><div className="text-sd-muted text-xs">{u.email} · {u.phoneNumber} · {u.isActive?"active":"suspended"}</div></div>
            <button onClick={()=>toggle(u)} className={`px-3 py-1 rounded-full text-xs font-bold ${u.isActive?"border border-amber-500/30 text-amber-400":"bg-emerald-500 text-white"}`}>{u.isActive?"Suspend":"Activate"}</button>
          </div>
        ))}
      </div>
      {msg && <div className="text-sm text-emerald-400 mt-3">{msg}</div>}
    </div>
  );
}
