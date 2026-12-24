"use client";

import { useId, useRef } from "react";
import ContentImage from "./ContentImage";

export type TestimonialItem = {
  id: string;
  userName: string;
  testimonial: string;
  rating: number;
  avatarUrl: string | null;
  socialHandle: string | null;
  socialPlatform: string | null;
  profileUrl: string | null;
  location: string | null;
  submittedAt: string | null;
  isFeatured: boolean;
};

function safeHttpsUrl(value: string | null) {
  if (!value) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

const platformNames: Record<string, string> = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  TIKTOK: "TikTok",
  X: "X",
  YOUTUBE: "YouTube",
  OTHER: "Social profile",
};

export default function TestimonialsCarousel({ items }: { items: TestimonialItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const carouselId = useId();
  const scroll = (direction: 1 | -1) => {
    const carousel = ref.current;
    if (!carousel) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    carousel.scrollBy({ left: direction * Math.max(280, carousel.clientWidth * 0.8), behavior: reducedMotion ? "auto" : "smooth" });
  };

  if (!items.length) return <div className="text-sm text-sd-muted">No testimonials yet.</div>;

  return (
    <div className="relative">
      <div
        id={carouselId}
        ref={ref}
        role="list"
        aria-label="Customer testimonials"
        className="flex items-stretch gap-4 overflow-x-auto snap-x snap-mandatory pb-3"
      >
        {items.map((testimonial) => {
          const profileUrl = safeHttpsUrl(testimonial.profileUrl);
          const submittedAt = testimonial.submittedAt ? new Date(testimonial.submittedAt) : null;
          const submittedLabel = submittedAt && !Number.isNaN(submittedAt.getTime())
            ? submittedAt.toLocaleDateString()
            : null;
          const avatarFallback = (
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sd-green font-black text-sd-bg" aria-hidden="true">
              {testimonial.userName[0]?.toUpperCase() || "?"}
            </div>
          );
          const identity = (
            <div className="flex min-w-0 items-center gap-3">
              <ContentImage
                src={testimonial.avatarUrl}
                alt={`${testimonial.userName} portrait`}
                width={44}
                height={44}
                className="h-11 w-11 shrink-0 rounded-full object-cover"
                fallback={avatarFallback}
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{testimonial.userName}</div>
                {testimonial.location && <div className="text-xs text-sd-muted">{testimonial.location}</div>}
              </div>
            </div>
          );

          return (
            <article
              key={testimonial.id}
              role="listitem"
              className="flex w-[300px] max-w-[85vw] shrink-0 snap-start flex-col rounded-2xl border border-sd-border bg-sd-card p-5"
            >
              <div className="flex items-start justify-between gap-3">
                {identity}
                {testimonial.isFeatured && <span className="text-xs font-semibold text-sd-green">Featured</span>}
              </div>
              <div className="mt-3 text-xs text-amber-400" aria-label={`${testimonial.rating} out of 5 stars`}>
                {"★".repeat(testimonial.rating)}{"☆".repeat(5 - testimonial.rating)}
              </div>
              <p className="mt-3 flex-1 whitespace-pre-line break-words text-sm leading-relaxed text-sd-muted">{testimonial.testimonial}</p>
              {(testimonial.socialHandle || submittedLabel) && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-sd-border pt-3 text-xs">
                  {testimonial.socialHandle && (
                    profileUrl ? (
                      <a href={profileUrl} target="_blank" rel="noopener noreferrer" className="text-sd-green underline underline-offset-2">
                        {testimonial.socialHandle} · {platformNames[testimonial.socialPlatform || ""] || "Social profile"}
                      </a>
                    ) : (
                      <span className="text-sd-muted">{testimonial.socialHandle}{testimonial.socialPlatform ? ` · ${platformNames[testimonial.socialPlatform] || "Social profile"}` : ""}</span>
                    )
                  )}
                  {submittedLabel && <time dateTime={submittedAt?.toISOString()} className="text-sd-muted">{submittedLabel}</time>}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {items.length > 1 && (
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" onClick={() => scroll(-1)} aria-label="Show previous testimonials" aria-controls={carouselId} className="grid h-9 w-9 place-items-center rounded-full border border-sd-border hover:bg-sd-card focus:outline-none focus:ring-2 focus:ring-sd-green">‹</button>
          <button type="button" onClick={() => scroll(1)} aria-label="Show more testimonials" aria-controls={carouselId} className="grid h-9 w-9 place-items-center rounded-full border border-sd-border hover:bg-sd-card focus:outline-none focus:ring-2 focus:ring-sd-green">›</button>
        </div>
      )}
    </div>
  );
}
