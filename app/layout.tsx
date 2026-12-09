import "./globals.css";
import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { getSession } from "@/lib/auth";
import { isVipActive } from "@/lib/subscription";

export const metadata: Metadata = {
  title: "ScoreDash — Football Predictions | VIP Tips",
  description: "Daily football predictions. Free tips and VIP predictions. Subscribe for full access. Kenya's trusted prediction platform.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const vip = session ? await isVipActive(session.userId) : null;

  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <Navbar session={session} vip={vip} />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
