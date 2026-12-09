"use client";
import { useEffect, useState } from "react";
import { formatKes } from "@/lib/utils";

export default function AdminDashboard() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/dashboard").then(async (r) => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed");
      setData(j);
    }).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="text-sm text-red-400">{error}</div>;
  if (!data) return <div className="text-sm text-sd-muted">Loading dashboard…</div>;

  const cards = [
    ["Total users", data.totalUsers],
    ["Active VIP", data.activeSubs],
    ["Expired", data.expiredSubs],
    ["Successful pays", data.successfulPays],
    ["Pending pays", data.pendingPays],
    ["Revenue (KES)", formatKes(data.revenue)],
    ["Today published", data.todayPublished],
    ["Free tips", data.freeCount],
    ["Paid tips", data.paidCount],
  ] as const;

  return (
    <div>
      <h1 className="text-xl font-black">Dashboard</h1>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
        {cards.map(([k, v]) => (
          <div key={k} className="bg-sd-card border border-sd-border rounded-2xl p-4">
            <div className="text-xs text-sd-muted">{k}</div>
            <div className="text-xl font-black">{String(v)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
