"use client";
import { formatNairobiDayLabel } from "@/lib/utils";

export default function DateSelector({ dates, active, onSelect }: { dates: string[]; active: string; onSelect: (d: string) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2 -mx-1 px-1">
      {dates.map((d) => {
        const isActive = d === active;
        return (
          <button
            key={d}
            onClick={() => onSelect(d)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold border transition ${
              isActive ? "bg-sd-green text-sd-bg border-sd-green shadow" : "bg-sd-card text-white border-sd-border hover:bg-sd-cardHover"
            }`}
          >
            <span className="block text-xs opacity-80">{formatNairobiDayLabel(d)}</span>
            <span className="block">{new Date(d + "T12:00:00").toLocaleDateString("en-KE", { day: "2-digit", month: "short" })}</span>
          </button>
        );
      })}
    </div>
  );
}
