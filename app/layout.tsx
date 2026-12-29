import "./globals.css";
import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { getSession } from "@/lib/auth";
import { isVipActive } from "@/lib/subscription";
import { RegionalProvider } from "@/lib/geo/regional-context";
import { cookies, headers } from "next/headers";
import { resolveRegionalContext } from "@/lib/geo/geo.service";
import { SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = {
  title: `${SITE_NAME} — Football Predictions | VIP Tips`,
  description: "Daily football predictions. Free tips and VIP predictions. Subscribe for full access. Kenya's trusted prediction platform.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let session: Awaited<ReturnType<typeof getSession>> = null;
  let vip: Awaited<ReturnType<typeof isVipActive>> | null = null;
  try {
    session = await getSession();
    vip = session ? await isVipActive(session.userId) : null;
  } catch (e: any) {
    // Never swallow Next.js dynamic-rendering signals (thrown by cookies()/headers())
    if (e?.digest === "DYNAMIC_SERVER_USAGE" || e?.digest === "NEXT_REDIRECT" || e?.digest === "NEXT_NOT_FOUND") throw e;
    console.warn("[layout] session DB error:", e?.message?.slice(0, 300));
    session = null;
    vip = null;
  }

  let initialRegional: Awaited<ReturnType<typeof resolveRegionalContext>>["regional"] | undefined = undefined;
  let initialSource: Awaited<ReturnType<typeof resolveRegionalContext>>["source"] | undefined = undefined;
  try {
    const h = headers();
    const c = cookies();
    let userCountry: string | null = null;
    let userCountrySource: string | null = null;
    let userTimezone: string | null = null;
    if (session) {
      try {
        const { prisma } = await import("@/lib/prisma");
        const u = await prisma.user.findUnique({ where: { id: session.userId }, select: { countryCode: true, countrySource: true, timezone: true } });
        userCountry = u?.countryCode || null;
        userCountrySource = u?.countrySource || null;
        userTimezone = u?.timezone || null;
      } catch {}
    }
    const ctx = await resolveRegionalContext({
      headers: h as any,
      cookies: c as any,
      ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null,
      userCountry,
      userCountrySource,
      userTimezone,
    });
    initialRegional = ctx.regional;
    initialSource = ctx.source;
  } catch {}

  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <RegionalProvider initialRegional={initialRegional} initialSource={initialSource}>
          <Navbar session={session} vip={vip} />
          <main className="flex-1">{children}</main>
          <Footer />
        </RegionalProvider>
      </body>
    </html>
  );
}
