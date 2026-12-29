"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SITE_NAME } from "@/lib/site-config";
import SocialLinks from "./SocialLinks";

export default function Navbar({ session, vip }: { session: { userId: string; role: string } | null; vip: { active: boolean; subscription: any } | null }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const isVip = vip?.active;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 bg-sd-bg/95 backdrop-blur border-b border-sd-border">
      <div className="max-w-6xl mx-auto px-4 py-2 md:py-0 md:h-14 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Link href="/" className="order-1 flex items-center gap-2 font-black tracking-tight text-lg md:order-none">
          <img
            src="/assets/site-logo.jpg"
            alt="Sport VIP Tips"
            className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/20"
          />
          {SITE_NAME}
          <span className="hidden sm:inline ml-2 text-xs font-semibold bg-sd-card border border-sd-border px-2 py-0.5 rounded-full text-sd-muted">VIP Tips</span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm">
          <Link href="/" className="hover:text-sd-green">Home</Link>
          <a href="#packages" className="hover:text-sd-green">Packages</a>
          <a href="#winning" className="hover:text-sd-green">Winning History</a>
          {session?.role === "ADMIN" && <Link href="/admin" className="text-sd-gold font-semibold">Admin</Link>}
        </nav>

        <SocialLinks className="order-3 w-full shrink-0 justify-center md:order-none md:w-auto md:justify-start" />

        <div className="order-2 flex shrink-0 items-center gap-2 md:order-none">
          {isVip && (
            <span className="hidden sm:inline-flex items-center gap-1 text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 px-2.5 py-1 rounded-full">
              VIP active
            </span>
          )}
          {session ? (
            <>
              <Link href="/account" className="hidden sm:inline text-sm px-3 py-1.5 rounded-full border border-sd-border hover:bg-sd-card">Account</Link>
              <button onClick={logout} className="text-sm bg-white text-sd-bg px-4 py-1.5 rounded-full font-semibold hover:bg-zinc-100">Logout</button>
            </>
          ) : (
            <>
              <Link href="/login" className="text-sm px-4 py-1.5 rounded-full border border-sd-border hover:bg-sd-card">Login</Link>
              <Link href="/register" className="text-sm bg-sd-green hover:bg-sd-greenHover text-sd-bg px-4 py-1.5 rounded-full font-bold">Join VIP</Link>
            </>
          )}
          <button onClick={() => setOpen((v) => !v)} aria-label="Toggle menu" aria-expanded={open} className="md:hidden w-9 h-9 grid place-items-center rounded-full border border-sd-border hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-sd-green">☰</button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-sd-border bg-sd-card px-4 py-3 space-y-2">
          <Link href="/" onClick={() => setOpen(false)} className="block py-2">Home</Link>
          <a href="#packages" onClick={() => setOpen(false)} className="block py-2">Packages</a>
          <a href="#winning" onClick={() => setOpen(false)} className="block py-2">Winning History</a>
          {session?.role === "ADMIN" && <Link href="/admin" onClick={() => setOpen(false)} className="block py-2 text-sd-gold">Admin</Link>}
          {session && <Link href="/account" onClick={() => setOpen(false)} className="block py-2">Account</Link>}
        </div>
      )}
    </header>
  );
}
