"use client";
import { useRef } from "react";

export default function TestimonialsCarousel({ items }: { items: { id: string; userName: string; testimonial: string; rating: number }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * 320, behavior: "smooth" });

  if (!items.length) return <div className="text-sm text-sd-muted">No testimonials yet.</div>;

  return (
    <div className="relative">
      <div ref={ref} className="flex gap-4 overflow-x-auto scrollbar-hide snap-x snap-mandatory pb-2">
        {items.map((t) => (
          <div key={t.id} className="snap-start shrink-0 w-[300px] rounded-2xl bg-sd-card border border-sd-border p-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-sd-green text-sd-bg grid place-items-center font-black">{t.userName[0]?.toUpperCase()}</div>
              <div>
                <div className="font-bold text-sm">{t.userName}</div>
                <div className="text-xs text-amber-400">{"★".repeat(t.rating)}{"☆".repeat(5 - t.rating)}</div>
              </div>
            </div>
            <p className="text-sm text-sd-muted mt-3 leading-relaxed">“{t.testimonial}”</p>
          </div>
        ))}
      </div>
      <div className="flex gap-2 justify-end mt-2">
        <button onClick={() => scroll(-1)} className="w-8 h-8 rounded-full border border-sd-border grid place-items-center hover:bg-sd-card">‹</button>
        <button onClick={() => scroll(1)} className="w-8 h-8 rounded-full border border-sd-border grid place-items-center hover:bg-sd-card">›</button>
      </div>
    </div>
  );
}
