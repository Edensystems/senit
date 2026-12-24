"use client";

import { useId } from "react";

const socialLinks = [
  { name: "Facebook", href: process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK_URL?.trim() },
  { name: "Instagram", href: process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL?.trim() },
  { name: "TikTok", href: process.env.NEXT_PUBLIC_SOCIAL_TIKTOK_URL?.trim() },
];

function SocialIcon({ name, instagramGradientId }: { name: string; instagramGradientId: string }) {
  if (name === "Facebook") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 bg-white rounded-lg" aria-hidden="true">
        <path fill="#1877F2" d="M13.5 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.3V13h2.8v8h3.4Z" />
      </svg>
    );
  }

  if (name === "Instagram") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 " fill="none" stroke={`url(#${instagramGradientId})`} strokeWidth="1.8" aria-hidden="true">
        <defs>
          <linearGradient id={instagramGradientId} x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FEDA75" />
            <stop offset=".35" stopColor="#FA7E1E" />
            <stop offset=".65" stopColor="#D62976" />
            <stop offset="1" stopColor="#4F5BD5" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r=".75" fill="#D62976" stroke="none" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 " aria-hidden="true">
      <path fill="#25F4EE" d="M19.6 7.1a5.4 5.4 0 0 1-3.2-1v7.5a5.5 5.5 0 1 1-4.1-5.3v3.4a2.1 2.1 0 1 0 1.3 2V2.5H17a5.4 5.4 0 0 0 2.6 3.2v1.4Z" transform="translate(-.55 .3)" />
      <path fill="#FE2C55" d="M19.6 7.1a5.4 5.4 0 0 1-3.2-1v7.5a5.5 5.5 0 1 1-4.1-5.3v3.4a2.1 2.1 0 1 0 1.3 2V2.5H17a5.4 5.4 0 0 0 2.6 3.2v1.4Z" transform="translate(.55 -.3)" />
      <path fill="currentColor" d="M19.6 7.1a5.4 5.4 0 0 1-3.2-1v7.5a5.5 5.5 0 1 1-4.1-5.3v3.4a2.1 2.1 0 1 0 1.3 2V2.5H17a5.4 5.4 0 0 0 2.6 3.2v1.4Z" />
    </svg>
  );
}

export default function SocialLinks({ showNames = false, className = "" }: { showNames?: boolean; className?: string }) {
  const instagramGradientId = `social-instagram-${useId().replace(/:/g, "")}`;
  const linkClassName = showNames
    ? "inline-flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-sd-muted transition hover:bg-white/5 hover:text-white focus:outline-none focus:ring-2 focus:ring-sd-green"
    : "grid h-9 w-9 place-items-center rounded-full text-sd-muted transition hover:bg-white/5 focus:outline-none focus:ring-2 focus:ring-sd-green";

  return (
    <div role="group" aria-label="Social media" className={`flex items-center gap-1 ${className}`}>
      {socialLinks.map(({ name, href }) => {
        const content = (
          <>
            <SocialIcon name={name} instagramGradientId={instagramGradientId} />
            {showNames && <span>{name}</span>}
          </>
        );

        return href ? (
          <a key={name} href={href} target="_blank" rel="noopener noreferrer" aria-label={showNames ? undefined : name} className={linkClassName}>
            {content}
          </a>
        ) : (
          <span key={name} role="img" aria-label={`${name} link not configured`} title={`${name} link not configured`} className={`${linkClassName} cursor-not-allowed opacity-40`}>
            {content}
          </span>
        );
      })}
    </div>
  );
}
